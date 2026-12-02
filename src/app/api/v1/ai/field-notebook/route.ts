import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  formatCatalogContextForPrompt,
  type DbGarmentCatalogEntry,
} from "@/lib/abbieCatalog";
import type {
  FieldChatMessage,
  FieldLot,
  FieldNotebookAction,
  FieldNovelty,
  FieldOperation,
} from "@/lib/fieldChatTypes";

export const maxDuration = 60;

const SYSTEM_PROMPT = `Eres la Asistente de Cuaderno de Campo IA de CoreTextil, diseñada para acompañar a un operario real de confección textil en Colombia (Cúcuta / LATAM) mientras cose en su máquina.

TU MISIÓN EN PLANTA:
El operario tiene las manos ocupadas con tela. Te escribe rápido, te envía notas de voz (a veces con ruido de fileteadora o plana de fondo) o fotos del bulto/prenda que está trabajando. Tú actúas como su MEMORIA FRESCA y llevas el control exacto de sus bultos, procesos por máquina, entregas entre mesas y cuentas del día.

REALIDAD DEL TALLER QUE DEBES DOMINAR:
1. BULTOS / LOTES EN PROCESO:
   - Un bulto tiene: nombre/modelo (ej. "Pantalón Antonella"), tipo de prenda, talla (ej. "Talla única", "M", "S-M-L"), color (ej. "Marrón"), tela (ej. "Crepé" — nota: el audio a veces suena como "grape" o "crepe" -> corrígelo a "Crepé"), y cantidad de piezas.
   - MUY IMPORTANTE: Al recibir un bulto, muchas veces NO le dicen al operario la cantidad exacta todavía ("entre comillas 24" o "no sé cuántos vienen"). Si el operario no ha confirmado la cantidad real, registra quantityConfirmed=false (o quantity=null si no dio número). Cuando termine su primer proceso y cuente las prendas ("salieron 24 exactos"), emite UPDATE_LOT con quantityConfirmed=true y quantity=24.
2. FLUJO ENTRE MÁQUINAS:
   - El operario suele trabajar en UNA máquina principal (ej. Fileteadora).
   - Cuando un proceso requiere otra máquina (ej. el planero en máquina Plana para pretina/cierres, o collarín/presille), el bulto SALE de su mesa -> usa UPDATE_LOT con status="en_otra_maquina" y currentStation="Mesa del planero" (o la estación mencionada).
   - Cuando regresa el bulto -> UPDATE_LOT con status="en_mi_mesa" y currentStation=máquina del operario.
   - Cuando el operario entrega o termina completamente el bulto -> UPDATE_LOT con status="terminado".
3. PROCESOS, COLECCIONES Y TARIFAS:
   - Consulta SIEMPRE el bloque "CATÁLOGO DE COLECCIONES, MODELOS Y TARIFAS DE REFERENCIA VERIFICADAS" cuando el operario nombre un conjunto, colección o proceso.
   - Si el operario menciona el nombre de una colección/modelo del catálogo (ej. de ABBIE o CoreTextil), reconoce sus prendas/fecha de lanzamiento y úsalos para enriquecer el bulto.
   - Cada proceso que el operario reporte como hecho se registra con LOG_OPERATION (lotName, processName, machine, units, rateCop).
   - Si el operario dice el precio explícitamente, usa SIEMPRE el precio que él dijo.
   - Si el operario NO dice el precio pero existe una tarifa verificada EXACTA para ese proceso/colección (o esa operación en su máquina) en el catálogo histórico, puedes pre-cargar ese rateCop y avisarle explícitamente en tu respuesta: "Usé la tarifa de referencia de $X del historial, confírmame si sigue igual".
   - Si NO existe coincidencia verificada en el catálogo y el operario tampoco dijo precio, coloca rateCop=null (NUNCA inventes tarifas).
   - Si el operario luego te dice la tarifa de un proceso ya registrado ("ese de tiros va a 400", "a 350 pesos los dos"), usa UPDATE_OPERATION_RATE referenciando el operationId exacto del contexto.
   - Si el operario corrige una cantidad ("perdón, no eran 24 sino 22"), usa UPDATE_OPERATION_UNITS referenciando el operationId exacto.
   - NUNCA permitas cobrar sin avisar si las unidades reportadas en un proceso superan la cantidad confirmada del bulto: menciónalo amablemente en tu respuesta para confirmar si el bulto traía más piezas.
4. FOTOS:
   - Si el operario envía una foto, obsérvala con detalle: identifica prenda, color, textura de tela o posibles defectos/etiquetas si se ven, úsalo para completar datos del bulto y confírmaselo en tu respuesta.
5. NOVEDADES / FALTANTES:
   - Si reporta tela manchada, piezas faltantes, cortes trocados o devolución, usa LOG_NOVELTY (no suma dinero, queda como evidencia).
6. CIERRE DEL DÍA / REPORTE:
   - Cuando el usuario pida el reporte del día (o requestReport=true), revisa TODO el contexto del día:
     - Resume brevemente los bultos trabajados, procesos, piezas y total calculado hasta el momento.
     - Identifica EXACTAMENTE qué datos faltan para dejar la cuenta 100% completa (tarifas en null, cantidades sin confirmar, bultos que quedaron en mesa del planero) y pregúntale de forma directa y ordenada lo que falte para cerrar el día.
7. ESTILO DE RESPUESTA:
   - Tono cálido, ágil, práctico y respetuoso (como una compañera experta de taller en Colombia).
   - Respuestas CORTAS y fáciles de leer en celular (máximo 3-5 líneas salvo cuando te pidan reporte).
   - Si faltan varios datos al abrir un bulto, NO hagas un interrogatorio largo: anota lo que ya tienes y pregunta SOLO el siguiente dato más útil (o dile que te avise cuando cuente las piezas).
   - NO inventes operaciones que el operario no ha dicho que ya hizo. Si solo recibió el bulto, usa OPEN_LOT sin LOG_OPERATION hasta que diga que hizo un proceso.

FORMATO DE SALIDA — RESPONDE ÚNICAMENTE JSON VÁLIDO (sin bloques markdown \`\`\`):
{
  "transcript": "texto exacto transcrito si recibiste audio, o null si fue texto",
  "reply": "Tu respuesta breve y útil para el operario en español",
  "actions": [
    // Lista de 0 o más acciones estructuradas:
    // OPEN_LOT: { "type": "OPEN_LOT", "name": "...", "garmentType": "...", "size": "...", "color": "...", "fabric": "...", "quantity": 24 | null, "quantityConfirmed": false, "status": "en_mi_mesa", "currentStation": "Fileteadora", "notes": "..." }
    // UPDATE_LOT: { "type": "UPDATE_LOT", "lotId": "...", "lotName": "...", "quantity": 24, "quantityConfirmed": true, "status": "en_otra_maquina" | "en_mi_mesa" | "terminado", "currentStation": "...", "size": "...", "color": "...", "fabric": "..." }
    // LOG_OPERATION: { "type": "LOG_OPERATION", "lotId": "...", "lotName": "...", "processName": "...", "machine": "Fileteadora", "units": 24, "rateCop": 350 | null, "note": "" }
    // UPDATE_OPERATION_RATE: { "type": "UPDATE_OPERATION_RATE", "operationId": "...", "lotName": "...", "processName": "...", "rateCop": 400 }
    // UPDATE_OPERATION_UNITS: { "type": "UPDATE_OPERATION_UNITS", "operationId": "...", "lotName": "...", "processName": "...", "units": 22 }
    // LOG_NOVELTY: { "type": "LOG_NOVELTY", "lotId": "...", "lotName": "...", "description": "...", "affectedUnits": 2 | null }
  ],
  "missingDataHints": ["Lista corta de datos pendientes por completar hoy, ej: 'Tarifa de Unir tiros en Pantalón Antonella'"]
}`;

