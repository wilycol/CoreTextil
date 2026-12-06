import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { resolveProductionAudience } from "@/lib/productionChat";
import ProductionAIChat from "@/components/ProductionAIChat";

export const dynamic = "force-dynamic";

export default async function AsistenteProduccionPage() {
  const { profile } = await getSession();
  const audience = resolveProductionAudience(profile.role);

  if (!audience) {
    redirect("/dashboard/operario");
  }

  const supabase = await createClient();
  let initialOrgName = profile.full_name || "Mi Organización";

  if ((audience === "brand" || audience === "factory") && profile.tenant_id) {
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name")
      .eq("id", profile.tenant_id)
      .maybeSingle();
    if (tenant?.name) initialOrgName = tenant.name;
  } else if (audience === "satellite") {
    const { data: cp } = await supabase
      .from("satellite_cost_profiles")
      .select("commercial_name")
      .eq("satellite_user_id", profile.id)
      .maybeSingle();
    if (cp?.commercial_name) initialOrgName = cp.commercial_name;
  } else if (audience === "superadmin") {
    initialOrgName = "CoreTextil Global (SuperAdmin)";
  }

  return (
    <div className="mx-auto max-w-4xl">
      <ProductionAIChat
        audience={audience}
        userName={profile.full_name}
        initialOrgName={initialOrgName}
      />
    </div>
  );
}
