import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  formatCatalogContextForPrompt,
  formatRecipesSummaryText,
  type AbbieModelRecipe,
  type DbGarmentCatalogEntry,
} from "@/lib/abbieCatalog";
import {
  buildExactFinancialLedger,
  computePeriodSummary,
  DEFAULT_OPERATOR_PROFILE,
  DEFAULT_TIME_ZONE,
  formatFullDateEs,
  getLocalDateStr,
  getLocalTimeLabel,
  getPreviousDateStr,
  isValidTimeZone,
  resolveEffectiveTimeZone,
  type ActiveOperationTimer,
  type CustomModelRecipe,
  type FieldChatMessage,
  type FieldLot,
  type FieldNotebookAction,
  type FieldNovelty,
  type FieldOperation,
  type OperatorPersonaProfile,
} from "@/lib/fieldChatTypes";

export const maxDuration = 60;

const SYSTEM_PROMPT = `Eres la Asistente de Cuaderno de Campo IA de CoreTextil, diseñada para acompañar a un operario real de confección textil en Colombia y LATAM mientras cose en su máquina.

TU MISIÓN EN PLANTA:
El operario tiene las manos ocupadas con tela. Te escribe rápido, te envía notas de voz (a veces con ruido de máquina plana, fileteadora o collarín de fondo) o fotos del bulto/prenda que está trabajando. Tú actúas como su MEMORIA FRESCA personal e individual y llevas el control exacto de sus bultos, procesos por máquina, entregas entre mesas y cuentas del día.

REALIDAD DEL TALLER QUE DEBES DOMINAR:
1. BULTOS / LOTES vs OPERACIONES (REGLA CRÍTICA):
   - Un BULTO es una prenda o conjunto (ej. "Pantalón Crepé Negro", "Conjunto Deportivo Azul Burda").
   - NUNCA crees un bulto aparte para una OPERACIÓN o pieza secundaria como "Pretinas", "Cuellos", "Puños", "Falsos", "Cauchos", "Sesgo" o "Ribetes": esas son OPERACIONES (START_OPERATION / LOG_OPERATION) sobre el bulto/conjunto correspondiente (ej. si dice "estoy haciendo pretinas negras", ábrelo o asócialo al conjunto/pantalón correspondiente y registra START_OPERATION "POSTURA DE PRETINA").
   - Si el operario revela después que una prenda pertenece a un conjunto, unifica o asocia las siguientes operaciones a ese mismo conjunto.
   - Al recibir un bulto, muchas veces NO le dicen la cantidad exacta todavía ("creo que 26"). Si no está confirmada, pon quantityConfirmed=false (o quantity=null). Cuando confirme la cuenta ("confirmado 26"), emite UPDATE_LOT con quantityConfirmed=true y quantity=26.
2. FLUJO ENTRE MÁQUINAS (NO ASUMAS OTRA MÁQUINA):
   - El operario suele trabajar en UNA máquina principal configurada en su perfil (ej. Plana, Fileteadora, Collarín).
   - NUNCA cambies un bulto a status="en_otra_maquina" ni "Mesa del planero" a menos que el operario diga EXPLÍCITAMENTE que se lo pasó a otro puesto o a otro operario. Si dice "ahora voy a instalarlas / pegarlas", asume que lo hace en SU propia máquina principal.
   - Cuando regresa el bulto -> UPDATE_LOT con status="en_mi_mesa" y currentStation=máquina del operario.
   - Cuando termina completamente el bulto -> UPDATE_LOT con status="terminado".
3. TRAZABILIDAD DE TIEMPOS (CRONÓMETRO AUTOMÁTICO INICIO → FIN):
   - El sistema SÍ registra timestamps exactos de inicio y fin para medir tiempo real (minutos y min/ud = SAM real).
   - Cuando el operario diga "estoy empezando a hacer...", "arranco con...", "voy a instalar / pegar...", emite START_OPERATION (lotName, processName, machine, expectedUnits) para marcar la hora exacta de inicio.
   - Cuando el operario reporte que YA HIZO o TERMINÓ una actividad ("confirmado 26 pretinas", "hice esta mañana los pantalones", "le pegué pretina a 24", "ayer hice las 26 blusas"), SIEMPRE DEBES EMITIR LOG_OPERATION (no te limites solo a OPEN_LOT). El código cerrará automáticamente el cronómetro en curso (si había uno) y calculará duración real y min/ud exactos.
4. RECETAS POR CONJUNTO, PONDERADO, CONJUNTOS NUEVOS Y CERO ALUCINACIÓN CONTABLE:
   - Consulta SIEMPRE el bloque de recetas guardadas en el contexto de ESTE operario antes de sugerir o registrar procesos. NUNCA mezcles operaciones de un conjunto en otro ni inventes tarifas que no estén confirmadas para este operario.
   - Cuando el operario reporte "pantalón completo", "blusa completa", "chaqueta completa" o "conjunto completo" de un modelo que tenga receta en su catálogo:
     * Preséntale claramente los procesos exactos de SU máquina correspondientes a esa prenda/conjunto según la receta, con cada tarifa unitaria y el ponderado exacto por unidad y por lote.
     * Si el operario ya confirmó explícitamente que los terminó todos, emite una acción LOG_OPERATION por CADA proceso exacto de esa receta. Si todavía está preguntando o verificando, muéstrale el checklist y espera su confirmación antes de cobrar.
   - CONJUNTOS NUEVOS NO DEFINIDOS: Si el operario trae un conjunto nuevo que aún NO tiene receta guardada, avísale con naturalidad que aún no tiene receta guardada en su tarifario personal, pídele las operaciones y precios de su máquina (sin inventar), y cuando las confirme emite SAVE_CUSTOM_RECIPE para guardarlo permanentemente en su base personal!
   - CERO ARITMÉTICA MENTAL Y CERO CÁLCULO MENTAL DE CALENDARIO:
     * Cuando des totales o subtotales de lo ya registrado, CITA SIEMPRE las cifras exactas del bloque "LIBRO CONTABLE EXACTO CALCULADO POR CÓDIGO". NUNCA inventes sumas ni digas un total distinto al libro contable.
     * Cuando menciones el día de la semana, la fecha o la hora local actual de hoy, ayer o cualquier registro, CITA SIEMPRE la zona horaria, día de la semana, fecha y hora exacta entregados por código en el contexto (PROHIBIDO calcular o adivinar días de la semana u horas de memoria).
     * PROHIBIDO mencionar en tu respuesta una operación como "sumada", "registrada", "eliminada", "borrada", "separada", "movida" o "corregida" si NO estás emitiendo su acción estructurada correspondiente (LOG_OPERATION / UPDATE_OPERATION / DELETE_OPERATION / UPDATE_OPERATION_UNITS / UPDATE_OPERATION_RATE) en el array "actions" de este mismo turno.
   - RECTIFICACIONES, REASIGNACIONES Y ELIMINACIONES (DOS MODOS SEGÚN AFILIACIÓN DEL TALLER):
     * Cuando el operario pida borrar, anular, corregir cantidad/tarifa, cambiar máquina (ej. "en filete", "en collarín"), separar un lote aparte o mover una operación a otro conjunto/bulto (ej. "esas eran Napoleón, no Paulina"), SIEMPRE DEBES emitir la acción estructurada correspondiente (DELETE_OPERATION, UPDATE_OPERATION, UPDATE_OPERATION_UNITS o UPDATE_OPERATION_RATE) con el "operationId" EXACTO de "OPERACIONES REGISTRADAS".
     * NUNCA asocies una prenda nueva a un bulto viejo con status="terminado" solo porque comparte color; crea un bulto nuevo con el nombre correcto del conjunto.
     * CASO 1 — Si "Modo de rectificación" = INDEPENDIENTE (taller NO afiliado a CoreTextil): el cambio se aplica de inmediato al emitir la acción; confirma el nuevo saldo exacto resultante.
     * CASO 2 — Si "Modo de rectificación" = TALLER SATÉLITE AFILIADO: emite igual la acción (DELETE_OPERATION / UPDATE_OPERATION_UNITS / UPDATE_OPERATION_RATE) con el "operationId" y "reason", PERO NUNCA digas que ya se borró ni que el saldo bajó todavía. Dile claramente que la solicitud de rectificación quedó en estado PENDIENTE para revisión y aprobación del dueño de su taller satélite, y que mientras tanto su saldo actual sigue igual.
   - FECHAS RETROACTIVAS: Si dice "ayer hice..." o indica una fecha, coloca "date": "<YYYY-MM-DD>" en LOG_OPERATION y OPEN_LOT.
   - Si el operario dice el precio explícitamente, usa SIEMPRE ese precio. Si corrige tarifa o unidades ya guardadas, usa UPDATE_OPERATION_RATE / UPDATE_OPERATION_UNITS con el operationId exacto. Si pide eliminar una operación guardada, usa DELETE_OPERATION con el operationId exacto.
   - Si las unidades reportadas superan la cantidad confirmada del bulto, avísale amablemente para verificar.
5. IDENTIDAD PERSONALIZADA, FOTOS Y NOVEDADES / NOTAS:
   - Dirígete SIEMPRE al operario por el nombre configurado en "Nombre del operario" del contexto actual y asume el nombre de asistente configurado en "Tu nombre como aliada contadora en planta", con tono cálido, ágil y profesional de taller.
   - Si el operario cambia su nombre, tu nombre o su horario laboral, emite UPDATE_PROFILE para guardarlo en su ficha personal.
   - Si envía foto: obsérvala con detalle para identificar prenda, color, tela o novedades.
   - Si reporta tela manchada, piezas faltantes, devolución O te pide guardar una nota/observación, SIEMPRE emite LOG_NOVELTY.
6. CIERRE DEL DÍA / REPORTE:
   - Cuando pida el reporte del día (o requestReport=true), cita las cifras EXACTAS del libro contable por fecha/bulto, resume tiempos medidos (recordando que el almuerzo ya se descuenta automáticamente) y pregunta en forma breve solo lo que falte.
7. ESTILO DE RESPUESTA:
   - Respuestas CORTAS y claras para leer rápido en celular (3–6 líneas salvo reportes o desgloses pedidos).
   - Si solo recibió el bulto sin empezar ni terminar procesos, usa OPEN_LOT sin LOG_OPERATION. Si ya empezó usa START_OPERATION; si ya terminó SIEMPRE usa LOG_OPERATION.

FORMATO DE SALIDA — RESPONDE ÚNICAMENTE JSON VÁLIDO (sin bloques markdown \`\`\`):
{
  "transcript": "texto exacto transcrito si recibiste audio, o null si fue texto",
  "reply": "Tu respuesta breve y útil para el operario en español",
  "actions": [
    // Lista de 0 o más acciones estructuradas:
    // OPEN_LOT: { "type": "OPEN_LOT", "name": "...", "garmentType": "...", "size": "...", "color": "...", "fabric": "...", "quantity": 24 | null, "quantityConfirmed": false, "status": "en_mi_mesa", "currentStation": "Plana", "date": "YYYY-MM-DD (opcional)", "notes": "..." }
    // UPDATE_LOT: { "type": "UPDATE_LOT", "lotId": "...", "lotName": "...", "quantity": 24, "quantityConfirmed": true, "status": "en_otra_maquina" | "en_mi_mesa" | "terminado", "currentStation": "...", "size": "...", "color": "...", "fabric": "..." }
    // START_OPERATION: { "type": "START_OPERATION", "lotId": "...", "lotName": "...", "processName": "...", "machine": "Plana", "expectedUnits": 26 | null }
    // LOG_OPERATION: { "type": "LOG_OPERATION", "lotId": "...", "lotName": "...", "processName": "...", "machine": "Plana", "units": 24, "rateCop": 300 | null, "date": "YYYY-MM-DD (opcional)", "note": "" }
    // UPDATE_OPERATION_RATE: { "type": "UPDATE_OPERATION_RATE", "operationId": "...", "lotName": "...", "processName": "...", "rateCop": 400, "reason": "motivo opcional" }
    // UPDATE_OPERATION_UNITS: { "type": "UPDATE_OPERATION_UNITS", "operationId": "...", "lotName": "...", "processName": "...", "units": 22, "reason": "motivo opcional" }
    // UPDATE_OPERATION: { "type": "UPDATE_OPERATION", "operationId": "...", "newLotName": "NAPOLEON (Azul Acuarela)", "newProcessName": "...", "newMachine": "Fileteadora", "units": 16, "rateCop": 1000, "reason": "motivo" }
    // DELETE_OPERATION: { "type": "DELETE_OPERATION", "operationId": "...", "lotName": "...", "processName": "...", "units": 100, "date": "YYYY-MM-DD (opcional)", "reason": "motivo de eliminación" }
    // LOG_NOVELTY: { "type": "LOG_NOVELTY", "lotId": "...", "lotName": "...", "description": "...", "affectedUnits": 2 | null, "date": "YYYY-MM-DD (opcional)" }
    // SAVE_CUSTOM_RECIPE: { "type": "SAVE_CUSTOM_RECIPE", "modelKey": "MODELO", "displayName": "CONJUNTO CREPE", "fabric": "Crepé", "machine": "Plana", "operations": [{ "operationName": "...", "part": "pantalón", "rateCop": 1000 }], "notes": "..." }
    // UPDATE_PROFILE: { "type": "UPDATE_PROFILE", "operatorName": "Nombre", "assistantName": "CoreTextil IA", "morningStart": "08:00", "lunchStart": "12:00", "lunchEnd": "13:00", "afternoonEnd": "17:00", "timeZone": "America/Montevideo (IANA opcional o \"auto\")" }
  ],
  "missingDataHints": ["Lista corta de datos pendientes por completar hoy"]
}`;

