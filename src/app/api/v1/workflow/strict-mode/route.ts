import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("satellite_cost_profiles")
    .select("strict_workflow_enabled")
    .eq("satellite_user_id", profile.id)
    .maybeSingle();

  if (error) {
    return ok({ strictWorkflowEnabled: false, migrationPending: true });
  }
  return ok({
    strictWorkflowEnabled: Boolean((data as { strict_workflow_enabled?: boolean } | null)?.strict_workflow_enabled),
    migrationPending: false,
  });
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  if (
    profile.role !== "satellite_owner" &&
    profile.role !== "factory_admin" &&
    profile.role !== "superadmin"
  ) {
    return fail("Solo dueños de taller satélite, fábricas o SuperAdmin pueden cambiar este modo.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("JSON inválido.");
  }

  const enabled = Boolean(body.strictWorkflowEnabled);
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("satellite_cost_profiles")
    .select("satellite_user_id")
    .eq("satellite_user_id", profile.id)
    .maybeSingle();

  const res = existing
    ? await supabase
        .from("satellite_cost_profiles")
        .update({ strict_workflow_enabled: enabled })
        .eq("satellite_user_id", profile.id)
    : await supabase.from("satellite_cost_profiles").insert({
        satellite_user_id: profile.id,
        strict_workflow_enabled: enabled,
      });

  if (res.error) {
    if (res.error.message.includes("strict_workflow_enabled")) {
      return fail(
        "Ejecuta la migración 0043_dag_strict_workflow_and_cutting_room.sql en Supabase para activar el Modo Estricto.",
        400
      );
    }
    return fail(res.error.message, 500);
  }

  return ok({ strictWorkflowEnabled: enabled });
}
