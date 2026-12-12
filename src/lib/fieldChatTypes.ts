// Tipos y utilidades matemáticas puras para el Cuaderno de Campo IA (Chat + Voz + Foto)
// Regla arquitectónica: la IA interpreta lenguaje natural, voz y fotos;
// el código TypeScript realiza el 100% de las sumas y cálculos financieros (0% error aritmético).

export type LotLocationStatus = "en_mi_mesa" | "en_otra_maquina" | "terminado";

export interface FieldLot {
  id: string;
  name: string;               // ej. "Pantalón Antonella"
  garmentType: string;        // ej. "Pantalón"
  size: string;               // ej. "Talla única" | "M" | "S-M-L"
  color: string;              // ej. "Marrón"
  fabric: string;             // ej. "Crepé"
  quantity: number | null;    // null = aún no contada ("por confirmar")
  quantityConfirmed: boolean; // true cuando el operario ya confirmó la cuenta real
  status: LotLocationStatus;  // "en_mi_mesa" | "en_otra_maquina" | "terminado"
  currentStation: string;     // ej. "Fileteadora" | "Mesa del planero" | "Collarín"
  photo?: string | null;
  createdDate: string;        // YYYY-MM-DD (hora Colombia America/Bogota)
  updatedAt: string;
  notes?: string;
}

export interface ActiveOperationTimer {
  id: string;
  lotId?: string;
  lotName: string;
  processName: string;
  machine: string;
  startedAt: string;        // ISO timestamp exacto de inicio
  startedTimeLabel: string; // HH:mm (hora Colombia)
  date: string;             // YYYY-MM-DD (hora Colombia)
  expectedUnits?: number | null;
}

export interface FieldOperation {
  id: string;
  lotId: string;
  lotName: string;
  processName: string;        // ej. "POSTURA DE PRETINA"
  machine: string;            // ej. "Fileteadora" | "Plana" | "Collarín"
  units: number;              // unidades procesadas
  rateCop: number | null;     // null = tarifa pendiente por confirmar
  totalCop: number;           // calculado siempre en código: Math.round((rateCop ?? 0) * units)
  date: string;               // YYYY-MM-DD (America/Bogota)
  timeLabel: string;          // HH:mm de cierre/registro
  startedAt?: string | null;        // ISO timestamp inicio (si se cronometró)
  completedAt?: string | null;      // ISO timestamp fin
  durationMinutes?: number | null;  // minutos exactos entre inicio y fin
  minutesPerUnit?: number | null;   // SAM real observado (min/ud)
  unitsPerHour?: number | null;     // ritmo real observado (uds/hora)
  photo?: string | null;
  note?: string;
}

export interface FieldNovelty {
  id: string;
  lotId?: string | null;
  lotName: string;
  description: string;
  affectedUnits?: number | null;
  date: string;
  timeLabel: string;
  photo?: string | null;
}

export const DEFAULT_TIME_ZONE = "America/Bogota";

export const LATAM_TIMEZONE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "🌐 Automática (zona del dispositivo)" },
  { value: "America/Bogota", label: "🇨🇴 Colombia (Bogotá, UTC-5)" },
  { value: "America/Caracas", label: "🇻🇪 Venezuela (Caracas, UTC-4)" },
  { value: "America/Montevideo", label: "🇺🇾 Uruguay (Montevideo, UTC-3)" },
  { value: "America/Argentina/Buenos_Aires", label: "🇦🇷 Argentina (Buenos Aires, UTC-3)" },
  { value: "America/Santiago", label: "🇨🇱 Chile (Santiago, UTC-4/-3)" },
  { value: "America/Lima", label: "🇵🇪 Perú (Lima, UTC-5)" },
  { value: "America/Guayaquil", label: "🇪🇨 Ecuador (Guayaquil, UTC-5)" },
  { value: "America/Mexico_City", label: "🇲🇽 México (CDMX, UTC-6)" },
  { value: "America/La_Paz", label: "🇧🇴 Bolivia (La Paz, UTC-4)" },
  { value: "America/Asuncion", label: "🇵🇾 Paraguay (Asunción, UTC-4/-3)" },
  { value: "America/Panama", label: "🇵🇦 Panamá (UTC-5)" },
  { value: "America/Costa_Rica", label: "🇨🇷 Costa Rica (UTC-6)" },
  { value: "America/Santo_Domingo", label: "🇩🇴 Rep. Dominicana (UTC-4)" },
  { value: "America/Guatemala", label: "🇬🇹 Guatemala (UTC-6)" },
  { value: "America/New_York", label: "🇺🇸 EE. UU. Este (UTC-5/-4)" },
  { value: "Europe/Madrid", label: "🇪🇸 España (Madrid, UTC+1/+2)" },
];