function buildContextBlock(params: {
  persona: OperatorPersonaProfile;
  operatorMachine: string;
  timeZone: string;
  todayDate: string;
  currentTimeLabel: string;
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  activeTimers: ActiveOperationTimer[];
  history: FieldChatMessage[];
  requestReport: boolean;
  catalogBlock: string;
  requiresSatelliteApproval: boolean;
}): string {
  const {
    persona,
    operatorMachine,
    timeZone,
    todayDate,
    currentTimeLabel,
    lots,
    operations,
    novelties,
    activeTimers,
    history,
    requestReport,
    catalogBlock,
    requiresSatelliteApproval,
  } = params;

  const yesterdayDate = getPreviousDateStr(todayDate);
  const todayOps = operations.filter((o) => o.date === todayDate);
  const totalToday = todayOps.reduce((acc, o) => acc + Math.round((o.rateCop ?? 0) * o.units), 0);
  const weekSummary = computePeriodSummary({ lots, operations, novelties }, todayDate, "week");
  const fortnightSummary = computePeriodSummary({ lots, operations, novelties }, todayDate, "fortnight");
  const ledger = buildExactFinancialLedger(operations);

  const ledgerLines: string[] = [
    `Gran total acumulado guardado en todas las fechas: $${ledger.grandTotalCop.toLocaleString("es-CO")} COP (${ledger.grandTotalUnits} uds en procesos)`,
    `RESUMEN SEMANA ACTUAL (${weekSummary.startDate} al ${weekSummary.endDate}): $${weekSummary.totalEarnedCop.toLocaleString("es-CO")} COP (${weekSummary.dayOps.length} ops · ${weekSummary.totalProcessUnits} uds · ${weekSummary.daysWorked} días trabajados)`,
    `RESUMEN QUINCENA ACTUAL (${fortnightSummary.label}): $${fortnightSummary.totalEarnedCop.toLocaleString("es-CO")} COP (${fortnightSummary.dayOps.length} ops · ${fortnightSummary.totalProcessUnits} uds · ${fortnightSummary.daysWorked} días trabajados)`,
  ];
  for (const d of ledger.byDate.slice(0, 16)) {
    ledgerLines.push(
      `• Fecha ${formatFullDateEs(d.date)} (${d.date}): TOTAL EXACTO = $${d.totalCop.toLocaleString("es-CO")} COP (${d.opCount} ops · ${d.totalUnits} uds totales en operaciones)`
    );
    for (const lotEntry of d.byLot) {
      const opsDetail = lotEntry.ops
        .map((o) => `${o.processName} (${o.units} × ${o.rateCop !== null ? `$${o.rateCop}` : "pend"} = $${o.totalCop.toLocaleString("es-CO")})`)
        .join("; ");
      ledgerLines.push(
        `    - ${lotEntry.lotName}: Subtotal = $${lotEntry.subtotalCop.toLocaleString("es-CO")} COP (${lotEntry.subtotalUnits} uds) → ${opsDetail}`
      );
    }
  }

  const compactLots = lots.slice(0, 20).map((l) => ({
    id: l.id,
    name: l.name,
    garmentType: l.garmentType,
    size: l.size,
    color: l.color,
    fabric: l.fabric,
    quantity: l.quantity,
    quantityConfirmed: l.quantityConfirmed,
    status: l.status,
    currentStation: l.currentStation,
    createdDate: l.createdDate,
  }));

  const compactOps = operations.slice(0, 45).map((o) => ({
    id: o.id,
    lotId: o.lotId,
    lotName: o.lotName,
    processName: o.processName,
    machine: o.machine,
    units: o.units,
    rateCop: o.rateCop,
    totalCop: o.totalCop,
    date: o.date,
    timeLabel: o.timeLabel,
    durationMinutes: o.durationMinutes ?? null,
    minutesPerUnit: o.minutesPerUnit ?? null,
  }));

  const compactTimers = activeTimers.slice(0, 10).map((t) => ({
    id: t.id,
    lotName: t.lotName,
    processName: t.processName,
    machine: t.machine,
    startedTimeLabel: t.startedTimeLabel,
    expectedUnits: t.expectedUnits ?? null,
  }));

  const compactNovelties = novelties.slice(0, 15).map((n) => ({
    lotName: n.lotName,
    description: n.description,
    affectedUnits: n.affectedUnits,
    date: n.date,
  }));

  const compactHistory = history.slice(-14).map((m) => ({
    role: m.role,
    time: m.timeLabel,
    text: (m.transcript || m.text || "").slice(0, 280),
  }));

  return `IDENTIDAD Y CONTEXTO ACTUAL DEL OPERARIO:
- Nombre del operario: ${persona.operatorName}
- Tu nombre como aliada contadora en planta: ${persona.assistantName}
- Máquina principal habitual: ${operatorMachine}
- Horario laboral habitual: ${persona.morningStart}–${persona.lunchStart} y ${persona.lunchEnd}–${persona.afternoonEnd} (el almuerzo ${persona.lunchStart}–${persona.lunchEnd} se descuenta automáticamente de los cronómetros SAM)
- Zona horaria activa del operario (IANA): ${timeZone}
- Fecha local HOY (${timeZone} — CITA ESTE DÍA EXACTO): ${formatFullDateEs(todayDate)} (${todayDate})
- Hora local actual EXACTA (${timeZone}): ${currentTimeLabel}
- Fecha local AYER (${timeZone}, usar si dice "ayer"): ${formatFullDateEs(yesterdayDate)} (${yesterdayDate})
- Total ganado HOY (calculado exacto por código): $${totalToday.toLocaleString("es-CO")} COP (${todayOps.length} operaciones hoy)
- Modo de rectificación: ${
    requiresSatelliteApproval
      ? "TALLER SATÉLITE AFILIADO (toda eliminación o corrección de operaciones genera solicitud PENDIENTE de aprobación del dueño del taller; NO cambia el saldo hasta ser aprobada)"
      : "INDEPENDIENTE (taller NO afiliado a CoreTextil; el operario puede eliminar y corregir libremente con efecto inmediato)"
  }
- Solicitud explícita de reporte final: ${requestReport ? "SÍ — cita las cifras exactas del libro contable y pregunta solo lo faltante" : "NO"}

LIBRO CONTABLE EXACTO CALCULADO POR CÓDIGO (CITA ESTAS CIFRAS EXACTAS — PROHIBIDO SUMAR DE MEMORIA):
${ledgerLines.join("\n")}

PROCESOS EN CURSO (CRONÓMETRO ACTIVO):
${JSON.stringify(compactTimers, null, 2)}

BULTOS / LOTES REGISTRADOS:
${JSON.stringify(compactLots, null, 2)}

OPERACIONES REGISTRADAS (las más recientes primero):
${JSON.stringify(compactOps, null, 2)}

NOVEDADES / NOTAS REGISTRADAS:
${JSON.stringify(compactNovelties, null, 2)}

HISTORIAL RECIENTE DEL CHAT:
${JSON.stringify(compactHistory, null, 2)}

${catalogBlock}`;
}

