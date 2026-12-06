import { describe, it, expect } from "vitest";
import {
  buildDeterministicFallbackReply,
  computeProductionSnapshot,
  formatProductionSnapshotForPrompt,
  getSuggestedPrompts,
  resolveProductionAudience,
  type RawBundleRecord,
  type RawOperationRecord,
  type RawOperatorProfile,
  type RawOrderRecord,
  type RawProductionLogRecord,
  type RawTicketRecord,
} from "@/lib/productionChat";

const SAMPLE_ORDERS: RawOrderRecord[] = [
  {
    id: "ord-camisas",
    order_number: "ORD-2026-001",
    garment_id: "g-camisa",
    garment_name: "Camisa Oxford Clásica",
    reference_code: "CAM-001",
    satellite_user_id: "sat-1",
    satellite_name: "Taller Satélite Norte",
    unit_price_agreed: 12000,
    total_units: 100,
    status: "in_progress",
    assignment_status: "accepted",
    created_at: "2026-12-05T14:00:00Z",
  },
  {
    id: "ord-pantalonetas",
    order_number: "ORD-2026-002",
    garment_id: "g-pantaloneta",
    garment_name: "Pantaloneta Deportiva DryFit",
    reference_code: "PAN-002",
    satellite_user_id: "sat-1",
    satellite_name: "Taller Satélite Norte",
    unit_price_agreed: 8500,
    total_units: 80,
    status: "in_progress",
    assignment_status: "accepted",
    created_at: "2026-12-05T15:00:00Z",
  },
];

const SAMPLE_BUNDLES: RawBundleRecord[] = [
  { id: "b1", order_id: "ord-camisas", bundle_code: "CAM-M-01", size: "M", color: "Blanco", units_count: 50 },
  { id: "b2", order_id: "ord-camisas", bundle_code: "CAM-L-02", size: "L", color: "Azul", units_count: 50 },
  { id: "b3", order_id: "ord-pantalonetas", bundle_code: "PAN-M-01", size: "M", color: "Negro", units_count: 80 },
];

const SAMPLE_OPS: RawOperationRecord[] = [
  { id: "op-c1", garment_id: "g-camisa", step_order: 1, operation_name: "Unión de hombros", machine_type: "Fileteadora", base_rate_cop: 450, sam_minutes: 1.2 },
  { id: "op-c2", garment_id: "g-camisa", step_order: 2, operation_name: "Pegado de cuello", machine_type: "Plana", base_rate_cop: 900, sam_minutes: 2.5 },
  { id: "op-p1", garment_id: "g-pantaloneta", step_order: 1, operation_name: "Cierre de costados", machine_type: "Fileteadora", base_rate_cop: 500, sam_minutes: 1.5 },
  { id: "op-p2", garment_id: "g-pantaloneta", step_order: 2, operation_name: "Encauchado de cintura", machine_type: "Collarín", base_rate_cop: 750, sam_minutes: 2.0 },
];

const SAMPLE_OPERATORS: RawOperatorProfile[] = [
  { id: "u-op1", full_name: "Sofía Ramírez" },
  { id: "u-op2", full_name: "Carlos Pacheco" },
  { id: "u-op3", full_name: "Lucía Torres" },
];

const SAMPLE_LOGS: RawProductionLogRecord[] = [
  // Hoy 2026-12-06 en Colombia (UTC-5)
  { id: "l1", order_id: "ord-camisas", bundle_id: "b1", operation_id: "op-c1", operator_id: "u-op1", units_completed: 50, earned_amount: 22500, logged_at: "2026-12-06T15:00:00Z" },
  { id: "l2", order_id: "ord-camisas", bundle_id: "b2", operation_id: "op-c1", operator_id: "u-op1", units_completed: 30, earned_amount: 13500, logged_at: "2026-12-06T16:00:00Z" },
  { id: "l3", order_id: "ord-camisas", bundle_id: "b1", operation_id: "op-c2", operator_id: "u-op2", units_completed: 20, earned_amount: 18000, logged_at: "2026-12-06T16:30:00Z" },
  { id: "l4", order_id: "ord-pantalonetas", bundle_id: "b3", operation_id: "op-p1", operator_id: "u-op3", units_completed: 60, earned_amount: 30000, logged_at: "2026-12-06T17:00:00Z" },
  // Ayer 2026-12-05 en Colombia
  { id: "l5", order_id: "ord-pantalonetas", bundle_id: "b3", operation_id: "op-p2", operator_id: "u-op2", units_completed: 20, earned_amount: 15000, logged_at: "2026-12-05T19:00:00Z" },
];

const SAMPLE_TICKETS: RawTicketRecord[] = [
  { id: "t1", order_id: "ord-camisas", bundle_id: "b2", quantity_needed: 3, reason: "missing_piece", status: "pending_satellite", created_at: "2026-12-06T14:00:00Z" },
  { id: "t2", order_id: "ord-pantalonetas", bundle_id: "b3", quantity_needed: 2, reason: "damaged_fabric", status: "resolved", created_at: "2026-12-05T18:00:00Z" },
];

