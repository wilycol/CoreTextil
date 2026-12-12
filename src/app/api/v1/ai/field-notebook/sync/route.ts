import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import type { FieldNotebookState } from "@/lib/fieldChatTypes";

function sanitizeStateForCloud(raw: Partial<FieldNotebookState>): FieldNotebookState {
  const messages = Array.isArray(raw.messages) ? raw.messages.slice(-150) : [];
  // Evitar payloads gigantes conservando imágenes solo en los últimos 6 mensajes
  const trimmedMessages = messages.map((m, idx, arr) =>
    idx < arr.length - 6 ? { ...m, image: null } : m
  );

  return {
    lots: Array.isArray(raw.lots) ? raw.lots.slice(0, 100) : [],
    operations: Array.isArray(raw.operations) ? raw.operations.slice(0, 400) : [],
    novelties: Array.isArray(raw.novelties) ? raw.novelties.slice(0, 100) : [],
    messages: trimmedMessages,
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
  const cleanState = sanitizeStateForCloud(rawState);

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("field_notebook_sessions").upsert(
      {
        user_id: profile.id,
        state: cleanState,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) {
      if (isMissingTableError(error)) {
        return ok({ synced: false, pendingMigration: true });
      }
      return fail(`No se pudo guardar en la nube: ${error.message}`, 500);
    }

    return ok({ synced: true, pendingMigration: false, savedAt: new Date().toISOString() });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error guardando respaldo.";
    return fail(msg, 500);
  }
}
