import { describe, expect, it } from "vitest";
import {
  computePeriodSummary,
  getFortnightKey,
  getPeriodDateRange,
  type FieldNotebookState,
  type FieldOperation,
} from "../src/lib/fieldChatTypes";
import { auditFieldNotebookSession } from "../src/lib/chatQaSupervisor";

function makeOp(overrides: Partial<FieldOperation>): FieldOperation {
  const units = overrides.units ?? 100;
  const rateCop = overrides.rateCop === undefined ? 400 : overrides.rateCop;
  return {
    id: overrides.id ?? "op-1",
    lotId: overrides.lotId ?? "lot-1",
    lotName: overrides.lotName ?? "Ruedos Cuello Redondo",
    processName: overrides.processName ?? "Ruedo",
    machine: overrides.machine ?? "Recubridora",
    units,
    rateCop,
    totalCop:
      overrides.totalCop !== undefined
        ? overrides.totalCop
        : rateCop !== null && rateCop > 0
          ? Math.round(units * rateCop)
          : 0,
    date: overrides.date ?? "2026-12-07",
    timeLabel: overrides.timeLabel ?? "10:00",
    completedAt: overrides.completedAt ?? "2026-12-07T15:00:00.000Z",
    ...overrides,
  };
}

describe("Fase 1: Reportes Consolidados (Día / Semana / Quincena) y clave quincenal", () => {
  it("calcula la clave quincenal Q1 (1-15) y Q2 (16-fin de mes)", () => {
    expect(getFortnightKey("2026-12-01")).toBe("2026-12-Q1");
    expect(getFortnightKey("2026-12-15")).toBe("2026-12-Q1");
    expect(getFortnightKey("2026-12-16")).toBe("2026-12-Q2");
    expect(getFortnightKey("2026-12-31")).toBe("2026-12-Q2");
  });

  it("calcula correctamente los rangos de semana (lunes-domingo) incluyendo domingo", () => {
    // 2026-12-07 es lunes; 2026-12-13 es domingo de esa misma semana
    const mon = getPeriodDateRange("2026-12-07", "week");
    expect(mon.startDate).toBe("2026-12-07");
    expect(mon.endDate).toBe("2026-12-13");

    const sun = getPeriodDateRange("2026-12-13", "week");
    expect(sun.startDate).toBe("2026-12-07");
    expect(sun.endDate).toBe("2026-12-13");
  });

  it("calcula correctamente los rangos de quincena incluyendo febrero", () => {
    const q1 = getPeriodDateRange("2026-12-07", "fortnight");
    expect(q1.startDate).toBe("2026-12-01");
    expect(q1.endDate).toBe("2026-12-15");
    expect(q1.periodKey).toBe("2026-12-Q1");

    const q2Feb = getPeriodDateRange("2026-02-20", "fortnight");
    expect(q2Feb.startDate).toBe("2026-02-16");
    expect(q2Feb.endDate).toBe("2026-02-28");
    expect(q2Feb.periodKey).toBe("2026-02-Q2");
  });

  it("consolida operaciones de semana y quincena excluyendo fechas fuera de rango", () => {
    const state: Pick<FieldNotebookState, "lots" | "operations" | "novelties"> = {
      lots: [
        {
          id: "lot-1",
          name: "Ruedos Cuello Redondo",
          garmentType: "Camiseta",
          size: "M",
          color: "Negro",
          fabric: "Algodón",
          quantity: 300,
          quantityConfirmed: true,
          status: "en_mi_mesa",
          currentStation: "Recubridora",
          createdDate: "2026-12-02",
          updatedAt: "2026-12-08T10:00:00.000Z",
        },
      ],
      operations: [
        // Quincena 1 pero semana anterior (miércoles 2 dic)
        makeOp({ id: "op-1", date: "2026-12-02", units: 50, rateCop: 400 }), // 20.000
        // Semana actual (lunes 7 dic y martes 8 dic)
        makeOp({ id: "op-2", date: "2026-12-07", units: 136, rateCop: 400 }), // 54.400
        makeOp({ id: "op-3", date: "2026-12-08", units: 100, rateCop: 500 }), // 50.000
        // Quincena 2 (16 dic - fuera de Q1 y fuera de esta semana)
        makeOp({ id: "op-4", date: "2026-12-16", units: 200, rateCop: 400 }), // 80.000
      ],
      novelties: [],
    };

    const daySum = computePeriodSummary(state, "2026-12-07", "day");
    expect(daySum.totalEarnedCop).toBe(54400);
    expect(daySum.totalProcessUnits).toBe(136);
    expect(daySum.daysWorked).toBe(1);

    const weekSum = computePeriodSummary(state, "2026-12-08", "week");
    expect(weekSum.totalEarnedCop).toBe(104400);
    expect(weekSum.totalProcessUnits).toBe(236);
    expect(weekSum.daysWorked).toBe(2);
    expect(weekSum.byDate.map((d) => d.date)).toEqual(["2026-12-07", "2026-12-08"]);

    const fortnightSum = computePeriodSummary(state, "2026-12-08", "fortnight");
    expect(fortnightSum.totalEarnedCop).toBe(124400);
    expect(fortnightSum.totalProcessUnits).toBe(286);
    expect(fortnightSum.daysWorked).toBe(3);
  });
});