describe("Production AI Chat — Multi-role analytics, privacy guard & deterministic snapshot", () => {
  it("resolves user roles correctly and blocks pure operators from management assistant", () => {
    expect(resolveProductionAudience("brand_admin")).toBe("brand");
    expect(resolveProductionAudience("designer")).toBe("brand");
    expect(resolveProductionAudience("cutter")).toBe("brand");
    expect(resolveProductionAudience("satellite_owner")).toBe("satellite");
    expect(resolveProductionAudience("factory_admin")).toBe("factory");
    expect(resolveProductionAudience("superadmin")).toBe("superadmin");
    expect(resolveProductionAudience("operator")).toBeNull();
  });

  it("computes exact parallel cut progress, bottlenecks, tickets, and enforces brand privacy", () => {
    const snap = computeProductionSnapshot({
      audience: "brand",
      organizationName: "Moda Elena Studio",
      userName: "Elena Silva",
      timeZone: "America/Bogota",
      now: new Date("2026-12-06T18:00:00Z"),
      orders: SAMPLE_ORDERS,
      bundles: SAMPLE_BUNDLES,
      operations: SAMPLE_OPS,
      logs: SAMPLE_LOGS,
      tickets: SAMPLE_TICKETS,
      operators: SAMPLE_OPERATORS,
      liquidations: [],
      linkedWorkshops: ["Taller Satélite Norte"],
    });

    // Camisas: 100 uds × 2 ops = 200 expected; completed = 80 + 20 = 100 -> 50%
    const camisas = snap.orders.find((o) => o.id === "ord-camisas")!;
    expect(camisas.progressPct).toBe(50);
    expect(camisas.bottleneckOperation).toBe("Pegado de cuello (Plana)");
    expect(camisas.bottleneckRemainingUnits).toBe(80);
    expect(camisas.openTicketsCount).toBe(1);

    // Pantalonetas: 80 uds × 2 ops = 160 expected; completed = 60 + 20 = 80 -> 50%
    const pantalonetas = snap.orders.find((o) => o.id === "ord-pantalonetas")!;
    expect(pantalonetas.progressPct).toBe(50);
    expect(pantalonetas.bottleneckOperation).toBe("Encauchado de cintura (Collarín)");
    expect(pantalonetas.bottleneckRemainingUnits).toBe(60);
    expect(pantalonetas.openTicketsCount).toBe(0); // resolved ticket excluded

    // Privacy guard: external brand MUST NOT receive internal satellite operator payroll
    expect(snap.operators).toEqual([]);
    expect(snap.summary.openTicketsCount).toBe(1);
    expect(snap.summary.activeOrders).toBe(2);
    expect(snap.summary.avgActiveProgressPct).toBe(50);

    const promptText = formatProductionSnapshotForPrompt(snap);
    expect(promptText).toContain("ORD-2026-001");
    expect(promptText).toContain("ORD-2026-002");
    expect(promptText).not.toContain("PRODUCCIÓN POR OPERARIO");
  });

  it("computes exact per-operator daily & cumulative production for satellite_owner", () => {
    const snap = computeProductionSnapshot({
      audience: "satellite",
      organizationName: "Taller Satélite Norte",
      userName: "Jorge Hernández",
      timeZone: "America/Bogota",
      now: new Date("2026-12-06T18:00:00Z"),
      orders: SAMPLE_ORDERS,
      bundles: SAMPLE_BUNDLES,
      operations: SAMPLE_OPS,
      logs: SAMPLE_LOGS,
      tickets: SAMPLE_TICKETS,
      operators: SAMPLE_OPERATORS,
      liquidations: [],
    });

    expect(snap.operators).toHaveLength(3);
    // Sorted by unitsToday desc: Sofía (80), Lucía (60), Carlos (20)
    expect(snap.operators[0].operatorName).toBe("Sofía Ramírez");
    expect(snap.operators[0].unitsToday).toBe(80);
    expect(snap.operators[0].earnedTodayCop).toBe(36000);

    expect(snap.operators[1].operatorName).toBe("Lucía Torres");
    expect(snap.operators[1].unitsToday).toBe(60);
    expect(snap.operators[1].earnedTodayCop).toBe(30000);

    // Carlos worked 20 today ($18.000) + 20 yesterday ($15.000) = 40 total ($33.000)
    expect(snap.operators[2].operatorName).toBe("Carlos Pacheco");
    expect(snap.operators[2].unitsToday).toBe(20);
    expect(snap.operators[2].earnedTodayCop).toBe(18000);
    expect(snap.operators[2].unitsTotal).toBe(40);
    expect(snap.operators[2].earnedTotalCop).toBe(33000);

    expect(snap.summary.operatorUnitsToday).toBe(160);
    expect(snap.summary.operatorEarnedTodayCop).toBe(84000);
    expect(snap.summary.operatorUnitsTotal).toBe(180);
    expect(snap.summary.operatorEarnedTotalCop).toBe(99000);

    const promptText = formatProductionSnapshotForPrompt(snap);
    expect(promptText).toContain("PRODUCCIÓN POR OPERARIO");
    expect(promptText).toContain("Sofía Ramírez");
    expect(promptText).toContain("84.000");

    const fallback = buildDeterministicFallbackReply(snap);
    expect(fallback).toContain("Taller Satélite Norte");
    expect(fallback).toContain("160 operaciones");
  });

  it("provides role-specific suggested prompts", () => {
    expect(getSuggestedPrompts("brand").length).toBeGreaterThanOrEqual(4);
    expect(getSuggestedPrompts("satellite").some((p) => p.toLowerCase().includes("operario"))).toBe(true);
    expect(getSuggestedPrompts("factory").length).toBeGreaterThanOrEqual(4);
  });
});
