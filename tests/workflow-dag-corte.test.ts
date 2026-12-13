import { describe, expect, it } from "vitest";
import { validateWorkflowDag } from "../src/lib/workflowDag";

describe("Bloque 1: Candado Secuencial DAG + Gate 0 de Mesa de Corte", () => {
  it("en Modo Flexible (strictEnabled=false) permite marcar sin restricciones", () => {
    const res = validateWorkflowDag({
      strictEnabled: false,
      cutConfirmed: false,
      bundleCode: "REF-M-NEG-01",
      operationName: "Postura de puños",
      requestedUnits: 30,
      currentOpCompleted: 0,
      prerequisite: {
        operationId: "op-filete",
        operationName: "Filete de camisa",
        completedUnits: 0,
      },
    });
    expect(res.ok).toBe(true);
  });

  it("en Modo Estricto bloquea con CUT_NOT_CONFIRMED si Mesa de Corte no ha liberado Gate 0", () => {
    const res = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed: false,
      bundleCode: "REF-M-NEG-CAMISA-01",
      operationName: "Filete de camisa",
      requestedUnits: 20,
      currentOpCompleted: 0,
      prerequisite: null,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("CUT_NOT_CONFIRMED");
      expect(res.maxAllowedNow).toBe(0);
    }
  });

  it("en Modo Estricto permite operaciones en paralelo (prerequisite=null) apenas Gate 0 está abierto", () => {
    const res = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed: true,
      bundleCode: "REF-M-NEG-PANTALON-01",
      operationName: "Filete de pantalón",
      requestedUnits: 25,
      currentOpCompleted: 0,
      prerequisite: null,
    });
    expect(res.ok).toBe(true);
  });

  it("en Modo Estricto impide marcar operaciones dependientes si superan las unidades de la operación previa", () => {
    const blockedZero = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed: true,
      bundleCode: "REF-M-NEG-CAMISA-01",
      operationName: "Postura de puños",
      requestedUnits: 10,
      currentOpCompleted: 0,
      prerequisite: {
        operationId: "op-filete",
        operationName: "Filete de camisa",
        completedUnits: 0,
      },
    });
    expect(blockedZero.ok).toBe(false);
    if (!blockedZero.ok) {
      expect(blockedZero.code).toBe("PREREQ_NOT_MET");
      expect(blockedZero.maxAllowedNow).toBe(0);
    }

    // Si fileteadora lleva 15/30 hechas y postura de puños ya marcó 10, solo puede avanzar hasta 5 más
    const blockedPartial = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed: true,
      bundleCode: "REF-M-NEG-CAMISA-01",
      operationName: "Postura de puños",
      requestedUnits: 8,
      currentOpCompleted: 10,
      prerequisite: {
        operationId: "op-filete",
        operationName: "Filete de camisa",
        completedUnits: 15,
      },
    });
    expect(blockedPartial.ok).toBe(false);
    if (!blockedPartial.ok) {
      expect(blockedPartial.code).toBe("PREREQ_NOT_MET");
      expect(blockedPartial.maxAllowedNow).toBe(5);
    }

    // Marcar exactamente las 5 permitidas sí pasa
    const allowedExact = validateWorkflowDag({
      strictEnabled: true,
      cutConfirmed: true,
      bundleCode: "REF-M-NEG-CAMISA-01",
      operationName: "Postura de puños",
      requestedUnits: 5,
      currentOpCompleted: 10,
      prerequisite: {
        operationId: "op-filete",
        operationName: "Filete de camisa",
        completedUnits: 15,
      },
    });
    expect(allowedExact.ok).toBe(true);
  });
});
