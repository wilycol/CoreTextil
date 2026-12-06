import type { UserRole } from "./db.types";
import {
  DEFAULT_TIME_ZONE,
  formatFullDateEs,
  getLocalDateStr,
  getLocalTimeLabel,
  resolveEffectiveTimeZone,
} from "./fieldChatTypes";

export type ProductionChatAudience = "brand" | "satellite" | "factory" | "superadmin";

export interface ProductionChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
}

export interface RawOrderRecord {
  id: string;
  order_number: string;
  garment_id: string;
  garment_name: string;
  reference_code: string;
  satellite_user_id: string | null;
  satellite_name: string | null;
  unit_price_agreed: number;
  total_units: number;
  status: string;
  assignment_status: string;
  created_at: string;
}

export interface RawBundleRecord {
  id: string;
  order_id: string;
  bundle_code: string;
  size: string;
  color: string;
  units_count: number;
}

export interface RawOperationRecord {
  id: string;
  garment_id: string;
  step_order: number;
  operation_name: string;
  machine_type: string;
  base_rate_cop: number;
  sam_minutes: number | null;
}

export interface RawProductionLogRecord {
  id: string;
  order_id: string;
  bundle_id: string;
  operation_id: string;
  operator_id: string;
  units_completed: number;
  earned_amount: number;
  logged_at: string;
}

export interface RawTicketRecord {
  id: string;
  order_id: string;
  bundle_id: string | null;
  quantity_needed: number;
  reason: string;
  status: string;
  created_at: string;
}

export interface RawOperatorProfile {
  id: string;
  full_name: string;
  email?: string | null;
}

export interface RawLiquidationRecord {
  id: string;
  order_id: string;
  satellite_name: string | null;
  units_delivered: number;
  unit_price_cop: number;
  total_cop: number;
  created_at: string;
}

export interface RawPayrollRunRecord {
  id: string;
  period_start: string;
  period_end: string;
  total_cop: number;
  total_units: number;
  operator_count: number;
  created_at: string;
}

export interface RawWorkshopCostProfile {
  commercial_name: string | null;
  max_operators: number;
  available_machines: string[];
  rent_monthly: number;
  energy_monthly: number;
  consumables_monthly: number;
  maintenance_monthly: number;
  estimated_monthly_units: number;
}

export interface OperationProgressSummary {
  operationId: string;
  stepOrder: number;
  operationName: string;
  machineType: string;
  expectedUnits: number;
  completedUnits: number;
  remainingUnits: number;
  progressPct: number;
}

export interface OrderSnapshot {
  id: string;
  orderNumber: string;
  garmentName: string;
  referenceCode: string;
  status: string;
  assignmentStatus: string;
  satelliteName: string;
  totalUnits: number;
  unitPriceAgreed: number;
  estimatedOrderValueCop: number;
  bundleCount: number;
  bundlesSummary: string;
  expectedOpUnits: number;
  completedOpUnits: number;
  progressPct: number;
  bottleneckOperation: string | null;
  bottleneckRemainingUnits: number;
  openTicketsCount: number;
  liquidatedUnits: number;
  liquidatedCop: number;
  operations: OperationProgressSummary[];
  createdDate: string;
}

export interface OperatorSnapshot {
  operatorId: string;
  operatorName: string;
  unitsToday: number;
  earnedTodayCop: number;
  unitsTotal: number;
  earnedTotalCop: number;
  ordersWorked: string[];
  operationsWorked: string[];
  lastActivityAt: string | null;
}

export interface OpenTicketSnapshot {
  id: string;
  orderNumber: string;
  garmentName: string;
  bundleCode: string | null;
  quantityNeeded: number;
  reason: string;
  status: string;
  createdDate: string;
}

