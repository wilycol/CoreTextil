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

export interface FieldOperation {
  id: string;
  lotId: string;
  lotName: string;
  processName: string;        // ej. "Cerrar tiros y entrepierna"
  machine: string;            // ej. "Fileteadora" | "Plana" | "Collarín"
  units: number;              // unidades procesadas
  rateCop: number | null;     // null = tarifa pendiente por confirmar
  totalCop: number;           // calculado siempre en código: Math.round((rateCop ?? 0) * units)
  date: string;               // YYYY-MM-DD (America/Bogota)
  timeLabel: string;          // HH:mm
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
      type: "LOG_OPERATION";
      lotId?: string;
      lotName: string;
      processName: string;
      machine?: string;
      units: number;
      rateCop?: number | null;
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
    };

export interface FieldNotebookState {
  lots: FieldLot[];
  operations: FieldOperation[];
  novelties: FieldNovelty[];
  messages: FieldChatMessage[];
  primaryMachine: string;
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

  return {
    dayOps,
    dayNovelties,
    totalEarnedCop,
    totalProcessUnits,
    pendingRateOps,
    unconfirmedLots,
    activeLots,
    groupedByLot: Array.from(byLotMap.values()),
  };
}