export interface OperatorPersonaProfile {
  operatorName: string;   // ej. "Wily"
  assistantName: string;  // ej. "Beatriz"
  morningStart: string;   // "07:30"
  lunchStart: string;     // "12:00"
  lunchEnd: string;       // "13:30"
  afternoonEnd: string;   // "18:00"
  timeZone?: string;      // IANA opcional (ej. "America/Montevideo"); vacío = autodetección del dispositivo
}

export const DEFAULT_OPERATOR_PROFILE: OperatorPersonaProfile = {
  operatorName: "Operario",
  assistantName: "CoreTextil IA",
  morningStart: "08:00",
  lunchStart: "12:00",
  lunchEnd: "13:00",
  afternoonEnd: "17:00",
};

/** Extrae un nombre corto limpio desde profiles.full_name (ej. "Andreína Gómez" -> "Andreína"). */
export function extractFirstName(fullName?: string | null): string {
  const clean = (fullName || "").trim();
  if (!clean) return DEFAULT_OPERATOR_PROFILE.operatorName;
  const first = clean.split(/\s+/)[0]?.trim();
  return first || DEFAULT_OPERATOR_PROFILE.operatorName;
}

/** Construye la ficha inicial personalizada para cada cuenta sin mezclar datos de otros usuarios. */
export function buildDefaultProfileForUser(fullName?: string | null): OperatorPersonaProfile {
  return {
    ...DEFAULT_OPERATOR_PROFILE,
    operatorName: extractFirstName(fullName),
  };
}

/**
 * Corrige automáticamente cuentas de otros usuarios que hayan abierto el chat antes de este fix
 * y heredado en localStorage/nube los valores fijos legacy ("Wily" / "Beatriz" / "07:30-18:00").
 * Nunca altera la cuenta del superadmin ni perfiles cuya cuenta sí corresponde a Wily.
 */
export function sanitizeInheritedLegacyProfile(params: {
  profile?: Partial<OperatorPersonaProfile> | null;
  accountFullName?: string | null;
  allowLegacyOwnerDefaults?: boolean;
  hasUserOperations?: boolean;
}): OperatorPersonaProfile {
  const fallback = buildDefaultProfileForUser(params.accountFullName);
  const raw = params.profile;
  if (!raw) return fallback;

  const merged: OperatorPersonaProfile = {
    operatorName: raw.operatorName?.trim() || fallback.operatorName,
    assistantName: raw.assistantName?.trim() || fallback.assistantName,
    morningStart: raw.morningStart?.trim() || fallback.morningStart,
    lunchStart: raw.lunchStart?.trim() || fallback.lunchStart,
    lunchEnd: raw.lunchEnd?.trim() || fallback.lunchEnd,
    afternoonEnd: raw.afternoonEnd?.trim() || fallback.afternoonEnd,
    timeZone: isValidTimeZone(raw.timeZone) ? raw.timeZone.trim() : undefined,
  };

  if (params.allowLegacyOwnerDefaults) return merged;

  const accountLower = (params.accountFullName || "").toLowerCase();
  const accountIsWily = /\bwil+y\b/.test(accountLower);
  if (accountIsWily) return merged;

  const hasLegacyOwnerPersona =
    merged.operatorName.toLowerCase() === "wily" &&
    merged.assistantName.toLowerCase() === "beatriz";

  if (!hasLegacyOwnerPersona) return merged;

  const hasLegacySchedule =
    merged.morningStart === "07:30" &&
    merged.lunchStart === "12:00" &&
    merged.lunchEnd === "13:30" &&
    merged.afternoonEnd === "18:00";

  return {
    operatorName: fallback.operatorName,
    assistantName: DEFAULT_OPERATOR_PROFILE.assistantName,
    morningStart: hasLegacySchedule && !params.hasUserOperations ? fallback.morningStart : merged.morningStart,
    lunchStart: hasLegacySchedule && !params.hasUserOperations ? fallback.lunchStart : merged.lunchStart,
    lunchEnd: hasLegacySchedule && !params.hasUserOperations ? fallback.lunchEnd : merged.lunchEnd,
    afternoonEnd: hasLegacySchedule && !params.hasUserOperations ? fallback.afternoonEnd : merged.afternoonEnd,
    timeZone: merged.timeZone,
  };
}

export interface CustomModelRecipe {
  modelKey: string;
  displayName: string;
  fabric: string;
  machine: string;
  verifiedSource: "user_custom";
  operations: Array<{
    operationName: string;
    part: string;
    rateCop: number;
    machine?: string;
  }>;
  notes?: string;
}

