import { describe, it, expect } from "vitest";
import {
  applyRectificationDecision,
  buildExactFinancialLedger,
  type FieldNotebookState,
} from "../src/lib/fieldChatTypes";

function makeGabrielState(): FieldNotebookState {
  return {
    lots: [],
    novelties: [],
    messages: [],
    primaryMachine: "Multi-máquina",
    operations: [
      {
        id: "op_favor_100",
        lotId: "lot_1",
        lotName: "Ruedos Cuello Redondo",
        processName: "Ruedo Cuello Redondo",
        machine: "Multi-máquina",
        units: 100,
        rateCop: 400,
        totalCop: 40000,
        date: "2026-12-07",
        timeLabel: "19:54",
      },
      {
        id: "op_main_136",
        lotId: "lot_1",
        lotName: "Ruedos Cuello Redondo",
        processName: "Ruedo Cuello Redondo",
        machine: "Multi-máquina",
        units: 136,
        rateCop: 400,
        totalCop: 54400,
        date: "2026-12-07",
        timeLabel: "18:10",
      },
    ],
    rectificationRequests: [
      {
        id: "rect_1",
        operationId: "op_favor_100",
        lotName: "Ruedos Cuello Redondo",
        processName: "Ruedo Cuello Redondo",
        machine: "Multi-máquina",
        date: "2026-12-07",
        changeType: "delete",
        previousUnits: 100,
        previousRateCop: 400,
        previousTotalCop: 40000,
        proposedUnits: 0,
        proposedTotalCop: 0,
        reason: "Fue un favor a un amigo",
        status: "pending",
        requestedAt: "2026-12-07T19:55:00.000Z",
      },
    ],
  };
}

describe("Cuaderno de Campo IA — Rectificaciones con aprobación de taller satélite", () => {
  it("al aprobar eliminación baja el saldo exacto de $94.400 a $54.400 y registra aviso", () => {
    const initial = makeGabrielState();
    const initialLedger = buildExactFinancialLedger(initial.operations);
    expect(initialLedger.grandTotalCop).toBe(94400);
    expect(initialLedger.grandTotalUnits).toBe(236);
    expect(initialLedger.byDate[0].totalUnits).toBe(236);

    const res = applyRectificationDecision(initial, "rect_1", "approved", "Carlos Jefe");
    expect(res.ok).toBe(true);
    expect(res.updatedRequest?.status).toBe("approved");
    expect(res.nextState.operations).toHaveLength(1);
    const nextLedger = buildExactFinancialLedger(res.nextState.operations);
    expect(nextLedger.grandTotalCop).toBe(54400);
    expect(nextLedger.grandTotalUnits).toBe(136);
    expect(res.nextState.messages.at(-1)?.text).toContain("APROBADA");
  });

  it("al rechazar eliminación mantiene $94.400 intacto y marca solicitud rechazada", () => {
    const initial = makeGabrielState();
    const res = applyRectificationDecision(initial, "rect_1", "rejected", "Carlos Jefe");
    expect(res.ok).toBe(true);
    expect(res.updatedRequest?.status).toBe("rejected");
    expect(res.nextState.operations).toHaveLength(2);
    expect(buildExactFinancialLedger(res.nextState.operations).grandTotalCop).toBe(94400);
    expect(res.nextState.messages.at(-1)?.text).toContain("RECHAZADA");
  });

  it("es idempotente si el jefe intenta decidir dos veces la misma solicitud", () => {
    const initial = makeGabrielState();
    const first = applyRectificationDecision(initial, "rect_1", "approved", "Carlos Jefe");
    const second = applyRectificationDecision(first.nextState, "rect_1", "rejected", "Carlos Jefe");
    expect(second.ok).toBe(true);
    expect(second.alreadyDecided).toBe(true);
    expect(buildExactFinancialLedger(second.nextState.operations).grandTotalCop).toBe(54400);
  });

  it("al aprobar corrección de unidades recalcula totalCop exacto", () => {
    const state = makeGabrielState();
    state.rectificationRequests = [
      {
        ...state.rectificationRequests![0],
        id: "rect_units",
        changeType: "update_units",
        proposedUnits: 50,
        proposedTotalCop: 20000,
      },
    ];
    const res = applyRectificationDecision(state, "rect_units", "approved", "Carlos Jefe");
    expect(res.ok).toBe(true);
    expect(buildExactFinancialLedger(res.nextState.operations).grandTotalCop).toBe(74400);
  });
});