export interface ProductionSnapshot {
  audience: ProductionChatAudience;
  organizationName: string;
  userName: string;
  timeZone: string;
  todayDate: string;
  todayFullLabel: string;
  currentTimeLabel: string;
  summary: {
    totalOrders: number;
    activeOrders: number;
    completedOrders: number;
    totalUnitsInActiveOrders: number;
    avgActiveProgressPct: number;
    openTicketsCount: number;
    totalLiquidatedCop: number;
    totalPendingOrderValueCop: number;
    totalOperators: number;
    operatorUnitsToday: number;
    operatorEarnedTodayCop: number;
    operatorUnitsTotal: number;
    operatorEarnedTotalCop: number;
  };
  orders: OrderSnapshot[];
  operators: OperatorSnapshot[];
  openTickets: OpenTicketSnapshot[];
  linkedWorkshops: string[];
  workshopProfile: {
    commercialName: string;
    maxOperators: number;
    availableMachines: string[];
    monthlyFixedCostsCop: number;
    estimatedMonthlyUnits: number;
  } | null;
  recentPayrollRuns: RawPayrollRunRecord[];
}

export function resolveProductionAudience(role: UserRole | string): ProductionChatAudience | null {
  switch (role) {
    case "brand_admin":
    case "designer":
    case "cutter":
      return "brand";
    case "satellite_owner":
      return "satellite";
    case "factory_admin":
      return "factory";
    case "superadmin":
      return "superadmin";
    default:
      return null;
  }
}

export function getSuggestedPrompts(audience: ProductionChatAudience): string[] {
  if (audience === "brand") {
    return [
      "¿Cómo van mis cortes activos y qué porcentaje lleva cada uno?",
      "¿Cuál es el cuello de botella actual en mis órdenes de producción?",
      "¿Tengo tickets de piezas faltantes o tela dañada pendientes?",
      "Dame el resumen financiero de órdenes liquidadas y saldo pendiente",
    ];
  }
  if (audience === "satellite") {
    return [
      "¿Cuánto lleva producido y ganado cada operario hoy?",
      "¿Cómo van los cortes y atados activos en mi taller satélite?",
      "¿Qué operación es el cuello de botella en mi línea de costura?",
      "¿Cuánto llevo acumulado de nómina y qué tickets están abiertos?",
    ];
  }
  return [
    "Resumen ejecutivo: avance de cortes activos y producción de operarios hoy",
    "¿Dónde están los cuellos de botella en planta y atados atrasados?",
    "¿Cuánto lleva producido y ganado cada operario hoy y acumulado?",
    "¿Qué tickets de reposición y liquidaciones están pendientes?",
  ];
}

const ORDER_STATUS_ES: Record<string, string> = {
  draft: "Borrador",
  cutting: "En corte",
  dispatched: "Despachada al taller",
  in_progress: "En ensamble / producción",
  completed: "Completada",
};

const ASSIGNMENT_STATUS_ES: Record<string, string> = {
  proposed: "Propuesta pendiente de aceptar",
  accepted: "Aceptada",
  rejected: "Rechazada",
  negotiating: "En negociación",
};

const TICKET_REASON_ES: Record<string, string> = {
  missing_piece: "Pieza faltante",
  damaged_fabric: "Tela dañada",
  shortage_supplies: "Faltante de insumos",
};

const TICKET_STATUS_ES: Record<string, string> = {
  pending_satellite: "Pendiente validación del taller",
  approved_satellite: "Aprobado por taller (pendiente marca)",
  in_cutting_room: "En mesa de corte",
  dispatched: "Reposición despachada",
  resolved: "Resuelto",
  cancelled: "Cancelado",
};