describe("Fase 2: Agente Supervisor QA Determinista ($0)", () => {
  it("detecta alucinación de acción cuando la IA dice que eliminó pero appliedActions está vacío", () => {
    const findings = auditFieldNotebookSession({
      userId: "user-gabriel",
      userName: "Gabriel",
      userEmail: "gabriel@example.com",
      state: {
        messages: [
          {
            id: "m1",
            role: "user",
            text: "Elimina esos 100 ruedos",
            date: "2026-12-07",
            timeLabel: "19:55",
          },
          {
            id: "m2",
            role: "assistant",
            text: "¡Entendido, Gabriel! Los eliminé del registro. Tu total queda en $54.400 COP.",
            date: "2026-12-07",
            timeLabel: "19:55",
            appliedActions: [],
          },
        ],
        operations: [],
      },
    });

    const hallucination = findings.find((f) => f.category === "hallucinated_action");
    expect(hallucination).toBeDefined();
    expect(hallucination?.severity).toBe("critical");
  });

  it("NO marca falso positivo cuando la IA indica que la rectificación quedó pendiente de aprobación", () => {
    const findings = auditFieldNotebookSession({
      userId: "user-afiliado",
      userName: "Operario Afiliado",
      userEmail: "afiliado@example.com",
      state: {
        messages: [
          {
            id: "m1",
            role: "assistant",
            text: "Tu solicitud para eliminar el registro fue enviada y está pendiente de aprobación del dueño del taller.",
            date: "2026-12-07",
            timeLabel: "19:55",
            appliedActions: [],
          },
        ],
        operations: [],
      },
    });

    expect(findings.filter((f) => f.category === "hallucinated_action")).toHaveLength(0);
  });

  it("detecta operación duplicada (< 5 min), nota de voz huérfana y descuadre aritmético", () => {
    const findings = auditFieldNotebookSession({
      userId: "user-test",
      userName: "Yeiximar",
      userEmail: "yei@example.com",
      nowMs: Date.parse("2026-12-10T12:00:00.000Z"),
      state: {
        messages: [
          {
            id: "v1",
            role: "user",
            text: "🎙️ Nota de voz enviada...",
            date: "2026-12-07",
            timeLabel: "14:10",
          },
        ],
        operations: [
          makeOp({
            id: "dup-1",
            date: "2026-12-07",
            units: 80,
            rateCop: 300,
            totalCop: 24000,
            timeLabel: "10:00",
            completedAt: "2026-12-07T15:00:00.000Z",
          }),
          makeOp({
            id: "dup-2",
            date: "2026-12-07",
            units: 80,
            rateCop: 300,
            totalCop: 24000,
            timeLabel: "10:02",
            completedAt: "2026-12-07T15:02:00.000Z",
          }),
          makeOp({
            id: "bad-math",
            lotName: "Pantaloneta",
            processName: "Pretina",
            date: "2026-12-07",
            units: 50,
            rateCop: 500,
            totalCop: 12000, // debería ser 25000
          }),
          makeOp({
            id: "stale-rate",
            lotName: "Camiseta Polo",
            processName: "Cuello",
            date: "2026-12-05",
            units: 40,
            rateCop: null,
            totalCop: 0,
            completedAt: "2026-12-05T15:00:00.000Z",
          }),
        ],
      },
    });

    const categories = new Set(findings.map((f) => f.category));
    expect(categories.has("orphan_voice_note")).toBe(true);
    expect(categories.has("duplicate_operation")).toBe(true);
    expect(categories.has("ledger_mismatch")).toBe(true);
    expect(categories.has("stale_pending_rate")).toBe(true);
  });
});
