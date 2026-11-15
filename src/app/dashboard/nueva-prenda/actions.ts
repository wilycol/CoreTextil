"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { inferGarmentDNA } from "@/lib/ai";
import { runExplodeGarment } from "@/lib/services/explode";
import { createOrderCore, requireProfile } from "@/lib/services/orders";
import { checkAIQuota, recordAIUsage } from "@/lib/services/aiQuota";

type Result = { ok: true } | { ok: false; error: string };

// ---------- Análisis de Visión con IA (Gemini con Cuotas) ----------
export async function analyzeGarmentWithAI(input: {
  imageBase64?: string;
  mimeType?: string;
  photos?: { imageBase64: string; mimeType: string; label?: string }[];
  referenceCode: string;
  baseRateCop: number;
  hintName?: string;
}): Promise<
  | { ok: true; dna: any; remaining: number | "unlimited" }
  | { ok: false; error: string }
> {
  const profile = await requireProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };

  const quota = await checkAIQuota(profile);
  if (!quota.allowed) {
    return { ok: false, error: quota.reason || "Has alcanzado tu cuota semanal de IA." };
  }

  const res = await runExplodeGarment({
    imageBase64: input.imageBase64,
    mimeType: input.mimeType,
    photos: input.photos,
    referenceCode: input.referenceCode,
    baseRateCop: input.baseRateCop,
    hintName: input.hintName,
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  await recordAIUsage(profile, "vision_explode");
  const updatedQuota = await checkAIQuota(profile);

  return {
    ok: true,
    dna: res.dna,
    remaining: updatedQuota.remaining,
  };
}

// ---------- Llamada a Motor de Visión (Colab Worker) ----------
export async function runColabVision(input: {
  name: string;
  referenceCode: string;
}): Promise<{ ok: true; garmentId: string } | { ok: false; error: string }> {
  const profile = await requireProfile();
  if (!profile?.tenant_id) return { ok: false, error: "No tienes una marca configurada." };

  const supabase = await createClient();
  let { data: worker } = await supabase.from("ai_vision_worker").select("cloudflare_url, status").eq("id", 1).single();

  // Si el worker está apagado, disparamos la alerta de encendido del Agente Fénix y esperamos hasta 30s
  if (!worker || worker.status !== "online" || !worker.cloudflare_url) {
    console.log("🔥 Agente Fénix: Registrando señal de encendido para Colab Worker...");
    await supabase.from("ai_vision_worker").update({ status: "waking_up" }).eq("id", 1);

    // Bucle de polling (espera de hasta 30 segundos a que Fénix/Colab responda con status 'online')
    let retries = 0;
    while (retries < 10) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      retries++;
      const { data: polledWorker } = await supabase.from("ai_vision_worker").select("cloudflare_url, status").eq("id", 1).single();
      if (polledWorker && polledWorker.status === "online" && polledWorker.cloudflare_url) {
        worker = polledWorker;
        break;
      }
    }
  }

  if (!worker || worker.status !== "online" || !worker.cloudflare_url) {
    return { 
      ok: false, 
      error: "El motor de visión (Colab) está apagado. El Agente Fénix ha enviado la orden de encendido. Intenta de nuevo en unos segundos." 
    };
  }

  try {
    const formData = new FormData();
    formData.append("referenceCode", input.referenceCode);
    formData.append("name", input.name);
    formData.append("tenantId", profile.tenant_id);
    
    const res = await fetch(`${worker.cloudflare_url}/api/v1/extract`, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      return { ok: false, error: `Error del servidor de visión: ${res.statusText}` };
    }

    const data = await res.json();
    if (!data.ok) {
      return { ok: false, error: data.message || "Error interno en Visión" };
    }

    return { ok: true, garmentId: data.garment_id };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

// ---------- Guardar prenda (heurístico o desde IA) ----------
type DNAPayload = {
  name: string;
  totalSamMinutes: number;
  suggestedRetailPrice: number;
  parts: { part_code: string; name: string; material_type: string }[];
  operations: {
    step_order: number;
    operation_name: string;
    machine_type: "plana" | "fileteadora" | "collarin";
    sam_minutes: number;
    base_rate_cop: number;
  }[];
  materials?: {
    name: string;
    unit: string;
    quantity_per_garment: number;
    unit_cost_cop: number;
  }[];
};

export async function createGarment(input: {
  name: string;
  referenceCode: string;
  baseRateCop: number;
  dna?: DNAPayload | null;
}): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada." };

  const profile = await requireProfile();
  if (!profile) return { ok: false, error: "Perfil no encontrado." };

  if (!profile.tenant_id) {
    const tenantId = crypto.randomUUID();
    const workspaceName =
      profile.role === "satellite_owner"
        ? `Taller Satélite ${user.user_metadata?.full_name || profile.id.slice(0, 6)}`
        : `Taller Personal ${user.user_metadata?.full_name || profile.id.slice(0, 6)}`;
    await supabase.from("tenants").insert({ id: tenantId, name: workspaceName });
    await supabase.from("profiles").update({ tenant_id: tenantId }).eq("id", profile.id);
    profile.tenant_id = tenantId;
  }

  const dna = input.dna
    ? {
        parts: input.dna.parts,
        operations: input.dna.operations,
        totalSamMinutes: input.dna.totalSamMinutes,
        suggestedRetailPrice: input.dna.suggestedRetailPrice,
      }
    : inferGarmentDNA(input);

  // Guardia server: el ADN debe traer partes y ruta de operaciones
  if (!Array.isArray(dna.parts) || dna.parts.length === 0) {
    return { ok: false, error: "El ADN no trae despiece (parts)." };
  }
  if (!Array.isArray(dna.operations) || dna.operations.length === 0) {
    return {
      ok: false,
      error: "El ADN no trae ruta de ensamble (operations).",
    };
  }

  const { data: garment, error: garmentError } = await supabase
    .from("garments")
    .insert({
      tenant_id: profile.tenant_id,
      reference_code: input.referenceCode,
      name: input.name,
      total_sam_minutes: dna.totalSamMinutes,
      suggested_retail_price: dna.suggestedRetailPrice,
    })
    .select("id")
    .single();

  if (garmentError || !garment) {
    return { ok: false, error: garmentError?.message ?? "No se pudo guardar." };
  }

  const { error: partsError } = await supabase
    .from("garment_parts")
    .insert(dna.parts.map((p) => ({ ...p, garment_id: garment.id })));

  if (partsError) {
    return { ok: false, error: partsError.message };
  }

  const { error: opsError } = await supabase
    .from("garment_operations")
    .insert(dna.operations.map((o) => ({ ...o, garment_id: garment.id })));

  if (opsError) {
    return { ok: false, error: opsError.message };
  }

  const materials = (dna as any).materials as DNAPayload["materials"] | undefined;
  if (materials && materials.length > 0) {
    const { error: matError } = await supabase
      .from("garment_materials")
      .insert(materials.map((m) => ({ ...m, garment_id: garment.id })));
    if (matError) return { ok: false, error: matError.message };
  }

  redirect(`/dashboard/ordenes/nueva?garment=${garment.id}`);
}
