import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  buildDeterministicFallbackReply,
  computeProductionSnapshot,
  formatProductionSnapshotForPrompt,
  getSuggestedPrompts,
  resolveProductionAudience,
  type ProductionChatAudience,
  type ProductionChatMessage,
  type ProductionSnapshot,
  type RawBundleRecord,
  type RawLiquidationRecord,
  type RawOperationRecord,
  type RawOperatorProfile,
  type RawOrderRecord,
  type RawPayrollRunRecord,
  type RawProductionLogRecord,
  type RawTicketRecord,
  type RawWorkshopCostProfile,
} from "@/lib/productionChat";
import { DEFAULT_TIME_ZONE, resolveEffectiveTimeZone } from "@/lib/fieldChatTypes";

export const maxDuration = 60;

function buildSystemPrompt(audience: ProductionChatAudience): string {
  const roleContext =
    audience === "brand"
      ? `Eres el Asistente IA de Producción de CoreTextil para el rol MARCA / DISEÑADOR.
Tu usuario dirige una marca de moda o corte y coordina talleres satélite. Te pregunta por el avance real de sus órdenes de corte, prendas, atados, tiempos, cuellos de botella por operación, talleres asignados, tickets de faltantes y estado de liquidaciones.`
      : audience === "satellite"
        ? `Eres el Asistente IA de Producción de CoreTextil para el rol DUEÑO DE TALLER SATÉLITE.
Tu usuario dirige un taller de confección con operarios a destajo. Te pregunta cuánto lleva producido y ganado cada operario hoy o en total, cómo van los cortes y atados activos en su taller, qué operación es el cuello de botella, cuánto va acumulado en nómina, rentabilidad/costos fijos y tickets de piezas faltantes.`
        : `Eres el Asistente IA de Producción de CoreTextil para el rol FÁBRICA INTEGRADA / DIRECCIÓN GENERAL.
Tu usuario controla tanto las órdenes de corte de la marca como la producción interna de operarios y nómina. Responde con precisión sobre órdenes, atados, avance por operación, rendimiento de cada operario, nómina acumulada y tickets abiertos.`;

  return `${roleContext}

REGLAS ESTRICTAS (CERO ALUCINACIONES):
1. CERO ARITMÉTICA INVENTADA: Cita SIEMPRE las cifras EXACTAS del bloque "REPORTE EXACTO EN VIVO CALCULADO POR CÓDIGO". NUNCA inventes órdenes, nombres de operarios, porcentajes ni montos en COP que no aparezcan en el bloque de datos.
2. CERO INVENCIÓN DE FECHAS U HORAS: Si mencionas hoy o la hora actual, usa exactamente la fecha y hora local entregadas en el bloque de datos.
3. Si el usuario pregunta por un corte, prenda u operario que NO tiene registros todavía, dilo con claridad y honestidad ("Todavía no hay marcaciones registradas para...") y ofrece el dato más cercano real.
4. Enfoque ejecutivo de taller textil en Colombia/LATAM: directo, claro, en español, con viñetas cortas y resaltando cuellos de botella o acciones concretas (ej. qué operación reforzar o qué ticket aprobar).
5. Si recibiste una nota de voz, transcríbela fielmente en el campo "transcript".
6. Respuestas concisas y fáciles de leer en celular o PC (máx. 8–12 líneas salvo que pida un desglose detallado).

FORMATO DE SALIDA — RESPONDE ÚNICAMENTE JSON VÁLIDO (sin bloques markdown \`\`\`):
{
  "transcript": "texto transcrito si llegó audio, o null si fue texto",
  "reply": "Tu respuesta clara, ejecutiva y 100% basada en los datos reales"
}`;
}

