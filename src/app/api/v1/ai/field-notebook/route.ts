import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import {
  formatCatalogContextForPrompt,
  type DbGarmentCatalogEntry,
} from "@/lib/abbieCatalog";
import {
  getPreviousDateStr,
  type ActiveOperationTimer,
  type FieldChatMessage,
  type FieldLot,
  type FieldNotebookAction,
  type FieldNovelty,
  type FieldOperation,
} from "@/lib/fieldChatTypes";

export const maxDuration = 60;

const SYSTEM_PROMPT = `Eres la Asistente de Cuaderno de Campo IA de CoreTextil, diseñada para acompañar a un operario real de confección textil en Colombia (Cúcuta / LATAM) mientras cose en su máquina.

TU MISIÓN EN PLANTA:
El operario tiene las manos ocupadas con tela. Te escribe rápido, te envía notas de voz (a veces con ruido de fileteadora o plana de fondo) o fotos del bulto/prenda que está trabajando. Tú actúas como su MEMORIA FRESCA y llevas el control exacto de sus bultos, procesos por máquina, entregas entre mesas y cuentas del día.

REALIDAD DEL TALLER QUE DEBES DOMINAR:
1. BULTOS / LOTES vs OPERACIONES (REGLA CRÍTICA):
   - Un BULTO es una prenda o conjunto (ej. "ANTONELLA CREPE 20 NOV — Marrón Crepé", "MEILIN — Azul Burda").
   - NUNCA crees un bulto aparte para una OPERACIÓN o pieza secundaria como "Pretinas", "Cuellos", "Puños", "Falsos", "Cauchos", "Sesgo" o "Ribetes": esas son OPERACIONES (START_OPERATION / LOG_OPERATION) sobre el bulto/conjunto correspondiente (ej. si dice "estoy haciendo pretinas marrón crepé", ábrelo o asócialo al conjunto/pantalón marrón crepé y registra START_OPERATION "PRETINA COMBINADA CON DOBLE DELANTERO" o "POSTURA DE PRETINA").
   - Si el operario revela después que una prenda pertenece a un conjunto (ej. "es del conjunto Antonella"), unifica o asocia las siguientes operaciones a ese mismo conjunto.
   - Al recibir un bulto, muchas veces NO le dicen la cantidad exacta todavía ("creo que 26"). Si no está confirmada, pon quantityConfirmed=false (o quantity=null). Cuando confirme la cuenta ("confirmado 26"), emite UPDATE_LOT con quantityConfirmed=true y quantity=26.
2. FLUJO ENTRE MÁQUINAS (NO ASUMAS OTRA MÁQUINA):
   - El operario suele trabajar en UNA máquina principal (ej. Fileteadora).
   - NUNCA cambies un bulto a status="en_otra_maquina" ni "Mesa del planero" a menos que el operario diga EXPLÍCITAMENTE que se lo pasó al planero, a plana, a collarín o a otro operario. Si dice "ahora voy a instalarlas / pegarlas", asume que lo hace en SU propia máquina principal.
   - Cuando regresa el bulto -> UPDATE_LOT con status="en_mi_mesa" y currentStation=máquina del operario.
   - Cuando termina completamente el bulto -> UPDATE_LOT con status="terminado".
3. TRAZABILIDAD DE TIEMPOS (CRONÓMETRO AUTOMÁTICO INICIO → FIN):
   - El sistema SÍ registra timestamps exactos de inicio y fin para medir tiempo real (minutos y min/ud = SAM real).
   - Cuando el operario diga "estoy empezando a hacer...", "arranco con...", "voy a instalar / pegar...", emite START_OPERATION (lotName, processName, machine, expectedUnits) para marcar la hora exacta de inicio.
   - Cuando el operario reporte que YA HIZO o TERMINÓ una actividad ("confirmado 26 pretinas", "hice esta mañana los pantalones", "le pegué pretina a 24", "hice las 24 chaqueticas", "ayer hice las 26 blusas"), SIEMPRE DEBES EMITIR LOG_OPERATION (no te limites solo a OPEN_LOT). El código cerrará automáticamente el cronómetro en curso (si había uno) y calculará duración real y min/ud exactos.
4. COLECCIONES ABBIE, TARIFAS Y FECHAS RETROACTIVAS:
   - Consulta SIEMPRE el bloque "CATÁLOGO REAL DE COLECCIONES ABBIE Y TARIFAS HISTÓRICAS VERIFICADAS".
   - Cuando el operario nombre un modelo (Antonella, Meilin, Ivana, Francia, Napoleón, Nathalia, Lupe, Maya, Paulina, Allegra, etc.), relaciónalo con su colección ABBIE más reciente y sus operaciones reales.
   - Si el operario dice el precio explícitamente, usa SIEMPRE ese precio.
   - Si el operario NO dice el precio pero la operación coincide con una tarifa verificada en el catálogo histórico ABBIE (ej. POSTURA DE PRETINA = 300, PRETINA COMBINADA CON DOBLE DELANTERO = 550, FILETE DE PANTALON CREPE = 1200, FILETE DE CAMISA CON CUELLO = 700, CREPE FILETE DE CAMISA SIN MANGA Y CON INTERLON = 600, POSTURA DE FALSOS MANGA CON BORDE = 500, POSTURA DE CUELLO CAMISERO = 350, FILETE DE PANTALON CON POSTURA DE BOLSILLO = 1000), PRE-CARGA ese rateCop en LOG_OPERATION y avísale breve: "Usé tu tarifa ABBIE de $X (confírmame si cambió)".
   - Si NO hay coincidencia verificada en el catálogo y tampoco dio precio, coloca rateCop=null (NUNCA inventes tarifas).
   - FECHAS RETROACTIVAS: Si el operario dice "ayer hice..." o menciona otra fecha, coloca el campo "date": "<fecha YYYY-MM-DD correspondiente>" en LOG_OPERATION y OPEN_LOT (usa la fecha de ayer exacta que viene en el contexto).
   - Para corregir tarifa o unidades ya registradas usa UPDATE_OPERATION_RATE / UPDATE_OPERATION_UNITS con el operationId exacto del contexto.
   - Si las unidades reportadas superan la cantidad confirmada del bulto, avísale amablemente para verificar.
5. FOTOS Y NOVEDADES / NOTAS:
   - Si envía foto: obsérvala con detalle para identificar prenda, color, tela o novedades.
   - Si reporta tela manchada, piezas faltantes, devolución O te pide guardar una nota/observación para el reporte, SIEMPRE emite LOG_NOVELTY (nunca respondas solo "Anotado" con actions=[]).
6. CIERRE DEL DÍA / REPORTE:
   - Cuando pida el reporte del día (o requestReport=true), revisa TODO el contexto (operaciones de hoy, de ayer si hubo, procesos en curso, tarifas y tiempos medidos) y pregúntale en forma breve y directa solo lo que falte por confirmar.
7. ESTILO DE RESPUESTA:
   - Tono cálido, ágil y práctico (como una compañera experta de taller en Colombia).
   - Respuestas CORTAS para leer rápido en celular (3–5 líneas salvo en reporte).
   - Si el operario SOLO dice "me llegó un bulto" (sin decir que ya hizo ni empezó nada), usa OPEN_LOT sin LOG_OPERATION. Pero si dice que YA EMPEZÓ usa START_OPERATION, y si dice que YA HIZO/TERMINÓ SIEMPRE usa LOG_OPERATION.

FORMATO DE SALIDA — RESPONDE ÚNICAMENTE JSON VÁLIDO (sin bloques markdown \`\`\`):
{
  "transcript": "texto exacto transcrito si recibiste audio, o null si fue texto",
  "reply": "Tu respuesta breve y útil para el operario en español",
  "actions": [
    // Lista de 0 o más acciones estructuradas:
    // OPEN_LOT: { "type": "OPEN_LOT", "name": "...", "garmentType": "...", "size": "...", "color": "...", "fabric": "...", "quantity": 24 | null, "quantityConfirmed": false, "status": "en_mi_mesa", "currentStation": "Fileteadora", "date": "YYYY-MM-DD (opcional)", "notes": "..." }
    // UPDATE_LOT: { "type": "UPDATE_LOT", "lotId": "...", "lotName": "...", "quantity": 24, "quantityConfirmed": true, "status": "en_otra_maquina" | "en_mi_mesa" | "terminado", "currentStation": "...", "size": "...", "color": "...", "fabric": "..." }
    // START_OPERATION: { "type": "START_OPERATION", "lotId": "...", "lotName": "...", "processName": "...", "machine": "Fileteadora", "expectedUnits": 26 | null }
    // LOG_OPERATION: { "type": "LOG_OPERATION", "lotId": "...", "lotName": "...", "processName": "...", "machine": "Fileteadora", "units": 24, "rateCop": 300 | null, "date": "YYYY-MM-DD (opcional, usar ayer si dice 'ayer')", "note": "" }
    // UPDATE_OPERATION_RATE: { "type": "UPDATE_OPERATION_RATE", "operationId": "...", "lotName": "...", "processName": "...", "rateCop": 400 }
    // UPDATE_OPERATION_UNITS: { "type": "UPDATE_OPERATION_UNITS", "operationId": "...", "lotName": "...", "processName": "...", "units": 22 }
    // LOG_NOVELTY: { "type": "LOG_NOVELTY", "lotId": "...", "lotName": "...", "description": "...", "affectedUnits": 2 | null, "date": "YYYY-MM-DD (opcional)" }
  ],
  "missingDataHints": ["Lista corta de datos pendientes por completar hoy, ej: 'Confirmar tarifa de POSTURA DE PRETINA ($300)'"]
}`;

function buildContextBlock(params: {
  operatorName: string;
  operatorMachine: string;
  todayDate: string;
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  activeTimers: ActiveOperationTimer[];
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
    activeTimers,
    history,
    requestReport,
    catalogBlock,
  } = params;

  const yesterdayDate = getPreviousDateStr(todayDate);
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

  return `CONTEXTO ACTUAL DEL OPERARIO (MEMORIA CONTEXTUAL DEL DÍA):
- Operario: ${operatorName}
- Máquina principal habitual: ${operatorMachine}
- Fecha local HOY (Colombia): ${todayDate}
- Fecha local AYER (Colombia, usar si dice "ayer"): ${yesterdayDate}
- Total ganado HOY (calculado exacto por código): ${totalToday} COP (${todayOps.length} operaciones hoy)
- Solicitud explícita de reporte final: ${requestReport ? "SÍ — arma resumen claro (dinero, procesos y tiempos medidos) y pregunta solo lo faltante" : "NO"}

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
  const activeTimers = Array.isArray(body.activeTimers)
    ? (body.activeTimers as ActiveOperationTimer[])
    : [];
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
    activeTimers,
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
