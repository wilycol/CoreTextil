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

export interface OperatorPersonaProfile {
  operatorName: string;   // ej. "Wily"
  assistantName: string;  // ej. "Beatriz"
  morningStart: string;   // "07:30"
  lunchStart: string;     // "12:00"
  lunchEnd: string;       // "13:30"
  afternoonEnd: string;   // "18:00"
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

export interface AppliedActionSummary {
  type:
    | "OPEN_LOT"
    | "UPDATE_LOT"
    | "START_OPERATION"
    | "LOG_OPERATION"
    | "UPDATE_OPERATION_RATE"
    | "UPDATE_OPERATION_UNITS"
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
    }
  | {
      type: "UPDATE_OPERATION_UNITS";
      operationId?: string;
      lotName?: string;
      processName?: string;
      units: number;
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
    };

export interface FieldNotebookState {
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  messages: FieldChatMessage[];
  activeTimers?: ActiveOperationTimer[];
  customRecipes?: CustomModelRecipe[];
  profile?: OperatorPersonaProfile;
  primaryMachine: string;
}

function parseHhMmToMinutes(hhmm: string | undefined, fallbackMin: number): number {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return fallbackMin;
  const [h, m] = hhmm.trim().split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallbackMin;
  return h * 60 + m;
}

/** Convierte un timestamp UTC/ISO a minutos desde medianoche hora Colombia (UTC-5 fijo, sin DST). */
function getColombiaMinutesOfDay(ms: number): { dayIndex: number; minuteOfDay: number } {
  const colMs = ms - 5 * 60 * 60 * 1000;
  const totalMin = Math.floor(colMs / 60000);
  const dayIndex = Math.floor(totalMin / 1440);
  const minuteOfDay = ((totalMin % 1440) + 1440) % 1440;
  return { dayIndex, minuteOfDay };
}

/**
 * Calcula duración exacta y métricas de ritmo (SAM real y uds/hora) en código puro,
 * descontando automáticamente la pausa de almuerzo (ej. 12:00–13:30 hora Colombia)
 * cuando el trabajo cruza el mediodía.
 */
export function computeOperationTiming(
  startedAt: string | null | undefined,
  completedAt: string,
  units: number,
  schedule?: Pick<OperatorPersonaProfile, "lunchStart" | "lunchEnd">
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

  // Descuento automático de pausa de almuerzo si inicio y fin caen en el mismo día Colombia
  let lunchDeductedMinutes = 0;
  const lunchStartMin = parseHhMmToMinutes(schedule?.lunchStart, 12 * 60);
  const lunchEndMin = parseHhMmToMinutes(schedule?.lunchEnd, 13 * 60 + 30);
  if (lunchEndMin > lunchStartMin) {
    const sCol = getColombiaMinutesOfDay(startMs);
    const eCol = getColombiaMinutesOfDay(endMs);
    if (sCol.dayIndex === eCol.dayIndex) {
      const overlapStart = Math.max(sCol.minuteOfDay, lunchStartMin);
      const overlapEnd = Math.min(eCol.minuteOfDay, lunchEndMin);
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
  byDate: Array<{
    date: string;
    totalCop: number;
    opCount: number;
    byLot: Array<{
      lotName: string;
      subtotalCop: number;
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
      dateTotal += subtotalCop;
      return { lotName, subtotalCop, ops: mapped };
    });

    grandTotalCop += dateTotal;
    return { date, totalCop: dateTotal, opCount: ops.length, byLot };
  });

  return { grandTotalCop, byDate };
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

/** Fecha local YYYY-MM-DD en zona horaria Colombia (evita el bug de las 7 PM UTC). */
export function getColombiaDateStr(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    const local = new Date(d.getTime() - 5 * 60 * 60 * 1000);
    return local.toISOString().slice(0, 10);
  }
}

export function getColombiaTimeLabel(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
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
export function formatColombiaFullDate(dateStr: string): string {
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
