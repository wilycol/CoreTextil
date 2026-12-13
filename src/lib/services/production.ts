// Servicio compartido: marcación de producción con tope de atado
// (server action operario + endpoint API /api/v1/production/log-units).

import { createClient } from "@/lib/supabase/server";
import { validateWorkflowDag } from "@/lib/workflowDag";

export type LogUnitsResult =
  | {
      ok: true;
      earned: number;
      operation: string;
      bundleCode: string;
    }
  | { ok: false; error: string };

export async function logUnitsCore(
  input: {
    bundleId?: string;
    bundleCode?: string;
    operationId: string;
    units: number;
    operatorId?: string;
  },
  user: { id: string; role: string; satellite_owner_id: string | null }
): Promise<LogUnitsResult> {
  const supabase = await createClient();

  const safeUnits = Math.floor(Number(input.units));
  if (!Number.isFinite(safeUnits) || safeUnits <= 0 || safeUnits > 10_000) {
    return { ok: false, error: "Cantidad inválida." };
  }

  // Resuelve el atado por id o por código (la API acepta código del QR)
  let bundle: any = null;
  if (input.bundleId) {
    const { data } = await supabase
      .from("order_bundles")
      .select("id, order_id, bundle_code, size, units_count, production_orders!inner(satellite_user_id, garment_id)")
      .eq("id", input.bundleId)
      .single();
    bundle = data;
  } else if (input.bundleCode) {
    const { data } = await supabase
      .from("order_bundles")
      .select("id, order_id, bundle_code, size, units_count, production_orders!inner(satellite_user_id, garment_id)")
      .eq("bundle_code", input.bundleCode.trim())
      .single();
    bundle = data;
  } else {
    return { ok: false, error: "Indica bundleId o bundleCode." };
  }

  if (!bundle) return { ok: false, error: "Atado no encontrado." };

  // El atado debe pertenecer a mi taller
  const satelliteId =
    user.role === "operator" ? user.satellite_owner_id : user.id;
  if (
    !satelliteId ||
    (bundle as any).production_orders?.satellite_user_id !== satelliteId
  ) {
    return { ok: false, error: "Ese atado no pertenece a tu taller." };
  }

  const { data: op } = await supabase
    .from("garment_operations")
    .select("garment_id, operation_name, base_rate_cop, prerequisite_operation_id")
    .eq("id", input.operationId)
    .single();

  if (!op) return { ok: false, error: "Operación no encontrada." };

  // La operación debe pertenecer a la prenda del atado
  if ((op as any).garment_id !== (bundle as any).production_orders?.garment_id) {
    return { ok: false, error: "Esa operación no pertenece a la prenda del atado." };
  }

  // Bloque 1: Validación de Candado Secuencial DAG + Gate 0 (si el taller activó Modo Estricto)
  const { data: satProfile } = await supabase
    .from("satellite_cost_profiles")
    .select("strict_workflow_enabled")
    .eq("satellite_user_id", satelliteId)
    .maybeSingle();

  const strictEnabled = Boolean((satProfile as any)?.strict_workflow_enabled);
  if (strictEnabled) {
    // Verificar Gate 0 (cut_confirmed_at en atado u orden)
    const [{ data: bundleGate }, { data: orderGate }] = await Promise.all([
      supabase
        .from("order_bundles")
        .select("cut_confirmed_at")
        .eq("id", (bundle as any).id)
        .maybeSingle(),
      supabase
        .from("production_orders")
        .select("cut_confirmed_at")
        .eq("id", (bundle as any).order_id)
        .maybeSingle(),
    ]);
    const cutConfirmed = Boolean(
      (bundleGate as any)?.cut_confirmed_at || (orderGate as any)?.cut_confirmed_at
    );

    // Sumar acumulado actual de esta operación (y de su prerrequisito DAG si existe)
    const prereqId = (op as any).prerequisite_operation_id as string | null | undefined;
    const { data: bundleLogs } = await supabase
      .from("daily_production_logs")
      .select("operation_id, units_completed")
      .eq("bundle_id", (bundle as any).id);

    let currentOpCompleted = 0;
    let prereqCompleted = 0;
    for (const row of (bundleLogs ?? []) as Array<{ operation_id: string; units_completed: number }>) {
      if (row.operation_id === input.operationId) currentOpCompleted += Number(row.units_completed) || 0;
      if (prereqId && row.operation_id === prereqId) prereqCompleted += Number(row.units_completed) || 0;
    }

    let prerequisite: { operationId: string; operationName: string; completedUnits: number } | null = null;
    if (prereqId) {
      const { data: prereqOp } = await supabase
        .from("garment_operations")
        .select("operation_name")
        .eq("id", prereqId)
        .maybeSingle();
      prerequisite = {
        operationId: prereqId,
        operationName: (prereqOp as any)?.operation_name || "Operación previa",
        completedUnits: prereqCompleted,
      };
    }

    const dagCheck = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed,
      bundleCode: (bundle as any).bundle_code,
      operationName: (op as any).operation_name,
      requestedUnits: safeUnits,
      currentOpCompleted,
      prerequisite,
    });
    if (!dagCheck.ok) {
      return { ok: false, error: dagCheck.error };
    }
  }

  // Orden para tenant_id del log
  const { data: orderRow } = await supabase
    .from("production_orders")
    .select("id, tenant_id")
    .eq("id", (bundle as any).order_id)
    .single();
  if (!orderRow) return { ok: false, error: "Orden no encontrada." };

  const earned = Math.round(Number((op as any).base_rate_cop) * safeUnits);

  const finalOperatorId = (user.role === "satellite_owner" && input.operatorId)
    ? input.operatorId
    : user.id;

  const { error: insertError } = await supabase
    .from("daily_production_logs")
    .insert({
      tenant_id: (orderRow as any).tenant_id,
      order_id: (bundle as any).order_id,
      bundle_id: (bundle as any).id,
      operation_id: input.operationId,
      operator_id: finalOperatorId,
      units_completed: safeUnits,
      earned_amount: earned,
    });

  if (insertError) {
    // El trigger enforce_bundle_cap (con FOR UPDATE) rechaza el exceso
    return { ok: false, error: insertError.message };
  }

  return {
    ok: true,
    earned,
    operation: (op as any).operation_name,
    bundleCode: (bundle as any).bundle_code,
  };
}