export function computeProductionSnapshot(input: {
  audience: ProductionChatAudience;
  organizationName: string;
  userName: string;
  timeZone?: string | null;
  now?: Date;
  orders: RawOrderRecord[];
  bundles: RawBundleRecord[];
  operations: RawOperationRecord[];
  logs: RawProductionLogRecord[];
  tickets: RawTicketRecord[];
  operators: RawOperatorProfile[];
  liquidations: RawLiquidationRecord[];
  payrollRuns?: RawPayrollRunRecord[];
  linkedWorkshops?: string[];
  workshopCostProfile?: RawWorkshopCostProfile | null;
}): ProductionSnapshot {
  const timeZone = resolveEffectiveTimeZone(input.timeZone || DEFAULT_TIME_ZONE);
  const now = input.now ?? new Date();
  const todayDate = getLocalDateStr(now, timeZone);
  const todayFullLabel = formatFullDateEs(todayDate);
  const currentTimeLabel = getLocalTimeLabel(now, timeZone);

  const includeOperatorPayroll = input.audience !== "brand";

  const bundlesByOrder = new Map<string, RawBundleRecord[]>();
  const bundleCodeById = new Map<string, string>();
  for (const b of input.bundles) {
    bundleCodeById.set(b.id, b.bundle_code);
    const list = bundlesByOrder.get(b.order_id) ?? [];
    list.push(b);
    bundlesByOrder.set(b.order_id, list);
  }

  const opsByGarment = new Map<string, RawOperationRecord[]>();
  const opNameById = new Map<string, string>();
  for (const op of input.operations) {
    opNameById.set(op.id, op.operation_name);
    const list = opsByGarment.get(op.garment_id) ?? [];
    list.push(op);
    opsByGarment.set(op.garment_id, list);
  }
  for (const list of opsByGarment.values()) {
    list.sort((a, b) => a.step_order - b.step_order);
  }

  const logsByOrder = new Map<string, RawProductionLogRecord[]>();
  for (const l of input.logs) {
    const list = logsByOrder.get(l.order_id) ?? [];
    list.push(l);
    logsByOrder.set(l.order_id, list);
  }

  const liqsByOrder = new Map<string, RawLiquidationRecord[]>();
  for (const lq of input.liquidations) {
    const list = liqsByOrder.get(lq.order_id) ?? [];
    list.push(lq);
    liqsByOrder.set(lq.order_id, list);
  }

  const openTicketsByOrder = new Map<string, RawTicketRecord[]>();
  const orderById = new Map<string, RawOrderRecord>();
  for (const o of input.orders) orderById.set(o.id, o);

  const openTickets: OpenTicketSnapshot[] = [];
  for (const t of input.tickets) {
    if (t.status === "resolved" || t.status === "cancelled") continue;
    const list = openTicketsByOrder.get(t.order_id) ?? [];
    list.push(t);
    openTicketsByOrder.set(t.order_id, list);

    const ord = orderById.get(t.order_id);
    openTickets.push({
      id: t.id,
      orderNumber: ord?.order_number ?? t.order_id.slice(0, 8),
      garmentName: ord?.garment_name ?? "Prenda",
      bundleCode: t.bundle_id ? bundleCodeById.get(t.bundle_id) ?? null : null,
      quantityNeeded: Number(t.quantity_needed) || 0,
      reason: TICKET_REASON_ES[t.reason] ?? t.reason,
      status: TICKET_STATUS_ES[t.status] ?? t.status,
      createdDate: t.created_at ? getLocalDateStr(new Date(t.created_at), timeZone) : todayDate,
    });
  }

  const orderSnapshots: OrderSnapshot[] = input.orders.map((ord) => {
    const ordBundles = bundlesByOrder.get(ord.id) ?? [];
    const garmentOps = opsByGarment.get(ord.garment_id) ?? [];
    const ordLogs = logsByOrder.get(ord.id) ?? [];
    const ordLiqs = liqsByOrder.get(ord.id) ?? [];
    const ordOpenTickets = openTicketsByOrder.get(ord.id) ?? [];

    const totalUnits = Number(ord.total_units) || ordBundles.reduce((s, b) => s + (Number(b.units_count) || 0), 0);

    // Completed units grouped by operation_id (capped at totalUnits per operation for % safety)
    const completedByOp = new Map<string, number>();
    for (const lg of ordLogs) {
      completedByOp.set(
        lg.operation_id,
        (completedByOp.get(lg.operation_id) ?? 0) + (Number(lg.units_completed) || 0)
      );
    }

    const opSummaries: OperationProgressSummary[] = garmentOps.map((op) => {
      const done = completedByOp.get(op.id) ?? 0;
      const cappedDone = totalUnits > 0 ? Math.min(done, totalUnits) : done;
      const remaining = Math.max(0, totalUnits - cappedDone);
      const pct = totalUnits > 0 ? Math.round((cappedDone / totalUnits) * 100) : 0;
      return {
        operationId: op.id,
        stepOrder: op.step_order,
        operationName: op.operation_name,
        machineType: op.machine_type,
        expectedUnits: totalUnits,
        completedUnits: done,
        remainingUnits: remaining,
        progressPct: pct,
      };
    });

    const expectedOpUnits = totalUnits * garmentOps.length;
    const completedOpUnits = opSummaries.reduce(
      (s, op) => s + Math.min(op.completedUnits, op.expectedUnits),
      0
    );
    const progressPct =
      ord.status === "completed"
        ? 100
        : expectedOpUnits > 0
          ? Math.round((completedOpUnits / expectedOpUnits) * 100)
          : 0;

    // Bottleneck = operation with lowest completedUnits (if any incomplete)
    let bottleneckOperation: string | null = null;
    let bottleneckRemainingUnits = 0;
    const incompleteOps = opSummaries.filter((o) => o.remainingUnits > 0);
    if (incompleteOps.length > 0) {
      const worst = [...incompleteOps].sort((a, b) => {
        if (a.completedUnits !== b.completedUnits) return a.completedUnits - b.completedUnits;
        return a.stepOrder - b.stepOrder;
      })[0];
      bottleneckOperation = `${worst.operationName} (${worst.machineType})`;
      bottleneckRemainingUnits = worst.remainingUnits;
    }

    const liquidatedUnits = ordLiqs.reduce((s, lq) => s + (Number(lq.units_delivered) || 0), 0);
    const liquidatedCop = ordLiqs.reduce((s, lq) => s + Math.round(Number(lq.total_cop) || 0), 0);
    const unitPriceAgreed = Math.round(Number(ord.unit_price_agreed) || 0);
    const estimatedOrderValueCop = unitPriceAgreed * totalUnits;

    const sizeBuckets = new Map<string, number>();
    for (const b of ordBundles) {
      const label = b.color ? `${b.size} (${b.color})` : b.size;
      sizeBuckets.set(label, (sizeBuckets.get(label) ?? 0) + (Number(b.units_count) || 0));
    }
    const bundlesSummary =
      ordBundles.length > 0
        ? Array.from(sizeBuckets.entries())
            .slice(0, 8)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ")
        : "Sin atados generados";

    return {
      id: ord.id,
      orderNumber: ord.order_number,
      garmentName: ord.garment_name,
      referenceCode: ord.reference_code,
      status: ORDER_STATUS_ES[ord.status] ?? ord.status,
      assignmentStatus: ASSIGNMENT_STATUS_ES[ord.assignment_status] ?? ord.assignment_status,
      satelliteName: ord.satellite_name || "Sin asignar",
      totalUnits,
      unitPriceAgreed,
      estimatedOrderValueCop,
      bundleCount: ordBundles.length,
      bundlesSummary,
      expectedOpUnits,
      completedOpUnits,
      progressPct,
      bottleneckOperation,
      bottleneckRemainingUnits,
      openTicketsCount: ordOpenTickets.length,
      liquidatedUnits,
      liquidatedCop,
      operations: opSummaries,
      createdDate: ord.created_at ? getLocalDateStr(new Date(ord.created_at), timeZone) : todayDate,
    };
  });

  // Per-operator breakdown (strictly excluded for pure external "brand" role)
  const operatorSnapshots: OperatorSnapshot[] = [];
  if (includeOperatorPayroll) {
    const opMap = new Map<
      string,
      {
        name: string;
        unitsToday: number;
        earnedTodayCop: number;
        unitsTotal: number;
        earnedTotalCop: number;
        ordersSet: Set<string>;
        opsSet: Set<string>;
        lastActivityAt: string | null;
      }
    >();

    for (const opUser of input.operators) {
      opMap.set(opUser.id, {
        name: opUser.full_name || "Operario",
        unitsToday: 0,
        earnedTodayCop: 0,
        unitsTotal: 0,
        earnedTotalCop: 0,
        ordersSet: new Set(),
        opsSet: new Set(),
        lastActivityAt: null,
      });
    }

    for (const lg of input.logs) {
      const existing = opMap.get(lg.operator_id) ?? {
        name: `Operario ${lg.operator_id.slice(0, 6)}`,
        unitsToday: 0,
        earnedTodayCop: 0,
        unitsTotal: 0,
        earnedTotalCop: 0,
        ordersSet: new Set<string>(),
        opsSet: new Set<string>(),
        lastActivityAt: null as string | null,
      };
      const units = Number(lg.units_completed) || 0;
      const earned = Math.round(Number(lg.earned_amount) || 0);
      const logDate = lg.logged_at
        ? /^\d{4}-\d{2}-\d{2}$/.test(lg.logged_at.trim())
          ? lg.logged_at.trim()
          : getLocalDateStr(new Date(lg.logged_at), timeZone)
        : "";

      existing.unitsTotal += units;
      existing.earnedTotalCop += earned;
      if (logDate === todayDate) {
        existing.unitsToday += units;
        existing.earnedTodayCop += earned;
      }
      const ord = orderById.get(lg.order_id);
      if (ord) existing.ordersSet.add(`${ord.order_number} (${ord.garment_name})`);
      const opName = opNameById.get(lg.operation_id);
      if (opName) existing.opsSet.add(opName);

      if (lg.logged_at && (!existing.lastActivityAt || lg.logged_at > existing.lastActivityAt)) {
        existing.lastActivityAt = lg.logged_at;
      }
      opMap.set(lg.operator_id, existing);
    }

    for (const [operatorId, rec] of opMap.entries()) {
      operatorSnapshots.push({
        operatorId,
        operatorName: rec.name,
        unitsToday: rec.unitsToday,
        earnedTodayCop: rec.earnedTodayCop,
        unitsTotal: rec.unitsTotal,
        earnedTotalCop: rec.earnedTotalCop,
        ordersWorked: Array.from(rec.ordersSet).slice(0, 5),
        operationsWorked: Array.from(rec.opsSet).slice(0, 6),
        lastActivityAt: rec.lastActivityAt,
      });
    }

    operatorSnapshots.sort((a, b) => {
      if (b.unitsToday !== a.unitsToday) return b.unitsToday - a.unitsToday;
      return b.unitsTotal - a.unitsTotal;
    });
  }

  const activeOrderSnapshots = orderSnapshots.filter((o) => o.status !== "Completada");
  const completedOrders = orderSnapshots.length - activeOrderSnapshots.length;
  const totalUnitsInActiveOrders = activeOrderSnapshots.reduce((s, o) => s + o.totalUnits, 0);
  const avgActiveProgressPct =
    activeOrderSnapshots.length > 0
      ? Math.round(
          activeOrderSnapshots.reduce((s, o) => s + o.progressPct, 0) / activeOrderSnapshots.length
        )
      : 0;

  const totalLiquidatedCop = orderSnapshots.reduce((s, o) => s + o.liquidatedCop, 0);
  const totalPendingOrderValueCop = orderSnapshots.reduce(
    (s, o) => s + Math.max(0, o.estimatedOrderValueCop - o.liquidatedCop),
    0
  );

  const operatorUnitsToday = operatorSnapshots.reduce((s, o) => s + o.unitsToday, 0);
  const operatorEarnedTodayCop = operatorSnapshots.reduce((s, o) => s + o.earnedTodayCop, 0);
  const operatorUnitsTotal = operatorSnapshots.reduce((s, o) => s + o.unitsTotal, 0);
  const operatorEarnedTotalCop = operatorSnapshots.reduce((s, o) => s + o.earnedTotalCop, 0);

  const cp = input.workshopCostProfile;
  const workshopProfile = cp
    ? {
        commercialName: cp.commercial_name || input.organizationName,
        maxOperators: Number(cp.max_operators) || 0,
        availableMachines: Array.isArray(cp.available_machines) ? cp.available_machines : [],
        monthlyFixedCostsCop:
          Math.round(Number(cp.rent_monthly) || 0) +
          Math.round(Number(cp.energy_monthly) || 0) +
          Math.round(Number(cp.consumables_monthly) || 0) +
          Math.round(Number(cp.maintenance_monthly) || 0),
        estimatedMonthlyUnits: Number(cp.estimated_monthly_units) || 0,
      }
    : null;

  return {
    audience: input.audience,
    organizationName: input.organizationName,
    userName: input.userName,
    timeZone,
    todayDate,
    todayFullLabel,
    currentTimeLabel,
    summary: {
      totalOrders: orderSnapshots.length,
      activeOrders: activeOrderSnapshots.length,
      completedOrders,
      totalUnitsInActiveOrders,
      avgActiveProgressPct,
      openTicketsCount: openTickets.length,
      totalLiquidatedCop,
      totalPendingOrderValueCop,
      totalOperators: operatorSnapshots.length,
      operatorUnitsToday,
      operatorEarnedTodayCop,
      operatorUnitsTotal,
      operatorEarnedTotalCop,
    },
    orders: orderSnapshots,
    operators: operatorSnapshots,
    openTickets,
    linkedWorkshops: input.linkedWorkshops ?? [],
    workshopProfile,
    recentPayrollRuns: (input.payrollRuns ?? []).slice(0, 5),
  };
}