export type RectificationChangeType = "delete" | "update_units" | "update_rate";
export type RectificationStatus = "pending" | "approved" | "rejected";

export interface FieldRectificationRequest {
  id: string;
  operationId: string;
  lotName: string;
  processName: string;
  machine: string;
  date: string;
  changeType: RectificationChangeType;
  previousUnits: number;
  previousRateCop: number | null;
  previousTotalCop: number;
  proposedUnits?: number;
  proposedRateCop?: number | null;
  proposedTotalCop: number;
  reason: string;
  status: RectificationStatus;
  requestedAt: string;
  decidedAt?: string | null;
  decidedByName?: string | null;
}

export interface AppliedActionSummary {
  type:
    | "OPEN_LOT"
    | "UPDATE_LOT"
    | "START_OPERATION"
    | "LOG_OPERATION"
    | "UPDATE_OPERATION_RATE"
    | "UPDATE_OPERATION_UNITS"
    | "UPDATE_OPERATION"
    | "DELETE_OPERATION"
    | "RECTIFICATION_PENDING"
    | "LOG_NOVELTY"
    | "SAVE_CUSTOM_RECIPE"
    | "UPDATE_PROFILE";
  label: string;
  detail: string;
  amountCop?: number | null;
  operationId?: string;
  lotId?: string;
  warning?: string;
}

export interface FieldChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  transcript?: string | null;
  image?: string | null;
  hasAudio?: boolean;
  timeLabel: string;
  date: string;
  appliedActions?: AppliedActionSummary[];
  missingDataHints?: string[];
}

export type FieldNotebookAction =
  | {
      type: "OPEN_LOT";
      name: string;
      garmentType?: string;
      size?: string;
      color?: string;
      fabric?: string;
      quantity?: number | null;
      quantityConfirmed?: boolean;
      status?: LotLocationStatus;
      currentStation?: string;
      date?: string; // YYYY-MM-DD opcional (ej. ayer)
      notes?: string;
    }
  | {
      type: "UPDATE_LOT";
      lotId?: string;
      lotName?: string;
      name?: string;
      size?: string;
      color?: string;
      fabric?: string;
      quantity?: number | null;
      quantityConfirmed?: boolean;
      status?: LotLocationStatus;
      currentStation?: string;
      notes?: string;
    }
  | {
      type: "START_OPERATION";
      lotId?: string;
      lotName: string;
      processName: string;
      machine?: string;
      expectedUnits?: number | null;
      startedAt?: string;
    }
  | {
      type: "LOG_OPERATION";
      lotId?: string;
      lotName: string;
      processName: string;
      machine?: string;
      units: number;
      rateCop?: number | null;
      date?: string; // YYYY-MM-DD opcional para registros retroactivos (ej. ayer)
      note?: string;
    }
  | {
      type: "UPDATE_OPERATION_RATE";
      operationId?: string;
      lotName?: string;
      processName?: string;
      rateCop: number;
      reason?: string;
    }
  | {
      type: "UPDATE_OPERATION_UNITS";
      operationId?: string;
      lotName?: string;
      processName?: string;
      units: number;
      reason?: string;
    }
  | {
      type: "UPDATE_OPERATION";
      operationId?: string;
      lotName?: string;
      processName?: string;
      newLotName?: string;
      newProcessName?: string;
      newMachine?: string;
      units?: number;
      rateCop?: number;
      date?: string;
      reason?: string;
    }
  | {
      type: "DELETE_OPERATION";
      operationId?: string;
      lotName?: string;
      processName?: string;
      units?: number | null;
      date?: string;
      reason?: string;
    }
  | {
      type: "LOG_NOVELTY";
      lotId?: string;
      lotName?: string;
      description: string;
      affectedUnits?: number | null;
      date?: string;
    }
  | {
      type: "SAVE_CUSTOM_RECIPE";
      modelKey: string;
      displayName: string;
      fabric?: string;
      machine?: string;
      operations: Array<{
        operationName: string;
        part?: string;
        rateCop: number;
      }>;
      notes?: string;
    }
  | {
      type: "UPDATE_PROFILE";
      operatorName?: string;
      assistantName?: string;
      morningStart?: string;
      lunchStart?: string;
      lunchEnd?: string;
      afternoonEnd?: string;
      timeZone?: string;
    };

export interface FieldNotebookState {
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  messages: FieldChatMessage[];
  activeTimers?: ActiveOperationTimer[];
  customRecipes?: CustomModelRecipe[];
  rectificationRequests?: FieldRectificationRequest[];
  profile?: OperatorPersonaProfile;
  primaryMachine: string;
}

