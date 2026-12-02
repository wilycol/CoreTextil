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

export interface AppliedActionSummary {
  type:
    | "OPEN_LOT"
    | "UPDATE_LOT"
    | "START_OPERATION"
    | "LOG_OPERATION"
    | "UPDATE_OPERATION_RATE"
    | "UPDATE_OPERATION_UNITS"
    | "LOG_NOVELTY";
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
    };

export interface FieldNotebookState {
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  messages: FieldChatMessage[];
  activeTimers?: ActiveOperationTimer[];
  primaryMachine: string;
}

/** Calcula duración exacta y métricas de ritmo (SAM real y uds/hora) en código puro. */
export function computeOperationTiming(
  startedAt: string | null | undefined,
  completedAt: string,
  units: number
): {
  durationMinutes: number | null;
  minutesPerUnit: number | null;
  unitsPerHour: number | null;
} {
  if (!startedAt) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null };
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(completedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null };
  }
  const rawMinutes = (endMs - startMs) / 60000;
  // Ignorar lapsos irreales > 16h (ej. timer olvidado de un día anterior)
  if (rawMinutes < 0.25 || rawMinutes > 960) {
    return { durationMinutes: null, minutesPerUnit: null, unitsPerHour: null };
  }
  const durationMinutes = Math.round(rawMinutes * 10) / 10;
  const safeUnits = Math.max(1, units);
  const minutesPerUnit = Math.round((durationMinutes / safeUnits) * 100) / 100;
  const unitsPerHour = Math.round((safeUnits / (durationMinutes / 60)) * 10) / 10;
  return { durationMinutes, minutesPerUnit, unitsPerHour };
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
