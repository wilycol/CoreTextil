import type { FieldNotebookState } from "./fieldChatTypes";

export type QaSeverity = "critical" | "warning" | "info";
export type QaCategory =
  | "hallucinated_action"
  | "duplicate_operation"
  | "orphan_voice_note"
  | "stale_pending_rate"
  | "ledger_mismatch";

export interface QaFinding {
  fingerprint: string;
  userId: string;
  userName: string;
  userEmail: string;
  severity: QaSeverity;
  category: QaCategory;
  title: string;
  evidence: string;
  date: string;
  status?: "open" | "resolved" | "ignored";
}

const CLAIMED_MUTATION_REGEX =
  /(?:^|[\s¡!¿?,.;:(])(elimin[eé]|borr[eé]|rectifiqu[eé]|separ[eé]|corregid[oa]|correg[ií]|actualic[eé]|mov[ií]|cambi[eé]\s+el\s+lote|quit[eé]\s+del\s+registro)(?=[\s.,;:!?)]|$)/i;

/**
 * Agente Supervisor Determinista ($0, < 5ms):
 * Audita un Cuaderno de Campo IA completo detectando fallas técnicas reales
 * en la conversación y en las acciones aplicadas por la IA.
 */
export function auditFieldNotebookSession(params: {
  userId: string;
  userName: string;
  userEmail: string;
  state: Partial<FieldNotebookState> | null | undefined;
  nowMs?: number;
}): QaFinding[] {
  const { userId, userName, userEmail, state } = params;
  const nowMs = params.nowMs ?? Date.now();
  if (!state) return [];

  const findings: QaFinding[] = [];
  const messages = Array.isArray(state.messages) ? state.messages : [];
  const operations = Array.isArray(state.operations) ? state.operations : [];

  // 1. Detectar alucinaciones de acción: la IA afirma haber borrado/corregido/separado pero appliedActions está vacío
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    const text = (m.text || "").trim();
    const actions = Array.isArray(m.appliedActions) ? m.appliedActions : [];
    if (actions.length === 0 && CLAIMED_MUTATION_REGEX.test(text)) {
      // Descartar avisos de estado pendiente (en modo taller satélite afiliado sí es esperado no mutar)
      if (/pendiente\s+de\s+aprobaci[oó]n|requiere\s+aprobaci[oó]n/i.test(text)) continue;
      const prevUser = i > 0 && messages[i - 1]?.role === "user" ? messages[i - 1] : null;
      const userSnippet = prevUser ? `Usuario: "${(prevUser.transcript || prevUser.text || "").slice(0, 120)}" → ` : "";
      findings.push({
        fingerprint: `${userId}:hallucinated_action:${m.id}`,
        userId,
        userName,
        userEmail,
        severity: "critical",
        category: "hallucinated_action",
        title: "IA afirmó modificar/eliminar sin ejecutar acción en BD",
        evidence: `${userSnippet}IA (${m.date} ${m.timeLabel}): "${text.slice(0, 180)}" [appliedActions=0]`,
        date: m.date || "",
      });
    }
  }

  // 2. Detectar notas de voz huérfanas sin respuesta de la IA
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role !== "user") continue;
    const isUnresolvedVoice = (m.text || "").includes("Nota de voz enviada...") && !m.transcript;
    const nextMsg = messages[i + 1];
    if (isUnresolvedVoice && (!nextMsg || nextMsg.role !== "assistant")) {
      findings.push({
        fingerprint: `${userId}:orphan_voice:${m.id}`,
        userId,
        userName,
        userEmail,
        severity: "warning",
        category: "orphan_voice_note",
        title: "Nota de voz huérfana sin transcripción ni respuesta",
        evidence: `Turno ${m.date} ${m.timeLabel}: "${m.text}" quedó sin respuesta de la IA (timeout/4G).`,
        date: m.date || "",
      });
    }
  }

  // 3. Detectar posibles operaciones duplicadas (< 5 min, mismo bulto + proceso + unidades + fecha)
  for (let i = 0; i < operations.length; i++) {
    const a = operations[i];
    for (let j = i + 1; j < operations.length; j++) {
      const b = operations[j];
      if (
        a.date === b.date &&
        a.units === b.units &&
        a.lotName.trim().toLowerCase() === b.lotName.trim().toLowerCase() &&
        a.processName.trim().toLowerCase() === b.processName.trim().toLowerCase()
      ) {
        const msA = a.completedAt ? Date.parse(a.completedAt) : NaN;
        const msB = b.completedAt ? Date.parse(b.completedAt) : NaN;
        const closeInTime =
          Number.isFinite(msA) && Number.isFinite(msB)
            ? Math.abs(msA - msB) <= 5 * 60 * 1000
            : a.timeLabel === b.timeLabel;
        if (closeInTime) {
          findings.push({
            fingerprint: `${userId}:duplicate_op:${[a.id, b.id].sort().join("_")}`,
            userId,
            userName,
            userEmail,
            severity: "warning",
            category: "duplicate_operation",
            title: "Posible operación duplicada en menos de 5 minutos",
            evidence: `${a.date} (${a.timeLabel} y ${b.timeLabel}) · ${a.lotName} :: ${a.processName} (${a.units} uds × $${a.rateCop ?? 0})`,
            date: a.date,
          });
        }
      }
    }
  }

  // 4. Detectar descuadre aritmético en totalCop guardado vs units * rateCop
  for (const op of operations) {
    if (op.rateCop !== null && op.rateCop > 0) {
      const expected = Math.round(op.rateCop * op.units);
      if (Math.abs((op.totalCop || 0) - expected) > 1) {
        findings.push({
          fingerprint: `${userId}:ledger_mismatch:${op.id}`,
          userId,
          userName,
          userEmail,
          severity: "critical",
          category: "ledger_mismatch",
          title: "Descuadre aritmético en totalCop de operación",
          evidence: `${op.date} · ${op.lotName} :: ${op.processName}: guardado $${op.totalCop}, esperado $${expected} (${op.units} × $${op.rateCop})`,
          date: op.date,
        });
      }
    } else {
      // 5. Tarifa pendiente estancada > 24h
      const opMs = op.completedAt ? Date.parse(op.completedAt) : Date.parse(`${op.date}T12:00:00Z`);
      if (Number.isFinite(opMs) && nowMs - opMs > 24 * 60 * 60 * 1000) {
        findings.push({
          fingerprint: `${userId}:stale_rate:${op.id}`,
          userId,
          userName,
          userEmail,
          severity: "info",
          category: "stale_pending_rate",
          title: "Tarifa pendiente sin definir hace más de 24h",
          evidence: `${op.date} · ${op.lotName} :: ${op.processName} (${op.units} uds · tarifa pendiente)`,
          date: op.date,
        });
      }
    }
  }

  return findings;
}