export function formatProductionSnapshotForPrompt(snapshot: ProductionSnapshot): string {
  const s = snapshot.summary;
  const lines: string[] = [
    `=== REPORTE EXACTO EN VIVO CALCULADO POR CÓDIGO (CERO INVENCIÓN) ===`,
    `Rol activo: ${snapshot.audience} | Usuario: ${snapshot.userName} | Organización: ${snapshot.organizationName}`,
    `Fecha y hora local exacta (${snapshot.timeZone}): ${snapshot.todayFullLabel} (${snapshot.todayDate}), ${snapshot.currentTimeLabel}`,
    `KPIs generales: ${s.totalOrders} órdenes totales (${s.activeOrders} activas, ${s.completedOrders} completadas) | ${s.totalUnitsInActiveOrders} prendas en producción activa | Avance promedio activo: ${s.avgActiveProgressPct}% | Tickets abiertos: ${s.openTicketsCount}`,
    `Finanzas de órdenes: Liquidado acumulado = $${s.totalLiquidatedCop.toLocaleString("es-CO")} COP | Saldo estimado pendiente por liquidar = $${s.totalPendingOrderValueCop.toLocaleString("es-CO")} COP`,
  ];

  if (snapshot.linkedWorkshops.length > 0) {
    lines.push(`Red vinculada: ${snapshot.linkedWorkshops.join(", ")}`);
  }

  if (snapshot.workshopProfile) {
    const wp = snapshot.workshopProfile;
    lines.push(
      `Perfil del taller (${wp.commercialName}): capacidad máx ${wp.maxOperators} operarios | máquinas: ${wp.availableMachines.join(", ") || "sin configurar"} | costos fijos mensuales: $${wp.monthlyFixedCostsCop.toLocaleString("es-CO")} COP | meta mensual: ${wp.estimatedMonthlyUnits} uds`
    );
  }

  lines.push(`\n--- ÓRDENES DE PRODUCCIÓN / CORTES (${snapshot.orders.length}) ---`);
  if (snapshot.orders.length === 0) {
    lines.push("No hay órdenes de producción registradas todavía.");
  } else {
    for (const o of snapshot.orders.slice(0, 20)) {
      lines.push(
        `• Orden ${o.orderNumber} — ${o.garmentName} (Ref: ${o.referenceCode}) | Estado: ${o.status} (${o.assignmentStatus}) | Taller: ${o.satelliteName} | Total: ${o.totalUnits} uds en ${o.bundleCount} atados (${o.bundlesSummary}) | Avance exacto: ${o.progressPct}% (${o.completedOpUnits}/${o.expectedOpUnits} ops-ud) | Valor acordado: $${o.unitPriceAgreed.toLocaleString("es-CO")}/ud (Total $${o.estimatedOrderValueCop.toLocaleString("es-CO")} COP, Liquidado $${o.liquidatedCop.toLocaleString("es-CO")} COP) | Tickets abiertos: ${o.openTicketsCount}${
          o.bottleneckOperation
            ? ` | Cuello de botella: ${o.bottleneckOperation} (faltan ${o.bottleneckRemainingUnits} uds)`
            : ""
        }`
      );
      if (o.operations.length > 0) {
        const opDetail = o.operations
          .map(
            (op) =>
              `#${op.stepOrder} ${op.operationName} [${op.machineType}]: ${op.completedUnits}/${op.expectedUnits} (${op.progressPct}%)`
          )
          .join(" | ");
        lines.push(`    Operaciones: ${opDetail}`);
      }
    }
  }

  if (snapshot.audience !== "brand") {
    lines.push(
      `\n--- PRODUCCIÓN POR OPERARIO (${snapshot.operators.length} operarios | Hoy: ${s.operatorUnitsToday} ops-ud = $${s.operatorEarnedTodayCop.toLocaleString("es-CO")} COP | Acumulado: ${s.operatorUnitsTotal} ops-ud = $${s.operatorEarnedTotalCop.toLocaleString("es-CO")} COP) ---`
    );
    if (snapshot.operators.length === 0) {
      lines.push("No hay operarios vinculados ni marcaciones registradas todavía.");
    } else {
      for (const op of snapshot.operators.slice(0, 30)) {
        lines.push(
          `• ${op.operatorName}: Hoy = ${op.unitsToday} uds ($${op.earnedTodayCop.toLocaleString("es-CO")} COP) | Acumulado = ${op.unitsTotal} uds ($${op.earnedTotalCop.toLocaleString("es-CO")} COP) | Cortes: ${op.ordersWorked.join(", ") || "ninguno aún"} | Operaciones: ${op.operationsWorked.join(", ") || "ninguna"}`
        );
      }
    }
  }

  if (snapshot.openTickets.length > 0) {
    lines.push(`\n--- TICKETS DE REPOSICIÓN ABIERTOS (${snapshot.openTickets.length}) ---`);
    for (const t of snapshot.openTickets.slice(0, 15)) {
      lines.push(
        `• Orden ${t.orderNumber} (${t.garmentName})${t.bundleCode ? ` Atado ${t.bundleCode}` : ""}: ${t.quantityNeeded} uds — ${t.reason} | Estado: ${t.status} (${t.createdDate})`
      );
    }
  }

  if (snapshot.recentPayrollRuns.length > 0) {
    lines.push(`\n--- LIQUIDACIONES DE NÓMINA RECIENTES ---`);
    for (const pr of snapshot.recentPayrollRuns) {
      lines.push(
        `• Periodo ${pr.period_start} a ${pr.period_end}: $${Math.round(Number(pr.total_cop) || 0).toLocaleString("es-CO")} COP (${pr.total_units} uds, ${pr.operator_count} operarios)`
      );
    }
  }

  return lines.join("\n");
}