async function fetchLiveProductionSnapshot(
  profile: NonNullable<Awaited<ReturnType<typeof getApiUser>>>,
  audience: ProductionChatAudience,
  timeZone: string
): Promise<ProductionSnapshot> {
  const supabase = await createClient();

  // 1. User full_name + Organization name + linked network + workshop cost profile
  const { data: ownProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", profile.id)
    .maybeSingle();
  const userName = ownProfile?.full_name || "Usuario";
  let organizationName = ownProfile?.full_name || "Mi Organización";
  let linkedWorkshops: string[] = [];
  let workshopCostProfile: RawWorkshopCostProfile | null = null;

  if (audience === "brand" || audience === "factory") {
    if (profile.tenant_id) {
      const [{ data: tenant }, { data: links }] = await Promise.all([
        supabase.from("tenants").select("name").eq("id", profile.tenant_id).maybeSingle(),
        supabase
          .from("satellite_links")
          .select("satellite_user_id")
          .eq("tenant_id", profile.tenant_id),
      ]);
      if (tenant?.name) organizationName = tenant.name;
      const satIds = (links ?? []).map((l: any) => l.satellite_user_id).filter(Boolean);
      if (satIds.length > 0) {
        const [{ data: satCosts }, { data: satProfiles }] = await Promise.all([
          supabase
            .from("satellite_cost_profiles")
            .select("satellite_user_id, commercial_name")
            .in("satellite_user_id", satIds),
          supabase.from("profiles").select("id, full_name").in("id", satIds),
        ]);
        const costMap = new Map(
          (satCosts ?? []).map((c: any) => [c.satellite_user_id, c.commercial_name])
        );
        const profMap = new Map((satProfiles ?? []).map((p: any) => [p.id, p.full_name]));
        linkedWorkshops = satIds.map(
          (id: string) => costMap.get(id) || profMap.get(id) || `Taller ${id.slice(0, 6)}`
        );
      }
    }
  }

  if (audience === "satellite" || audience === "factory") {
    const [{ data: cp }, { data: links }] = await Promise.all([
      supabase
        .from("satellite_cost_profiles")
        .select(
          "commercial_name, max_operators, available_machines, rent_monthly, energy_monthly, consumables_monthly, maintenance_monthly, estimated_monthly_units"
        )
        .eq("satellite_user_id", profile.id)
        .maybeSingle(),
      audience === "satellite"
        ? supabase.from("satellite_links").select("tenants(name)").eq("satellite_user_id", profile.id)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    if (cp) {
      workshopCostProfile = cp as RawWorkshopCostProfile;
      if (audience === "satellite" && cp.commercial_name) {
        organizationName = cp.commercial_name;
      }
    }
    if (audience === "satellite" && Array.isArray(links)) {
      linkedWorkshops = links
        .map((l: any) => l.tenants?.name)
        .filter((n: unknown): n is string => typeof n === "string" && n.length > 0);
    }
  }

  if (audience === "superadmin") {
    organizationName = "CoreTextil Global (SuperAdmin)";
  }

  // 2. Fetch orders strictly scoped to the user's role & RLS
  let ordersQuery = supabase
    .from("production_orders")
    .select(
      "id, order_number, garment_id, satellite_user_id, unit_price_agreed, total_units, status, assignment_status, created_at, garments(name, reference_code)"
    )
    .order("created_at", { ascending: false })
    .limit(40);

  if (audience === "brand" && profile.tenant_id) {
    ordersQuery = ordersQuery.eq("tenant_id", profile.tenant_id);
  } else if (audience === "satellite") {
    ordersQuery = ordersQuery.eq("satellite_user_id", profile.id);
  } else if (audience === "factory") {
    if (profile.tenant_id) {
      ordersQuery = ordersQuery.or(
        `tenant_id.eq.${profile.tenant_id},satellite_user_id.eq.${profile.id}`
      );
    } else {
      ordersQuery = ordersQuery.eq("satellite_user_id", profile.id);
    }
  }

  const { data: rawOrdersData } = await ordersQuery;
  const rawOrdersRows = rawOrdersData ?? [];

  // Resolve satellite names for orders
  const orderSatIds = Array.from(
    new Set(rawOrdersRows.map((r: any) => r.satellite_user_id).filter(Boolean))
  ) as string[];
  const satNameMap = new Map<string, string>();
  if (orderSatIds.length > 0) {
    const [{ data: satCosts }, { data: satProfs }] = await Promise.all([
      supabase
        .from("satellite_cost_profiles")
        .select("satellite_user_id, commercial_name")
        .in("satellite_user_id", orderSatIds),
      supabase.from("profiles").select("id, full_name").in("id", orderSatIds),
    ]);
    for (const p of satProfs ?? []) satNameMap.set((p as any).id, (p as any).full_name);
    for (const c of satCosts ?? []) {
      if ((c as any).commercial_name) {
        satNameMap.set((c as any).satellite_user_id, (c as any).commercial_name);
      }
    }
  }

  const orders: RawOrderRecord[] = rawOrdersRows.map((r: any) => {
    const garment = Array.isArray(r.garments) ? r.garments[0] : r.garments;
    return {
      id: r.id,
      order_number: r.order_number,
      garment_id: r.garment_id,
      garment_name: garment?.name || "Prenda",
      reference_code: garment?.reference_code || "S/R",
      satellite_user_id: r.satellite_user_id,
      satellite_name: r.satellite_user_id ? satNameMap.get(r.satellite_user_id) || "Taller" : null,
      unit_price_agreed: Number(r.unit_price_agreed) || 0,
      total_units: Number(r.total_units) || 0,
      status: r.status || "draft",
      assignment_status: r.assignment_status || "proposed",
      created_at: r.created_at,
    };
  });

  const orderIds = orders.map((o) => o.id);
  const garmentIds = Array.from(new Set(orders.map((o) => o.garment_id).filter(Boolean)));

  // 3. Parallel fetch of bundles, operations, logs, tickets, liquidations, operators, payroll runs
  const [
    bundlesRes,
    opsRes,
    logsRes,
    ticketsRes,
    liqsRes,
    operatorsRes,
    payrollRes,
  ] = await Promise.all([
    orderIds.length > 0
      ? supabase
          .from("order_bundles")
          .select("id, order_id, bundle_code, size, color, units_count")
          .in("order_id", orderIds)
      : Promise.resolve({ data: [] as any[] }),
    garmentIds.length > 0
      ? supabase
          .from("garment_operations")
          .select("id, garment_id, step_order, operation_name, machine_type, base_rate_cop, sam_minutes")
          .in("garment_id", garmentIds)
      : Promise.resolve({ data: [] as any[] }),
    orderIds.length > 0
      ? supabase
          .from("daily_production_logs")
          .select("id, order_id, bundle_id, operation_id, operator_id, units_completed, earned_amount, logged_at")
          .in("order_id", orderIds)
          .order("logged_at", { ascending: false })
          .limit(600)
      : Promise.resolve({ data: [] as any[] }),
    orderIds.length > 0
      ? supabase
          .from("material_tickets")
          .select("id, order_id, bundle_id, quantity_needed, reason, status, created_at")
          .in("order_id", orderIds)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] as any[] }),
    orderIds.length > 0
      ? supabase
          .from("order_liquidations")
          .select("id, order_id, satellite_name, units_delivered, unit_price_cop, total_cop, created_at")
          .in("order_id", orderIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
    audience === "satellite" || audience === "factory"
      ? supabase
          .from("profiles")
          .select("id, full_name, email")
          .eq("satellite_owner_id", profile.id)
      : audience === "superadmin"
        ? supabase.from("profiles").select("id, full_name, email").eq("role", "operator").limit(60)
        : Promise.resolve({ data: [] as any[] }),
    audience === "satellite" || audience === "factory"
      ? supabase
          .from("payroll_runs")
          .select("id, period_start, period_end, total_cop, total_units, operator_count, created_at")
          .eq("satellite_user_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const logs: RawProductionLogRecord[] = (logsRes.data ?? []) as RawProductionLogRecord[];
  const operators: RawOperatorProfile[] = (operatorsRes.data ?? []) as RawOperatorProfile[];

  // If satellite/factory has logs by operators whose profiles weren't in satellite_owner_id list (e.g. self-logged), fetch their names
  if (audience !== "brand" && logs.length > 0) {
    const knownIds = new Set(operators.map((o) => o.id));
    const missingIds = Array.from(
      new Set(logs.map((l) => l.operator_id).filter((id) => id && !knownIds.has(id)))
    );
    if (missingIds.length > 0) {
      const { data: extraProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", missingIds);
      for (const ep of extraProfiles ?? []) {
        operators.push(ep as RawOperatorProfile);
      }
    }
  }

  return computeProductionSnapshot({
    audience,
    organizationName,
    userName,
    timeZone,
    orders,
    bundles: (bundlesRes.data ?? []) as RawBundleRecord[],
    operations: (opsRes.data ?? []) as RawOperationRecord[],
    logs,
    tickets: (ticketsRes.data ?? []) as RawTicketRecord[],
    operators,
    liquidations: (liqsRes.data ?? []) as RawLiquidationRecord[],
    payrollRuns: (payrollRes.data ?? []) as RawPayrollRunRecord[],
    linkedWorkshops,
    workshopCostProfile,
  });
}

async function callGeminiProductionAssistant(
  apiKey: string,
  systemPrompt: string,
  parts: Array<Record<string, unknown>>,
  hasAudio: boolean
): Promise<{ rawText: string; modelUsed: string }> {
  const candidates: Array<{ model: string; thinkingLevel?: "minimal" | "low" }> = [
    { model: "gemini-flash-lite-latest", thinkingLevel: "minimal" },
    { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
    { model: "gemini-3-flash-preview", thinkingLevel: "minimal" },
    { model: "gemini-3.5-flash", thinkingLevel: "low" },
    { model: "gemini-3.8-flash", thinkingLevel: "low" },
    { model: "gemini-flash-latest" },
  ];

  const startedAt = Date.now();
  const totalBudgetMs = 38_000;
  const perAttemptMaxMs = hasAudio ? 16_000 : 11_000;
  let lastError = "No se pudo conectar con Gemini.";

  for (const c of candidates) {
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs < 3_500) break;

    const timeoutMs = Math.min(perAttemptMaxMs, remainingMs - 1_000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${c.model}:generateContent?key=${apiKey}`;
      const generationConfig: Record<string, unknown> = {
        temperature: 0.2,
        responseMimeType: "application/json",
      };
      if (c.thinkingLevel) {
        generationConfig.thinkingConfig = { thinkingLevel: c.thinkingLevel };
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts }],
          generationConfig,
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        lastError = `Gemini (${c.model}) ${res.status}: ${errText.slice(0, 180)}`;
        if (res.status === 400 || res.status === 404 || res.status === 429 || res.status >= 500) {
          continue;
        }
        throw new Error(lastError);
      }

      const data = await res.json();
      const rawText: string =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p?.text ?? "")
          .join("") ?? "";

      if (rawText.trim()) {
        return { rawText, modelUsed: c.model };
      }
    } catch (e: unknown) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        lastError = `Timeout con ${c.model}`;
        continue;
      }
      lastError = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(lastError);
}

export async function GET(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada. Inicia sesión nuevamente.", 401);

  const audience = resolveProductionAudience(profile.role);
  if (!audience) {
    return fail("El Asistente IA de Producción está disponible para Marca, Taller Satélite y Fábrica.", 403);
  }

  const url = new URL(request.url);
  const tz = resolveEffectiveTimeZone(url.searchParams.get("tz") || DEFAULT_TIME_ZONE);

  try {
    const snapshot = await fetchLiveProductionSnapshot(profile, audience, tz);
    return ok({
      snapshot,
      suggestedPrompts: getSuggestedPrompts(audience),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error cargando datos de producción.";
    return fail(msg, 500);
  }
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada. Inicia sesión nuevamente.", 401);

  const audience = resolveProductionAudience(profile.role);
  if (!audience) {
    return fail("El Asistente IA de Producción está disponible para Marca, Taller Satélite y Fábrica.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Cuerpo JSON inválido.");
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const audioBase64 =
    typeof body.audioBase64 === "string"
      ? body.audioBase64.replace(/^data:[^;]+;base64,/i, "").trim()
      : "";
  const audioMimeType =
    typeof body.audioMimeType === "string" && body.audioMimeType.trim()
      ? body.audioMimeType.split(";")[0].trim()
      : "audio/webm";
  const timeZone = resolveEffectiveTimeZone(
    typeof body.timeZone === "string" ? body.timeZone : DEFAULT_TIME_ZONE
  );
  const history = Array.isArray(body.history)
    ? (body.history as ProductionChatMessage[]).slice(-8)
    : [];

  if (!message && !audioBase64) {
    return fail("Escribe una pregunta o envía una nota de voz.");
  }

  try {
    const snapshot = await fetchLiveProductionSnapshot(profile, audience, timeZone);
    const apiKey = process.env.GEMINI_API_KEY;

    // Si falta API key o Gemini falla, entregamos resumen determinista exacto sin caerse
    if (!apiKey) {
      return ok({
        reply: buildDeterministicFallbackReply(snapshot),
        transcript: null,
        modelUsed: "deterministic-fallback",
        snapshot,
      });
    }

    const contextBlock = formatProductionSnapshotForPrompt(snapshot);
    const historyBlock =
      history.length > 0
        ? "\n=== CONVERSACIÓN RECIENTE ===\n" +
          history
            .map((m) => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.text.slice(0, 350)}`)
            .join("\n")
        : "";

    const parts: Array<Record<string, unknown>> = [
      {
        text: `${contextBlock}${historyBlock}\n\n=== PREGUNTA ACTUAL DEL USUARIO ===\n${
          message || "(Escucha la nota de voz adjunta, transcríbela y respóndela usando únicamente el reporte exacto anterior.)"
        }`,
      },
    ];

    if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType: audioMimeType,
          data: audioBase64,
        },
      });
    }

    try {
      const { rawText, modelUsed } = await callGeminiProductionAssistant(
        apiKey,
        buildSystemPrompt(audience),
        parts,
        Boolean(audioBase64)
      );

      let parsedReply = "";
      let transcript: string | null = null;
      try {
        const cleaned = rawText
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "");
        const parsed = JSON.parse(cleaned) as { reply?: string; transcript?: string | null };
        parsedReply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
        transcript = typeof parsed.transcript === "string" ? parsed.transcript.trim() : null;
      } catch {
        parsedReply = rawText.trim();
      }

      if (!parsedReply) {
        parsedReply = buildDeterministicFallbackReply(snapshot);
      }

      return ok({
        reply: parsedReply,
        transcript,
        modelUsed,
        snapshot,
      });
    } catch {
      return ok({
        reply: buildDeterministicFallbackReply(snapshot),
        transcript: null,
        modelUsed: "deterministic-fallback",
        snapshot,
      });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error procesando consulta de producción.";
    return fail(msg, 500);
  }
}
