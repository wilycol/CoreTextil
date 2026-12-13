import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import TallerClient from "./TallerClient";
import StrictWorkflowToggle from "./StrictWorkflowToggle";
import Link from "next/link";
import VideoGuideButton from "@/components/VideoGuideButton";

export const dynamic = "force-dynamic";

export default async function MiTallerPage() {
  const { profile, userId } = await getSession();
  const supabase = await createClient();

  if (
    profile.role !== "satellite_owner" &&
    profile.role !== "factory_admin" &&
    profile.role !== "superadmin"
  ) {
    redirect("/dashboard");
  }

  // Superadmin explora la configuración de talleres sin poseer uno
  const viewingUserId = profile.role === "superadmin" ? null : userId;
  const targetUserId = viewingUserId ?? userId;

  const { data: costProfile } = await supabase
    .from("satellite_cost_profiles")
    .select("*")
    .eq("satellite_user_id", targetUserId)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Configuración "Mi Taller"</h1>
          <p className="mt-1 text-slate-400">
            Formaliza tu organización. Define tu capacidad instalada y costos fijos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VideoGuideButton guideId="cuadrilla" />
          <Link
            href="/dashboard/satelite/simulador"
            className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white transition hover:bg-emerald-500"
          >
            Simulador de Rentabilidad
          </Link>
        </div>
      </div>

      <div className="mb-6">
        <StrictWorkflowToggle />
      </div>

      <TallerClient initialData={costProfile} />
    </div>
  );
}
