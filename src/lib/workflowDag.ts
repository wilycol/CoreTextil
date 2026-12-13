// Motor determinista de validación de flujo secuencial en paralelo (DAG) + Gate 0 de Mesa de Corte.
// Regla matemática exacta:
//   - Si strictEnabled === false → modo flexible (siempre permitido).
//   - Gate 0: si strictEnabled && !cutConfirmed → bloqueado hasta que Mesa de Corte pulse "Confirmar Corte".
//   - Prerrequisito DAG: si strictEnabled && prerequisite != null →
//       currentOpCompleted + requestedUnits <= prerequisite.completedUnits
//     (operaciones con prerequisite === null corren en paralelo libremente tras Gate 0).

export interface WorkflowDagPrerequisite {
  operationId: string;
  operationName: string;
  completedUnits: number;
}

export interface WorkflowDagCheckInput {
  strictEnabled: boolean;
  cutConfirmed: boolean;
  bundleCode: string;
  operationName: string;
  requestedUnits: number;
  currentOpCompleted: number;
  prerequisite?: WorkflowDagPrerequisite | null;
}

export type WorkflowDagCheckResult =
  | { ok: true }
  | {
      ok: false;
      code: "CUT_NOT_CONFIRMED" | "PREREQ_NOT_MET";
      error: string;
      maxAllowedNow: number;
    };

export function validateWorkflowDag(
  input: WorkflowDagCheckInput
): WorkflowDagCheckResult {
  if (!input.strictEnabled) {
    return { ok: true };
  }

  // Gate 0: Mesa de Corte debe haber liberado el corte
  if (!input.cutConfirmed) {
    return {
      ok: false,
      code: "CUT_NOT_CONFIRMED",
      maxAllowedNow: 0,
      error: `🔒 Atado ${input.bundleCode} bloqueado (Gate 0): Mesa de Corte aún no ha confirmado y liberado este corte.`,
    };
  }

  // Regla DAG: si la operación tiene prerrequisito, no puede superar las unidades terminadas del padre
  if (input.prerequisite) {
    const allowedNow = Math.max(0, input.prerequisite.completedUnits - input.currentOpCompleted);
    if (input.currentOpCompleted + input.requestedUnits > input.prerequisite.completedUnits) {
      return {
        ok: false,
        code: "PREREQ_NOT_MET",
        maxAllowedNow: allowedNow,
        error:
          allowedNow === 0
            ? `🔒 Flujo secuencial DAG: para marcar "${input.operationName}" primero deben avanzarse unidades de "${input.prerequisite.operationName}" (actualmente ${input.prerequisite.completedUnits} uds en este atado).`
            : `🔒 Flujo secuencial DAG: solo puedes marcar hasta ${allowedNow} ud(s) de "${input.operationName}" porque "${input.prerequisite.operationName}" lleva ${input.prerequisite.completedUnits} uds completadas en este atado.`,
      };
    }
  }

  return { ok: true };
}
