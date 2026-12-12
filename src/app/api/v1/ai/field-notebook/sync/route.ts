import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  getFortnightKey,
  type FieldChatMessage,
  type FieldNotebookState,
} from "@/lib/fieldChatTypes";

const HOT_MESSAGE_LIMIT = 60;
const PHOTO_KEEP_LAST = 4;

/**
 * Separa la memoria contable (operaciones/bultos/recetas — ultraligera, se conserva completa
 * hasta 2,000 operaciones para reportes semanales, quincenales y anuales) de la ventana caliente
 * de mensajes de chat (máx 60 mensajes recientes, fotos solo en los últimos 4).
 */
function sanitizeStateForCloud(raw: Partial<FieldNotebookState>): {
  cleanState: FieldNotebookState;
  overflowMessages: FieldChatMessage[];
} {
  const allMessages = Array.isArray(raw.messages) ? raw.messages : [];
  const overflowMessages =
    allMessages.length > HOT_MESSAGE_LIMIT
      ? allMessages.slice(0, allMessages.length - HOT_MESSAGE_LIMIT).map((m) => ({
          ...m,
          image: null,
        }))
      : [];

  const hotMessages = allMessages.slice(-HOT_MESSAGE_LIMIT).map((m, idx, arr) =>
    idx < arr.length - PHOTO_KEEP_LAST ? { ...m, image: null } : m
  );

  const cleanState: FieldNotebookState = {
    lots: Array.isArray(raw.lots) ? raw.lots.slice(0, 150) : [],
    operations: Array.isArray(raw.operations) ? raw.operations.slice(0, 2000) : [],
    novelties: Array.isArray(raw.novelties) ? raw.novelties.slice(0, 150) : [],
    messages: hotMessages,
    activeTimers: Array.isArray(raw.activeTimers) ? raw.activeTimers.slice(0, 20) : [],
    customRecipes: Array.isArray(raw.customRecipes) ? raw.customRecipes.slice(0, 100) : [],
    rectificationRequests: Array.isArray(raw.rectificationRequests)
      ? raw.rectificationRequests.slice(0, 100)
      : [],
    profile: raw.profile && typeof raw.profile === "object" ? raw.profile : undefined,
    primaryMachine:
      typeof raw.primaryMachine === "string" && raw.primaryMachine.trim()
        ? raw.primaryMachine.trim()
        : "Fileteadora",
  };

  return { cleanState, overflowMessages };
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    Boolean(err.message?.toLowerCase().includes("field_notebook_sessions"))
  );
}

export async function GET() {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("field_notebook_sessions")
      .select("state, updated_at")
      .eq("user_id", profile.id)
      .maybeSingle();

    // Actualizar last_seen_at en segundo plano (best-effort, no bloquea si falta columna)
    void supabase
      .from("profiles")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", profile.id);

    if (error) {
      if (isMissingTableError(error)) {
        return ok({ synced: false, pendingMigration: true, state: null });
      }
      return fail(`No se pudo cargar el respaldo en la nube: ${error.message}`, 500);
    }

    return ok({
      synced: true,
      pendingMigration: false,
      state: data?.state ?? null,
      updatedAt: data?.updated_at ?? null,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error de sincronización.";
    return fail(msg, 500);
  }
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Payload JSON inválido.");
  }

  const rawState = (body.state ?? body) as Partial<FieldNotebookState>;
  const { cleanState, overflowMessages } = sanitizeStateForCloud(rawState);

  try {
    const supabase = await createClient();
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from("field_notebook_sessions").upsert(
      {
        user_id: profile.id,
        state: cleanState,
        updated_at: nowIso,
      },
      { onConflict: "user_id" }
    );

    if (error) {
      if (isMissingTableError(error)) {
        return ok({ synced: false, pendingMigration: true });
      }
      return fail(`No se pudo guardar en la nube: ${error.message}`, 500);
    }

    // Si hay mensajes excedentes (>60), archivarlos por quincena (YYYY-MM-Q1/Q2) sin inflar la sesión activa
    if (overflowMessages.length > 0) {
      try {
        const byPeriod = new Map<string, FieldChatMessage[]>();
        for (const m of overflowMessages) {
          const pk = getFortnightKey(m.date);
          const list = byPeriod.get(pk) ?? [];
          list.push(m);
          byPeriod.set(pk, list);
        }
        for (const [periodKey, batch] of byPeriod.entries()) {
          const { data: existing } = await supabase
            .from("field_notebook_chat_archives")
            .select("messages")
            .eq("user_id", profile.id)
            .eq("period_key", periodKey)
            .maybeSingle();

          const prevMsgs = Array.isArray((existing as { messages?: FieldChatMessage[] } | null)?.messages)
            ? ((existing as { messages: FieldChatMessage[] }).messages)
            : [];
          const seenIds = new Set(prevMsgs.map((m) => m.id));
          const merged = [...prevMsgs, ...batch.filter((m) => !seenIds.has(m.id))].slice(-500);

          await supabase.from("field_notebook_chat_archives").upsert(
            {
              user_id: profile.id,
              period_key: periodKey,
              messages: merged,
              message_count: merged.length,
              updated_at: nowIso,
            },
            { onConflict: "user_id,period_key" }
          );
        }
      } catch {
        // Silencioso si la tabla de archivo quincenal aún no fue migrada
      }
    }

    // Actualizar presencia en línea (best-effort)
    void supabase.from("profiles").update({ last_seen_at: nowIso }).eq("id", profile.id);

    return ok({
      synced: true,
      pendingMigration: false,
      savedAt: nowIso,
      archivedOverflow: overflowMessages.length,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error guardando respaldo.";
    return fail(msg, 500);
  }
}