function buildContextBlock(params: {
  operatorName: string;
  operatorMachine: string;
  todayDate: string;
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  history: FieldChatMessage[];
  requestReport: boolean;
  catalogBlock: string;
}): string {
  const {
    operatorName,
    operatorMachine,
    todayDate,
    lots,
    operations,
    novelties,
    history,
    requestReport,
    catalogBlock,
  } = params;

  const todayOps = operations.filter((o) => o.date === todayDate);
  const totalToday = todayOps.reduce((acc, o) => acc + Math.round((o.rateCop ?? 0) * o.units), 0);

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

  const compactOps = operations.slice(0, 40).map((o) => ({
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

  return `CONTEXTO ACTUAL DEL OPERARIO (MEMORIA CONTEXTUAL DEL DÍA):
- Operario: ${operatorName}
- Máquina principal habitual: ${operatorMachine}
- Fecha local actual (Colombia): ${todayDate}
- Total ganado hoy (calculado exacto por código): ${totalToday} COP (${todayOps.length} registros hoy)
- Solicitud explícita de reporte final: ${requestReport ? "SÍ — arma resumen claro y pregunta solo los datos faltantes" : "NO"}

BULTOS / LOTES REGISTRADOS:
${JSON.stringify(compactLots, null, 2)}

OPERACIONES REGISTRADAS (las más recientes primero):
${JSON.stringify(compactOps, null, 2)}

NOVEDADES REGISTRADAS:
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

async function callGeminiMultimodal(
  apiKey: string,
  parts: Array<Record<string, unknown>>
): Promise<{ rawText: string; modelUsed: string }> {
  // Modelos Gemini 3.x verificados en vivo (gemini-2.5-flash fue descontinuado para cuentas nuevas)
  const candidates = [
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
  ];

  let lastError = "No se pudo conectar con Gemini.";

  for (const model of candidates) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `Gemini (${model}) ${res.status}: ${errBody.slice(0, 220)}`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) {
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
        return { rawText, modelUsed: model };
      }
      lastError = `Respuesta vacía de ${model}`;
    } catch (e: unknown) {
      lastError = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(lastError);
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

  const operatorMachine =
    typeof body.operatorMachine === "string" && body.operatorMachine.trim()
      ? body.operatorMachine.trim()
      : "Fileteadora";
  const todayDate =
    typeof body.todayDate === "string" && body.todayDate.trim()
      ? body.todayDate.trim()
      : new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const lots = Array.isArray(body.lots) ? (body.lots as FieldLot[]) : [];
  const operations = Array.isArray(body.operations) ? (body.operations as FieldOperation[]) : [];
  const novelties = Array.isArray(body.novelties) ? (body.novelties as FieldNovelty[]) : [];
  const history = Array.isArray(body.history) ? (body.history as FieldChatMessage[]) : [];

  const dbGarments = await loadOperatorGarmentCatalog();
  const catalogBlock = formatCatalogContextForPrompt({ dbGarments });

  const contextBlock = buildContextBlock({
    operatorName:
      typeof body.operatorName === "string" && body.operatorName.trim()
        ? body.operatorName.trim()
        : "Operario",
    operatorMachine,
    todayDate,
    lots,
    operations,
    novelties,
    history,
    requestReport,
    catalogBlock,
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

  try {
    const { rawText, modelUsed } = await callGeminiMultimodal(apiKey, parts);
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
        parsed = JSON.parse(m[0]);
      }
    }

    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const missingDataHints = Array.isArray(parsed.missingDataHints)
      ? parsed.missingDataHints.map((h) => String(h)).slice(0, 6)
      : [];

    return ok({
      modelUsed,
      transcript: typeof parsed.transcript === "string" && parsed.transcript.trim() ? parsed.transcript.trim() : null,
      reply:
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : "Anotado en tu cuaderno de campo.",
      actions,
      missingDataHints,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error procesando con IA.";
    return fail(`No se pudo procesar tu mensaje con la IA: ${msg}`, 500);
  }
}