export function buildDeterministicFallbackReply(snapshot: ProductionSnapshot): string {
  const s = snapshot.summary;
  const parts: string[] = [
    `📊 Resumen en vivo de **${snapshot.organizationName}** (${snapshot.todayFullLabel}, ${snapshot.currentTimeLabel}):`,
    `• Órdenes activas: **${s.activeOrders}** de ${s.totalOrders} (${s.totalUnitsInActiveOrders} prendas, avance promedio **${s.avgActiveProgressPct}%**).`,
    `• Tickets de reposición abiertos: **${s.openTicketsCount}**.`,
  ];

  if (snapshot.audience !== "brand") {
    parts.push(
      `• Producción de operarios hoy: **${s.operatorUnitsToday} operaciones** registradas (**$${s.operatorEarnedTodayCop.toLocaleString("es-CO")} COP** acumulados hoy entre ${s.totalOperators} operarios).`
    );
  }

  if (snapshot.orders.length > 0) {
    const top = snapshot.orders.slice(0, 3);
    parts.push(
      "• Detalle de cortes recientes:\n" +
        top
          .map(
            (o) =>
              `  - ${o.orderNumber} (${o.garmentName}): ${o.progressPct}% — ${o.status}${
                o.bottleneckOperation ? ` | Cuello de botella: ${o.bottleneckOperation}` : ""
              }`
          )
          .join("\n")
    );
  } else {
    parts.push("• Todavía no tienes órdenes activas registradas en este espacio.");
  }

  return parts.join("\n");
}
