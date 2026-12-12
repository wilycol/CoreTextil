import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  applyRectificationDecision,
  type FieldNotebookState,
  type FieldRectificationRequest,
} from "@/lib/fieldChatTypes";

export interface SatelliteRectificationItem extends FieldRectificationRequest {
  operatorId: string;
  operatorName: string;
}

/**
 * GET /api/v1/ai/field-notebook/rectifications
 * Lista las solicitudes de rectificación del Cuaderno IA de los operarios afiliados
 * al dueño de taller satélite actual (o todas para superadmin).
 */
export async function GET() {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  const isBoss =
    profile.role === "satellite_owner" ||
    profile.role === "factory_admin" ||
    profile.role === "superadmin";
  if (!isBoss) {
    return fail("Solo el dueño de taller satélite puede revisar rectificaciones del equipo.", 403);
  }

  try {
    const supabase = await createClient();
    const opsQuery =
      profile.role === "superadmin"
        ? supabase
            .from("profiles")
            .select("id, full_name")
            .eq("role", "operator")
            .not("satellite_owner_id", "is", null)
            .limit(200)
        : supabase
            .from("profiles")
            .select("id, full_name")
            .eq("satellite_owner_id", profile.id)
            .eq("role", "operator");

    const { data: team } = await opsQuery;
    const operators = (team ?? []) as Array<{ id: string; full_name: string }>;
    if (operators.length === 0) {
      return ok({ pending: [] as SatelliteRectificationItem[], recent: [] as SatelliteRectificationItem[] });
    }

    const nameMap = new Map(operators.map((o) => [o.id, o.full_name || "Operario"]));
    const { data: sessions, error } = await supabase
      .from("field_notebook_sessions")
      .select("user_id, state")
      .in(
        "user_id",
        operators.map((o) => o.id)
      );

    if (error) {
      return fail(`No se pudieron consultar rectificaciones: ${error.message}`, 500);
    }

    const all: SatelliteRectificationItem[] = [];
    for (const row of (sessions ?? []) as Array<{ user_id: string; state: Partial<FieldNotebookState> }>) {
      const reqs = Array.isArray(row.state?.rectificationRequests)
        ? row.state.rectificationRequests
        : [];
      for (const r of reqs) {
        all.push({
          ...r,
          operatorId: row.user_id,
          operatorName: nameMap.get(row.user_id) || "Operario",
        });
      }
    }

    all.sort((a, b) => (b.requestedAt || "").localeCompare(a.requestedAt || ""));
    return ok({
      pending: all.filter((r) => r.status === "pending"),
      recent: all.filter((r) => r.status !== "pending").slice(0, 20),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error cargando rectificaciones.";
    return fail(msg, 500);
  }
}

/**
 * POST /api/v1/ai/field-notebook/rectifications
 * Aprueba o rechaza una rectificación del Cuaderno IA de un operario afiliado.
 */
export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  const isBoss =
    profile.role === "satellite_owner" ||
    profile.role === "factory_admin" ||
    profile.role === "superadmin";
  if (!isBoss) {
    return fail("Solo el dueño de taller satélite puede aprobar o rechazar rectificaciones.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("JSON inválido.");
  }

  const operatorId = typeof body.operatorId === "string" ? body.operatorId.trim() : "";
  const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
  const decision = body.decision === "approved" || body.decision === "rejected" ? body.decision : null;

  if (!operatorId || !requestId || !decision) {
    return fail("Parámetros incompletos (operatorId, requestId, decision).");
  }

  try {
    const supabase = await createClient();

    // Verificar afiliación del operario al dueño del taller
    if (profile.role !== "superadmin") {
      const { data: op } = await supabase
        .from("profiles")
        .select("id, satellite_owner_id")
        .eq("id", operatorId)
        .maybeSingle();

      if (!op || (op as { satellite_owner_id?: string | null }).satellite_owner_id !== profile.id) {
        return fail("Este operario no está afiliado a tu taller satélite.", 403);
      }
    }

    const { data: sessionRow, error: readErr } = await supabase
      .from("field_notebook_sessions")
      .select("state")
      .eq("user_id", operatorId)
      .maybeSingle();

    if (readErr || !sessionRow?.state) {
      return fail(readErr?.message || "Sesión del Cuaderno IA del operario no encontrada.", 404);
    }

    const { data: bossProfile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", profile.id)
      .maybeSingle();
    const bossName =
      (bossProfile as { full_name?: string | null } | null)?.full_name?.trim() || "Dueño del Taller";

    const result = applyRectificationDecision(
      sessionRow.state as FieldNotebookState,
      requestId,
      decision,
      bossName
    );

    if (!result.ok) {
      return fail(result.error || "No se pudo procesar la rectificación.", 400);
    }
    if (result.alreadyDecided) {
      return ok({ alreadyDecided: true, status: result.updatedRequest?.status });
    }

    const { error: updateErr } = await supabase
      .from("field_notebook_sessions")
      .update({
        state: result.nextState,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", operatorId);

    if (updateErr) {
      return fail(`No se pudo guardar la decisión en la nube: ${updateErr.message}`, 500);
    }

    return ok({
      status: decision,
      updatedRequest: result.updatedRequest,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error procesando decisión.";
    return fail(msg, 500);
  }
}