/**
 * Aplica la decisión del dueño del taller satélite (aprobar o rechazar) sobre una solicitud
 * de rectificación del Cuaderno IA de forma 100% determinista e inmutable.
 */
export function applyRectificationDecision(
  state: FieldNotebookState,
  requestId: string,
  decision: "approved" | "rejected",
  decidedByName: string
): {
  ok: boolean;
  error?: string;
  alreadyDecided?: boolean;
  nextState: FieldNotebookState;
  updatedRequest?: FieldRectificationRequest;
} {
  const requests = [...(state.rectificationRequests ?? [])];
  const reqIdx = requests.findIndex((r) => r.id === requestId);
  if (reqIdx === -1) {
    return { ok: false, error: "Solicitud de rectificación no encontrada.", nextState: state };
  }

  const req = requests[reqIdx];
  if (req.status !== "pending") {
    return { ok: true, alreadyDecided: true, nextState: state, updatedRequest: req };
  }

  const decidedAt = new Date().toISOString();
  const updatedRequest: FieldRectificationRequest = {
    ...req,
    status: decision,
    decidedAt,
    decidedByName,
  };
  requests[reqIdx] = updatedRequest;

  let operations = [...(state.operations ?? [])];
  if (decision === "approved") {
    if (req.changeType === "delete") {
      operations = operations.filter((o) => o.id !== req.operationId);
    } else if (req.changeType === "update_units" && typeof req.proposedUnits === "number" && req.proposedUnits > 0) {
      operations = operations.map((o) => {
        if (o.id !== req.operationId) return o;
        const nextUnits = Math.round(req.proposedUnits!);
        const nextTotal = o.rateCop !== null ? Math.round(o.rateCop * nextUnits) : 0;
        return { ...o, units: nextUnits, totalCop: nextTotal };
      });
    } else if (req.changeType === "update_rate" && typeof req.proposedRateCop === "number" && req.proposedRateCop > 0) {
      operations = operations.map((o) => {
        if (o.id !== req.operationId) return o;
        const nextRate = Math.round(req.proposedRateCop!);
        return { ...o, rateCop: nextRate, totalCop: Math.round(nextRate * o.units) };
      });
    }
  }

  const actionDesc =
    req.changeType === "delete"
      ? `eliminación de ${req.processName} (${req.previousUnits} uds · $${req.previousTotalCop.toLocaleString("es-CO")} COP)`
      : req.changeType === "update_units"
        ? `cambio de unidades en ${req.processName} (${req.previousUnits} → ${req.proposedUnits} uds)`
        : `cambio de tarifa en ${req.processName} ($${req.previousRateCop ?? 0} → $${req.proposedRateCop ?? 0})`;

  const noticeText =
    decision === "approved"
      ? `✅ Rectificación APROBADA por ${decidedByName}: se aplicó la ${actionDesc} en ${req.lotName}. Tu libro contable ya fue actualizado.`
      : `❌ Rectificación RECHAZADA por ${decidedByName}: no se aplicó la ${actionDesc} en ${req.lotName}. Tu registro original se mantiene sin cambios.`;

  const noticeMsg: FieldChatMessage = {
    id: `msg_rect_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: "assistant",
    text: noticeText,
    timeLabel: decidedAt.slice(11, 16),
    date: req.date,
  };

  return {
    ok: true,
    updatedRequest,
    nextState: {
      ...state,
      operations,
      rectificationRequests: requests,
      messages: [...(state.messages ?? []), noticeMsg],
    },
  };
}

function parseHhMmToMinutes(hhmm: string | undefined, fallbackMin: number): number {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return fallbackMin;
  const [h, m] = hhmm.trim().split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallbackMin;
  return h * 60 + m;
}

/** Valida si un string es un identificador IANA válido (ej. "America/Montevideo", "America/Caracas"). */
export function isValidTimeZone(tz?: string | null): tz is string {
  if (typeof tz !== "string") return false;
  const clean = tz.trim();
  if (!clean) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: clean });
    return true;
  } catch {
    return false;
  }
}

/** Detecta la zona horaria IANA del dispositivo actual sin pedir permisos (fallback seguro a America/Bogota). */
export function resolveDeviceTimeZone(fallback: string = DEFAULT_TIME_ZONE): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(detected)) return detected;
  } catch {
    // fallback
  }
  return isValidTimeZone(fallback) ? fallback : DEFAULT_TIME_ZONE;
}

/** Resuelve la zona efectiva con prioridad: perfil manual > dispositivo > fallback seguro. */
export function resolveEffectiveTimeZone(
  preferred?: string | null,
  deviceTz?: string | null,
  fallback: string = DEFAULT_TIME_ZONE
): string {
  if (isValidTimeZone(preferred)) return preferred.trim();
  if (isValidTimeZone(deviceTz)) return deviceTz.trim();
  return isValidTimeZone(fallback) ? fallback : DEFAULT_TIME_ZONE;
}

/**
 * Convierte un timestamp UTC/ISO a fecha calendario (YYYY-MM-DD) y minutos desde medianoche
 * en cualquier zona horaria IANA (soporta Colombia, Venezuela, Uruguay, México, Chile con DST, etc.).
 */
export function getZonedMinutesOfDay(
  ms: number,
  timeZone: string = DEFAULT_TIME_ZONE
): { dayKey: string; minuteOfDay: number } {
  const safeTz = resolveEffectiveTimeZone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(ms));

    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
    const year = get("year");
    const month = get("month");
    const day = get("day");
    const hour = Number(get("hour")) % 24;
    const minute = Number(get("minute"));
    return {
      dayKey: `${year}-${month}-${day}`,
      minuteOfDay: hour * 60 + minute,
    };
  } catch {
    const colMs = ms - 5 * 60 * 60 * 1000;
    const d = new Date(colMs);
    const dayKey = d.toISOString().slice(0, 10);
    const minuteOfDay = d.getUTCHours() * 60 + d.getUTCMinutes();
    return { dayKey, minuteOfDay };
  }
}

/**
 * Calcula duración exacta y métricas de ritmo (SAM real y uds/hora) en código puro,
 * descontando automáticamente la pausa de almuerzo en la zona horaria real del operario
 * (Colombia, Venezuela, Uruguay, México, Chile, etc.) cuando el trabajo cruza el mediodía.
 */
export function computeOperationTiming(
  startedAt: string | null | undefined,
  completedAt: string,
  units: number,
  schedule?: Pick<OperatorPersonaProfile, "lunchStart" | "lunchEnd"> & { timeZone?: string }
): {
  durationMinutes: number | null;
  minutesPerUnit: number | null;
  unitsPerHour: number | null;
  lunchDeductedMinutes: number;
} {
  if (!startedAt) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null, lunchDeductedMinutes: 0 };
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(completedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null, lunchDeductedMinutes: 0 };
  }
  const rawMinutes = (endMs - startMs) / 60000;
  // Ignorar lapsos irreales > 16h (ej. timer olvidado de un día anterior)
  if (rawMinutes < 0.25 || rawMinutes > 960) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null, lunchDeductedMinutes: 0 };
  }

  // Descuento automático de pausa de almuerzo si inicio y fin caen en el mismo día local del operario
  let lunchDeductedMinutes = 0;
  const lunchStartMin = parseHhMmToMinutes(schedule?.lunchStart, 12 * 60);
  const lunchEndMin = parseHhMmToMinutes(schedule?.lunchEnd, 13 * 60 + 30);
  if (lunchEndMin > lunchStartMin) {
    const tz = resolveEffectiveTimeZone(schedule?.timeZone);
    const sLocal = getZonedMinutesOfDay(startMs, tz);
    const eLocal = getZonedMinutesOfDay(endMs, tz);
    if (sLocal.dayKey === eLocal.dayKey) {
      const overlapStart = Math.max(sLocal.minuteOfDay, lunchStartMin);
      const overlapEnd = Math.min(eLocal.minuteOfDay, lunchEndMin);
      if (overlapEnd > overlapStart) {
        lunchDeductedMinutes = overlapEnd - overlapStart;
      }
    }
  }

  const effectiveMinutes = Math.max(0.25, rawMinutes - lunchDeductedMinutes);
  const durationMinutes = Math.round(effectiveMinutes * 10) / 10;
  const safeUnits = Math.max(1, units);
  const minutesPerUnit = Math.round((durationMinutes / safeUnits) * 100) / 100;
  const unitsPerHour = Math.round((safeUnits / (durationMinutes / 60)) * 10) / 10;
  return { durationMinutes, minutesPerUnit, unitsPerHour, lunchDeductedMinutes };
}

/**
 * Calcula el libro contable EXACTO por fecha y por bulto en TypeScript puro.
 * Se inyecta al prompt de la IA para que JAMÁS invente ni calcule sumas mentalmente (0% alucinación).
 */
export function buildExactFinancialLedger(operations: FieldOperation[]): {
  grandTotalCop: number;
  grandTotalUnits: number;
  byDate: Array<{
    date: string;
    totalCop: number;
    totalUnits: number;
    opCount: number;
    byLot: Array<{
      lotName: string;
      subtotalCop: number;
      subtotalUnits: number;
      ops: Array<{ processName: string; units: number; rateCop: number | null; totalCop: number }>;
    }>;
  }>;
} {
  const dateMap = new Map<string, FieldOperation[]>();
  for (const op of operations) {
    const arr = dateMap.get(op.date) ?? [];
    arr.push(op);
    dateMap.set(op.date, arr);
  }

  const dates = Array.from(dateMap.keys()).sort((a, b) => b.localeCompare(a));
  let grandTotalCop = 0;
  let grandTotalUnits = 0;

  const byDate = dates.map((date) => {
    const ops = dateMap.get(date) ?? [];
    const lotMap = new Map<string, FieldOperation[]>();
    for (const op of ops) {
      const key = op.lotName.trim();
      const arr = lotMap.get(key) ?? [];
      arr.push(op);
      lotMap.set(key, arr);
    }

    let dateTotal = 0;
    let dateUnits = 0;
    const byLot = Array.from(lotMap.entries()).map(([lotName, lotOps]) => {
      const mapped = lotOps.map((o) => {
        const exact = o.rateCop !== null && o.rateCop > 0 ? Math.round(o.rateCop * o.units) : 0;
        return {
          processName: o.processName,
          units: o.units,
          rateCop: o.rateCop,
          totalCop: exact,
        };
      });
      const subtotalCop = mapped.reduce((acc, x) => acc + x.totalCop, 0);
      const subtotalUnits = mapped.reduce((acc, x) => acc + x.units, 0);
      dateTotal += subtotalCop;
      dateUnits += subtotalUnits;
      return { lotName, subtotalCop, subtotalUnits, ops: mapped };
    });

    grandTotalCop += dateTotal;
    grandTotalUnits += dateUnits;
    return { date, totalCop: dateTotal, totalUnits: dateUnits, opCount: ops.length, byLot };
  });

  return { grandTotalCop, grandTotalUnits, byDate };
}

export type ReportPeriodMode = "day" | "week" | "fortnight";

/** Devuelve la clave quincenal YYYY-MM-Q1 (días 1–15) o YYYY-MM-Q2 (días 16–fin de mes). */
export function getFortnightKey(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || "").trim());
  if (!m) return "unknown-Q1";
  const day = Number(m[3]);
  return `${m[1]}-${m[2]}-${day <= 15 ? "Q1" : "Q2"}`;
}

/**
 * Calcula el rango inclusivo [startDate, endDate] (YYYY-MM-DD) para Día, Semana (Lun–Dom)
 * o Quincena (1–15 / 16–fin de mes) a partir de una fecha ancla YYYY-MM-DD.
 */
export function getPeriodDateRange(
  anchorDate: string,
  mode: ReportPeriodMode
): { startDate: string; endDate: string; label: string; periodKey: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((anchorDate || "").trim());
  if (!m) {
    return { startDate: anchorDate, endDate: anchorDate, label: anchorDate, periodKey: anchorDate };
  }
  const year = Number(m[1]);
  const month = Number(m[2]); // 1..12
  const day = Number(m[3]);
  const pad = (n: number) => String(n).padStart(2, "0");

  if (mode === "day") {
    return {
      startDate: anchorDate,
      endDate: anchorDate,
      label: `Día ${anchorDate}`,
      periodKey: anchorDate,
    };
  }

  if (mode === "week") {
    const dt = new Date(Date.UTC(year, month - 1, day));
    const dow = dt.getUTCDay(); // 0=Dom..6=Sáb
    const offsetToMonday = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(Date.UTC(year, month - 1, day + offsetToMonday));
    const sunday = new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + 6));
    const startDate = `${monday.getUTCFullYear()}-${pad(monday.getUTCMonth() + 1)}-${pad(monday.getUTCDate())}`;
    const endDate = `${sunday.getUTCFullYear()}-${pad(sunday.getUTCMonth() + 1)}-${pad(sunday.getUTCDate())}`;
    return {
      startDate,
      endDate,
      label: `Semana (${startDate} al ${endDate})`,
      periodKey: `W_${startDate}`,
    };
  }

  // fortnight (Quincena 1: 1–15 | Quincena 2: 16–fin de mes)
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const isFirstHalf = day <= 15;
  const startDate = `${year}-${pad(month)}-${isFirstHalf ? "01" : "16"}`;
  const endDate = `${year}-${pad(month)}-${pad(isFirstHalf ? 15 : lastDayOfMonth)}`;
  return {
    startDate,
    endDate,
    label: `Quincena ${isFirstHalf ? "1" : "2"} (${startDate} al ${endDate})`,
    periodKey: `${year}-${pad(month)}-${isFirstHalf ? "Q1" : "Q2"}`,
  };
}

/**
 * Resumen contable exacto para Día, Semana o Quincena (0% error aritmético).
 * Compatible con la estructura usada en el modal de Reporte y exportación WhatsApp.
 */
export function computePeriodSummary(
  state: Pick<FieldNotebookState, "lots" | "operations" | "novelties">,
  anchorDate: string,
  mode: ReportPeriodMode
) {
  const range = getPeriodDateRange(anchorDate, mode);
  const periodOps = state.operations.filter(
    (o) => o.date >= range.startDate && o.date <= range.endDate
  );
  const periodNovelties = state.novelties.filter(
    (n) => n.date >= range.startDate && n.date <= range.endDate
  );

  const totalEarnedCop = periodOps.reduce((acc, o) => {
    const exact = o.rateCop !== null && o.rateCop > 0 ? Math.round(o.rateCop * o.units) : 0;
    return acc + exact;
  }, 0);
  const totalProcessUnits = periodOps.reduce((acc, o) => acc + o.units, 0);
  const pendingRateOps = periodOps.filter((o) => o.rateCop === null || o.rateCop <= 0);
  const unconfirmedLots = state.lots.filter(
    (l) => l.status !== "terminado" && (!l.quantityConfirmed || !l.quantity)
  );

  let totalTrackedMinutes = 0;
  let trackedUnits = 0;
  for (const o of periodOps) {
    if (typeof o.durationMinutes === "number" && o.durationMinutes > 0) {
      totalTrackedMinutes += o.durationMinutes;
      trackedUnits += o.units;
    }
  }
  totalTrackedMinutes = Math.round(totalTrackedMinutes * 10) / 10;
  const avgMinutesPerUnit =
    totalTrackedMinutes > 0 && trackedUnits > 0
      ? Math.round((totalTrackedMinutes / trackedUnits) * 100) / 100
      : null;

  const groupedByLot = new Map<
    string,
    { lotId: string; lot?: FieldLot; lotName: string; ops: FieldOperation[]; subtotal: number; subtotalCop: number; units: number }
  >();
  for (const op of periodOps) {
    const key = op.lotName.trim().toLowerCase();
    const matchedLot = state.lots.find(
      (l) => l.id === op.lotId || l.name.trim().toLowerCase() === key
    );
    const prev = groupedByLot.get(key) ?? {
      lotId: op.lotId || matchedLot?.id || key,
      lot: matchedLot,
      lotName: op.lotName,
      ops: [],
      subtotal: 0,
      subtotalCop: 0,
      units: 0,
    };
    const exact = op.rateCop !== null && op.rateCop > 0 ? Math.round(op.rateCop * op.units) : 0;
    prev.ops.push({ ...op, totalCop: exact });
    prev.subtotal += exact;
    prev.subtotalCop += exact;
    prev.units += op.units;
    groupedByLot.set(key, prev);
  }

  const byDateMap = new Map<string, { date: string; totalCop: number; units: number; opCount: number }>();
  for (const op of periodOps) {
    const exact = op.rateCop !== null && op.rateCop > 0 ? Math.round(op.rateCop * op.units) : 0;
    const prev = byDateMap.get(op.date) ?? { date: op.date, totalCop: 0, units: 0, opCount: 0 };
    prev.totalCop += exact;
    prev.units += op.units;
    prev.opCount += 1;
    byDateMap.set(op.date, prev);
  }
  const byDate = Array.from(byDateMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    mode,
    ...range,
    dayOps: periodOps,
    dayNovelties: periodNovelties,
    totalEarnedCop,
    totalProcessUnits,
    daysWorked: byDate.length,
    byDate,
    totalTrackedMinutes,
    avgMinutesPerUnit,
    pendingRateOps,
    unconfirmedLots,
    groupedByLot: Array.from(groupedByLot.values()),
  };
}

/** Valida que una fecha opcional venga en formato YYYY-MM-DD válido. */
export function sanitizeDateStr(candidate: string | undefined, fallback: string): string {
  if (typeof candidate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(candidate.trim())) {
    return candidate.trim();
  }
  return fallback;
}

/** Calcula la fecha de ayer (YYYY-MM-DD) respecto a una fecha YYYY-MM-DD dada. */
export function getPreviousDateStr(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 1));
  return d.toISOString().slice(0, 10);
}

/** Fecha local YYYY-MM-DD en la zona horaria IANA del operario (ej. America/Montevideo, America/Caracas, America/Bogota). */
export function getLocalDateStr(
  d: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE
): string {
  const safeTz = resolveEffectiveTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    const local = new Date(d.getTime() - 5 * 60 * 60 * 1000);
    return local.toISOString().slice(0, 10);
  }
}

/** Hora local HH:mm (24h) en la zona horaria IANA del operario. */
export function getLocalTimeLabel(
  d: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE
): string {
  const safeTz = resolveEffectiveTimeZone(timeZone);
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: safeTz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
    return formatted.startsWith("24:") ? `00:${formatted.slice(3)}` : formatted;
  } catch {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

/** Alias retrocompatible para fecha en zona por defecto Colombia. */
export function getColombiaDateStr(d: Date = new Date()): string {
  return getLocalDateStr(d, DEFAULT_TIME_ZONE);
}

/** Alias retrocompatible para hora en zona por defecto Colombia. */
export function getColombiaTimeLabel(d: Date = new Date()): string {
  return getLocalTimeLabel(d, DEFAULT_TIME_ZONE);
}

const SPANISH_WEEKDAYS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

const SPANISH_MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/**
 * Formatea una fecha calendario "YYYY-MM-DD" con día de la semana exacto en español
 * (ej. "2026-12-05" -> "sábado, 5 de diciembre de 2026") sin depender de cálculo mental de IA
 * ni de diferencias de zona horaria o paquetes ICU.
 */
export function formatFullDateEs(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return dateStr;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return dateStr;
  const utcNoon = new Date(Date.UTC(year, monthIdx, day, 12, 0, 0));
  const weekday = SPANISH_WEEKDAYS[utcNoon.getUTCDay()];
  const monthName = SPANISH_MONTHS[monthIdx];
  return `${weekday}, ${day} de ${monthName} de ${year}`;
}

/** Alias retrocompatible de formatFullDateEs. */
export const formatColombiaFullDate = formatFullDateEs;

export function computeDaySummary(
  state: Pick<FieldNotebookState, "lots" | "operations" | "novelties">,
  targetDate: string
) {
  const dayOps = state.operations.filter((o) => o.date === targetDate);
  const dayNovelties = state.novelties.filter((n) => n.date === targetDate);
  const totalEarnedCop = dayOps.reduce(
    (acc, op) => acc + Math.round((op.rateCop ?? 0) * op.units),
    0
  );
  const totalProcessUnits = dayOps.reduce((acc, op) => acc + op.units, 0);
  const pendingRateOps = dayOps.filter((op) => op.rateCop === null || op.rateCop <= 0);
  const unconfirmedLots = state.lots.filter(
    (l) => l.status !== "terminado" && (!l.quantityConfirmed || l.quantity === null)
  );
  const activeLots = state.lots.filter((l) => l.status !== "terminado");

  // Agrupar operaciones del día por bulto para el reporte limpio
  const byLotMap = new Map<
    string,
    {
      lotId: string;
      lotName: string;
      lot?: FieldLot;
      ops: FieldOperation[];
      subtotalCop: number;
      hasPendingRate: boolean;
    }
  >();

  for (const op of dayOps) {
    const key = op.lotId || op.lotName.toLowerCase();
    const existing = byLotMap.get(key) ?? {
      lotId: op.lotId,
      lotName: op.lotName,
      lot: state.lots.find((l) => l.id === op.lotId || l.name.toLowerCase() === op.lotName.toLowerCase()),
      ops: [],
      subtotalCop: 0,
      hasPendingRate: false,
    };
    existing.ops.push(op);
    existing.subtotalCop += Math.round((op.rateCop ?? 0) * op.units);
    if (op.rateCop === null || op.rateCop <= 0) existing.hasPendingRate = true;
    byLotMap.set(key, existing);
  }

  const totalTrackedMinutes = Math.round(
    dayOps.reduce((acc, op) => acc + (op.durationMinutes ?? 0), 0) * 10
  ) / 10;
  const timedUnits = dayOps.reduce(
    (acc, op) => acc + (op.durationMinutes ? op.units : 0),
    0
  );
  const avgMinutesPerUnit =
    totalTrackedMinutes > 0 && timedUnits > 0
      ? Math.round((totalTrackedMinutes / timedUnits) * 100) / 100
      : null;

  const availableDates = Array.from(
    new Set([targetDate, ...state.operations.map((o) => o.date), ...state.novelties.map((n) => n.date)])
  ).sort((a, b) => b.localeCompare(a));

  return {
    dayOps,
    dayNovelties,
    totalEarnedCop,
    totalProcessUnits,
    totalTrackedMinutes,
    avgMinutesPerUnit,
    availableDates,
    pendingRateOps,
    unconfirmedLots,
    activeLots,
    groupedByLot: Array.from(byLotMap.values()),
  };
}