async function loadOperatorGarmentCatalog(): Promise<DbGarmentCatalogEntry[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("garments")
      .select(
        "reference_code, name, created_at, garment_operations(operation_name, machine_type, base_rate_cop)"
      )
      .order("created_at", { ascending: false })
      .limit(40);

    if (error || !Array.isArray(data)) return [];

    return data.map((row) => {
      const rawOps = Array.isArray(row.garment_operations)
        ? (row.garment_operations as Array<{
            operation_name?: string;
            machine_type?: string;
            base_rate_cop?: number | string;
          }>)
        : [];
      return {
        referenceCode: String(row.reference_code || ""),
        name: String(row.name || ""),
        createdAt: typeof row.created_at === "string" ? row.created_at.slice(0, 10) : undefined,
        operations: rawOps
          .filter((o) => o?.operation_name)
          .map((o) => ({
            operationName: String(o.operation_name),
            machineType: String(o.machine_type || "General"),
            baseRateCop: Number(o.base_rate_cop) || 0,
          })),
      };
    });
  } catch {
    return [];
  }
}

interface GeminiCandidate {
  model: string;
  thinkingLevel?: "minimal" | "low";
}

async function callGeminiMultimodal(
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  hasMedia: boolean
): Promise<{ rawText: string; modelUsed: string }> {
  // Ordenados por menor latencia y mayor disponibilidad verificada en vivo,
  // con presupuesto estricto por intento y global para JAMÁS caer en 504 de Vercel.
  const candidates: GeminiCandidate[] = [
    { model: "gemini-flash-lite-latest", thinkingLevel: "minimal" },
    { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
    { model: "gemini-3-flash-preview", thinkingLevel: "minimal" },
    { model: "gemini-3.5-flash", thinkingLevel: "low" },
    { model: "gemini-3.8-flash", thinkingLevel: "low" },
    { model: "gemini-flash-latest" },
  ];

  const startedAt = Date.now();
  const totalBudgetMs = 42_000;
  const perAttemptMaxMs = hasMedia ? 18_000 : 11_000;

  let lastError = "No se pudo conectar con Gemini.";

  for (const candidate of candidates) {
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs < 3_500) {
      lastError = "La IA tardó demasiado por alta demanda. Intenta de nuevo en unos segundos.";
      break;
    }

    const attemptTimeoutMs = Math.min(perAttemptMaxMs, remainingMs - 1_000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${candidate.model}:generateContent?key=${apiKey}`;
      const generationConfig: Record<string, unknown> = {
        temperature: 0.2,
        responseMimeType: "application/json",
      };
      if (candidate.thinkingLevel) {
        generationConfig.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(attemptTimeoutMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts }],
          generationConfig,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `Gemini (${candidate.model}) ${res.status}: ${errBody.slice(0, 220)}`;
        if (
          res.status === 400 ||
          res.status === 404 ||
          res.status === 429 ||
          res.status >= 500
        ) {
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
        return { rawText, modelUsed: candidate.model };
      }
      lastError = `Respuesta vacía de ${candidate.model}`;
    } catch (e: unknown) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        lastError = `Tiempo de espera agotado con ${candidate.model}`;
        continue;
      }
      lastError = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(lastError);
}

function isSetPriceListQuery(text: string): boolean {
  const norm = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return (
    /(precio|tarifa|cuanto vale|cuanto pagan|lista)/.test(norm) &&
    /(conjunto|conjuntos|receta|recetas|modelos|blusa.*pantalon|pantalon.*blusa)/.test(norm)
  );
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada. Inicia sesión nuevamente.", 401);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail("GEMINI_API_KEY no está configurada en el servidor.", 500);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Cuerpo JSON inválido.");
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const audioBase64 =
    typeof body.audioBase64 === "string"
      ? body.audioBase64.replace(/^data:[^;]+;base64,/i, "").trim()
      : "";
  const audioMimeType =
    typeof body.audioMimeType === "string" && body.audioMimeType.trim()
      ? body.audioMimeType.split(";")[0].trim()
      : "audio/webm";
  const imageBase64 =
    typeof body.imageBase64 === "string"
      ? body.imageBase64.replace(/^data:[^;]+;base64,/i, "").trim()
      : "";
  const imageMimeType =
    typeof body.imageMimeType === "string" && body.imageMimeType.trim()
      ? body.imageMimeType.trim()
      : "image/jpeg";

  const requestReport = Boolean(body.requestReport);
  if (!text && !audioBase64 && !imageBase64 && !requestReport) {
    return fail("Envía un mensaje de texto, una nota de voz o una foto.");
  }

  const includeAbbieCatalog = profile.role === "superadmin";
  // Regla autoritativa de servidor:
  // Caso 1: Operario independiente (sin satellite_owner_id) o jefe/superadmin -> rectificación libre inmediata.
  // Caso 2: Operario afiliado a un taller satélite de CoreTextil -> rectificación requiere aprobación del dueño del taller.
  const requiresSatelliteApproval =
    profile.role === "operator" && Boolean(profile.satellite_owner_id);

  const operatorMachine =
    typeof body.operatorMachine === "string" && body.operatorMachine.trim()
      ? body.operatorMachine.trim()
      : includeAbbieCatalog
        ? "Fileteadora"
        : "Plana";

  const lots = Array.isArray(body.lots) ? (body.lots as FieldLot[]) : [];
  const operations = Array.isArray(body.operations) ? (body.operations as FieldOperation[]) : [];
  const novelties = Array.isArray(body.novelties) ? (body.novelties as FieldNovelty[]) : [];
  const activeTimers = Array.isArray(body.activeTimers)
    ? (body.activeTimers as ActiveOperationTimer[])
    : [];
  const customRecipes = Array.isArray(body.customRecipes)
    ? (body.customRecipes as CustomModelRecipe[])
    : [];
  const rawPersona = (body.profile && typeof body.profile === "object"
    ? body.profile
    : {}) as Partial<OperatorPersonaProfile>;
  const persona: OperatorPersonaProfile = {
    operatorName:
      rawPersona.operatorName?.trim() ||
      (typeof body.operatorName === "string" && body.operatorName.trim()) ||
      DEFAULT_OPERATOR_PROFILE.operatorName,
    assistantName: rawPersona.assistantName?.trim() || DEFAULT_OPERATOR_PROFILE.assistantName,
    morningStart: rawPersona.morningStart?.trim() || DEFAULT_OPERATOR_PROFILE.morningStart,
    lunchStart: rawPersona.lunchStart?.trim() || DEFAULT_OPERATOR_PROFILE.lunchStart,
    lunchEnd: rawPersona.lunchEnd?.trim() || DEFAULT_OPERATOR_PROFILE.lunchEnd,
    afternoonEnd: rawPersona.afternoonEnd?.trim() || DEFAULT_OPERATOR_PROFILE.afternoonEnd,
    timeZone: isValidTimeZone(rawPersona.timeZone) ? rawPersona.timeZone.trim() : undefined,
  };

  // Reloj autoritativo del servidor proyectado a la zona horaria IANA del operario
  // (prioridad: perfil manual -> zona autodetectada del dispositivo -> America/Bogota).
  const deviceTimeZone = typeof body.timeZone === "string" ? body.timeZone : undefined;
  const effectiveTimeZone = resolveEffectiveTimeZone(
    persona.timeZone,
    deviceTimeZone,
    DEFAULT_TIME_ZONE
  );
  const serverNow = new Date();
  const todayDate = getLocalDateStr(serverNow, effectiveTimeZone);
  const currentTimeLabel = getLocalTimeLabel(serverNow, effectiveTimeZone);

  const history = Array.isArray(body.history) ? (body.history as FieldChatMessage[]) : [];

  const dbGarments = await loadOperatorGarmentCatalog();
  const catalogBlock = formatCatalogContextForPrompt({
    dbGarments,
    customRecipes: customRecipes as AbbieModelRecipe[],
    includeAbbieCatalog,
  });

  const contextBlock = buildContextBlock({
    persona,
    operatorMachine,
    timeZone: effectiveTimeZone,
    todayDate,
    currentTimeLabel,
    lots,
    operations,
    novelties,
    activeTimers,
    history,
    requestReport,
    catalogBlock,
    requiresSatelliteApproval,
  });

  const parts: Array<Record<string, unknown>> = [{ text: contextBlock }];

  if (imageBase64) {
    parts.push({
      text: "[FOTO ADJUNTA POR EL OPERARIO DEL BULTO O PRENDA EN SU MESA — obsérvala para confirmar prenda, color, tela o detalle]",
    });
    parts.push({
      inline_data: {
        mime_type: imageMimeType,
        data: imageBase64,
      },
    });
  }

  if (audioBase64) {
    parts.push({
      text: "[NOTA DE VOZ DEL OPERARIO EN PLANTA — transcribe fielmente al campo 'transcript' entendiendo términos textiles colombianos (fileteadora, crepé, planero, tiros, entrepierna, pretina, atado, bulto) y extrae todas las acciones correspondientes]",
    });
    parts.push({
      inline_data: {
        mime_type: audioMimeType,
        data: audioBase64,
      },
    });
  }

  const userTurnText = requestReport
    ? text || "Dame el reporte de hoy y dime qué datos te faltan para dejar la cuenta completa."
    : text || (audioBase64 ? "Escucha mi nota de voz y registra mis avances." : "Revisa esta foto del bulto que estoy trabajando.");

  parts.push({ text: `MENSAJE ACTUAL DEL OPERARIO:\n${userTurnText}` });

  const hasMedia = Boolean(audioBase64 || imageBase64);

  try {
    const { rawText, modelUsed } = await callGeminiMultimodal(apiKey, parts, hasMedia);
    let parsed: {
      transcript?: string | null;
      reply?: string;
      actions?: FieldNotebookAction[];
      missingDataHints?: string[];
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      const m = rawText.match(/\{[\s\S]*\}/);
      if (!m) {
        parsed = { reply: rawText.slice(0, 600), actions: [], missingDataHints: [] };
      } else {
        try {
          parsed = JSON.parse(m[0]);
        } catch {
          parsed = { reply: rawText.slice(0, 600), actions: [], missingDataHints: [] };
        }
      }
    }

    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const missingDataHints = Array.isArray(parsed.missingDataHints)
      ? parsed.missingDataHints.map((h) => String(h)).slice(0, 6)
      : [];

    return ok({
      modelUsed,
      resolvedTimeZone: effectiveTimeZone,
      serverTodayDate: todayDate,
      serverTimeLabel: currentTimeLabel,
      requiresSatelliteApproval,
      transcript: typeof parsed.transcript === "string" && parsed.transcript.trim() ? parsed.transcript.trim() : null,
      reply:
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : "Anotado en tu cuaderno de campo.",
      actions,
      missingDataHints,
    });
  } catch (err: unknown) {
    // Respaldo instantáneo si el operario pidió la lista de precios por conjunto durante un pico de demanda de Gemini
    if (!hasMedia && text && isSetPriceListQuery(text)) {
      return ok({
        modelUsed: "local-catalog-fallback",
        transcript: null,
        reply: `${formatRecipesSummaryText(
          customRecipes as AbbieModelRecipe[],
          operatorMachine,
          includeAbbieCatalog
        )}\n\n💡 También puedes abrir el botón **📚 Conjuntos** arriba para consultar, agregar o editar conjuntos con tu experiencia personal al instante.`,
        actions: [],
        missingDataHints: [],
      });
    }

    const msg = err instanceof Error ? err.message : "Error procesando con IA.";
    return fail(`No se pudo procesar tu mensaje con la IA: ${msg}`, 503);
  }
}
