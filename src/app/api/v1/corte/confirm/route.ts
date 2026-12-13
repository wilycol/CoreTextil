import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  if (
    profile.role !== "cutter" &&
    profile.role !== "brand_admin" &&
    profile.role !== "factory_admin" &&
    profile.role !== "superadmin"
  ) {
    return fail("Solo Mesa de Corte, Marca, Fábrica o SuperAdmin pueden confirmar cortes.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("JSON inválido.");
  }

  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const cutNotes = typeof body.cutNotes === "string" ? body.cutNotes.trim().slice(0, 1000) : null;
  if (!orderId) return fail("orderId es requerido.");

  const supabase = await createClient();
  const { data: order } = await supabase
    .from("production_orders")
    .select("id, tenant_id, status")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return fail("Orden de corte no encontrada.", 404);
  if (profile.role !== "superadmin" && order.tenant_id !== profile.tenant_id) {
    return fail("Esta orden no pertenece a tu empresa.", 403);
  }

  const nowIso = new Date().toISOString();
  const nextStatus = order.status === "draft" || order.status === "cutting" ? "dispatched" : order.status;

  const { error: orderErr } = await supabase
    .from("production_orders")
    .update({
      cut_confirmed_at: nowIso,
      cut_confirmed_by: profile.id,
      cut_notes: cutNotes,
      status: nextStatus,
    })
    .eq("id", orderId);

  if (orderErr) {
    if (orderErr.message.includes("cut_confirmed_at")) {
      return fail(
        "Ejecuta la migración 0043_dag_strict_workflow_and_cutting_room.sql en Supabase para activar Confirmar Corte (Gate 0).",
        400
      );
    }
    return fail(orderErr.message, 500);
  }

  const { error: bundlesErr } = await supabase
    .from("order_bundles")
    .update({
      cut_confirmed_at: nowIso,
      cut_confirmed_by: profile.id,
    })
    .eq("order_id", orderId);

  if (bundlesErr && !bundlesErr.message.includes("cut_confirmed_at")) {
    return fail(bundlesErr.message, 500);
  }

  return ok({ orderId, cutConfirmedAt: nowIso, status: nextStatus });
}
