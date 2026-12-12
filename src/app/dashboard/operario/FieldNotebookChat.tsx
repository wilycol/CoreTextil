"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatCop } from "@/lib/cop";
import VideoGuideButton from "@/components/VideoGuideButton";
import {
  formatRecipesSummaryText,
  mergeModelRecipes,
  type AbbieModelRecipe,
  type EnrichedModelRecipe,
} from "@/lib/abbieCatalog";
import {
  buildDefaultProfileForUser,
  computeDaySummary,
  computeOperationTiming,
  computePeriodSummary,
  DEFAULT_TIME_ZONE,
  getLocalDateStr,
  getLocalTimeLabel,
  isValidTimeZone,
  LATAM_TIMEZONE_OPTIONS,
  resolveDeviceTimeZone,
  resolveEffectiveTimeZone,
  sanitizeDateStr,
  sanitizeInheritedLegacyProfile,
  type ActiveOperationTimer,
  type AppliedActionSummary,
  type CustomModelRecipe,
  type FieldChatMessage,
  type FieldLot,
  type FieldNotebookAction,
  type FieldNotebookState,
  type FieldOperation,
  type FieldRectificationRequest,
  type LotLocationStatus,
  type OperatorPersonaProfile,
  type ReportPeriodMode,
} from "@/lib/fieldChatTypes";

export interface FieldChatUserContext {
  fullName?: string | null;
  defaultMachine?: string | null;
  enableAbbieCatalog?: boolean;
  isAffiliatedToSatellite?: boolean;
}

const MACHINES = [
  "Plana",
  "Fileteadora",
  "Collarín",
  "Presilladora",
  "Multi-máquina",
] as const;

function buildDefaultState(userContext?: FieldChatUserContext): FieldNotebookState {
  return {
    lots: [],
    operations: [],
    novelties: [],
    messages: [],
    activeTimers: [],
    customRecipes: [],
    rectificationRequests: [],
    profile: buildDefaultProfileForUser(userContext?.fullName),
    primaryMachine: userContext?.defaultMachine?.trim() || "Plana",
  };
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-200/90">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function loadChatState(
  storageKey: string,
  userContext?: FieldChatUserContext
): FieldNotebookState {
  const fallback = buildDefaultState(userContext);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FieldNotebookState>;
    const operations = Array.isArray(parsed.operations) ? parsed.operations : [];
    const safeProfile = sanitizeInheritedLegacyProfile({
      profile: parsed.profile,
      accountFullName: userContext?.fullName,
      allowLegacyOwnerDefaults: Boolean(userContext?.enableAbbieCatalog),
      hasUserOperations: operations.length > 0,
    });
    const hadLegacyOwnerProfile =
      !userContext?.enableAbbieCatalog &&
      parsed.profile?.operatorName?.toLowerCase() === "wily" &&
      parsed.profile?.assistantName?.toLowerCase() === "beatriz" &&
      operations.length === 0;
    const primaryMachine =
      hadLegacyOwnerProfile && parsed.primaryMachine === "Fileteadora"
        ? fallback.primaryMachine
        : typeof parsed.primaryMachine === "string" && parsed.primaryMachine
          ? parsed.primaryMachine
          : fallback.primaryMachine;

    return {
      lots: Array.isArray(parsed.lots) ? parsed.lots : [],
      operations,
      novelties: Array.isArray(parsed.novelties) ? parsed.novelties : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      activeTimers: Array.isArray(parsed.activeTimers) ? parsed.activeTimers : [],
      customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
      rectificationRequests: Array.isArray(parsed.rectificationRequests)
        ? parsed.rectificationRequests
        : [],
      profile: safeProfile,
      primaryMachine,
    };
  } catch {
    return fallback;
  }
}

function saveChatState(storageKey: string, state: FieldNotebookState) {
  if (typeof window === "undefined") return;
  const trimmed: FieldNotebookState = {
    ...state,
    messages: state.messages.slice(-120),
    operations: state.operations.slice(0, 300),
    lots: state.lots.slice(0, 80),
    novelties: state.novelties.slice(0, 80),
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // Si localStorage se llena por fotos, conservar solo las últimas 6 fotos en mensajes
    const lighter: FieldNotebookState = {
      ...trimmed,
      messages: trimmed.messages.map((m, idx, arr) =>
        idx < arr.length - 6 ? { ...m, image: null } : m
      ),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(lighter));
    } catch {}
  }
}

function findMatchingLot(lots: FieldLot[], lotId?: string, lotName?: string): FieldLot | undefined {
  if (lotId) {
    const byId = lots.find((l) => l.id === lotId);
    if (byId) return byId;
  }
  if (lotName) {
    const needle = lotName.toLowerCase().trim();
    // 1. Coincidencia exacta de nombre (permite referenciar explícitamente incluso un lote terminado)
    const exact = lots.find((l) => l.name.toLowerCase().trim() === needle);
    if (exact) return exact;
    // 2. Coincidencia parcial SOLO contra lotes activos (NUNCA contra lotes ya 'terminado' para evitar mezclar conjuntos por color)
    const partialActive = lots.find(
      (l) =>
        l.status !== "terminado" &&
        (l.name.toLowerCase().includes(needle) || needle.includes(l.name.toLowerCase()))
    );
    if (partialActive) return partialActive;
    return undefined;
  }
  return lots.find((l) => l.status === "en_mi_mesa") || lots.find((l) => l.status !== "terminado");
}

function findTargetOperation(
  operations: FieldOperation[],
  criteria: {
    operationId?: string;
    lotName?: string;
    processName?: string;
    units?: number | null;
    date?: string;
  }
): FieldOperation | undefined {
  if (criteria.operationId) {
    const byId = operations.find((o) => o.id === criteria.operationId);
    if (byId) return byId;
  }
  const procNeedle = (criteria.processName || "").toLowerCase().trim();
  const lotNeedle = (criteria.lotName || "").toLowerCase().trim();
  const unitsTarget =
    typeof criteria.units === "number" && criteria.units > 0 ? Math.round(criteria.units) : null;
  const dateTarget = criteria.date?.trim() || null;

  // 1. Coincidencia estricta (bulto + proceso + unidades + fecha)
  const exact = operations.find((o) => {
    const matchLot =
      !lotNeedle ||
      o.lotName.toLowerCase().includes(lotNeedle) ||
      lotNeedle.includes(o.lotName.toLowerCase());
    const matchProc =
      !procNeedle ||
      o.processName.toLowerCase().includes(procNeedle) ||
      procNeedle.includes(o.processName.toLowerCase());
    const matchUnits = unitsTarget === null || o.units === unitsTarget;
    const matchDate = !dateTarget || o.date === dateTarget;
    return matchLot && matchProc && matchUnits && matchDate;
  });
  if (exact) return exact;

  // 2. Coincidencia relajada (por unidades o proceso o bulto, priorizando la operación más reciente)
  return operations.find((o) => {
    const matchLot =
      !lotNeedle ||
      o.lotName.toLowerCase().includes(lotNeedle) ||
      lotNeedle.includes(o.lotName.toLowerCase());
    const matchProc =
      !procNeedle ||
      o.processName.toLowerCase().includes(procNeedle) ||
      procNeedle.includes(o.processName.toLowerCase());
    return matchLot && matchProc;
  });
}

function applyActionsToState(
  prev: FieldNotebookState,
  actions: FieldNotebookAction[],
  ctx: {
    todayDate: string;
    timeLabel: string;
    timeZone: string;
    attachedPhoto: string | null;
    requiresSatelliteApproval: boolean;
  }
): { nextState: FieldNotebookState; summaries: AppliedActionSummary[] } {
  const lots = [...prev.lots];
  const operations = [...prev.operations];
  const novelties = [...prev.novelties];
  const activeTimers: ActiveOperationTimer[] = [...(prev.activeTimers ?? [])];
  const customRecipes: CustomModelRecipe[] = [...(prev.customRecipes ?? [])];
  const rectificationRequests: FieldRectificationRequest[] = [...(prev.rectificationRequests ?? [])];
  let profile: OperatorPersonaProfile = {
    ...buildDefaultProfileForUser(),
    ...(prev.profile ?? {}),
  };
  const summaries: AppliedActionSummary[] = [];

  const enqueueRectification = (params: {
    targetOp: FieldOperation;
    changeType: "delete" | "update_units" | "update_rate";
    proposedUnits?: number;
    proposedRateCop?: number | null;
    proposedTotalCop: number;
    reason: string;
  }) => {
    const alreadyPending = rectificationRequests.find(
      (r) => r.operationId === params.targetOp.id && r.status === "pending"
    );
    if (alreadyPending) {
      summaries.push({
        type: "RECTIFICATION_PENDING",
        operationId: params.targetOp.id,
        label: `⏳ Rectificación ya pendiente: ${params.targetOp.processName}`,
        detail: `${params.targetOp.lotName} · Esperando aprobación del dueño del taller satélite`,
      });
      return;
    }

    const req: FieldRectificationRequest = {
      id: makeId("rect"),
      operationId: params.targetOp.id,
      lotName: params.targetOp.lotName,
      processName: params.targetOp.processName,
      machine: params.targetOp.machine,
      date: params.targetOp.date,
      changeType: params.changeType,
      previousUnits: params.targetOp.units,
      previousRateCop: params.targetOp.rateCop,
      previousTotalCop: params.targetOp.totalCop,
      proposedUnits: params.proposedUnits,
      proposedRateCop: params.proposedRateCop,
      proposedTotalCop: params.proposedTotalCop,
      reason: params.reason.trim() || "Rectificación solicitada por el operario en Cuaderno IA",
      status: "pending",
      requestedAt: new Date().toISOString(),
    };
    rectificationRequests.unshift(req);

    const actionText =
      params.changeType === "delete"
        ? `Eliminar ${params.targetOp.units} uds (${formatCop(params.targetOp.totalCop)})`
        : params.changeType === "update_units"
          ? `Cambiar cantidad ${params.targetOp.units} → ${params.proposedUnits} uds`
          : `Cambiar tarifa ${formatCop(params.targetOp.rateCop ?? 0)} → ${formatCop(params.proposedRateCop ?? 0)}`;

    summaries.push({
      type: "RECTIFICATION_PENDING",
      operationId: params.targetOp.id,
      label: `⏳ Rectificación PENDIENTE: ${params.targetOp.processName}`,
      detail: `${params.targetOp.lotName} · ${actionText} · Requiere aprobación del dueño del taller satélite`,
    });
  };

  for (const act of actions) {
    if (!act || typeof act !== "object") continue;

    if (act.type === "OPEN_LOT") {
      const name = String(act.name || "Corte sin nombre").trim();
      const targetDate = sanitizeDateStr(act.date, ctx.todayDate);
      const existing = findMatchingLot(lots, undefined, name);
      if (existing && existing.status !== "terminado" && existing.createdDate === targetDate) {
        // Actualizar lote existente del mismo día en lugar de duplicar
        const idx = lots.findIndex((l) => l.id === existing.id);
        const updated: FieldLot = {
          ...existing,
          size: act.size || existing.size,
          color: act.color || existing.color,
          fabric: act.fabric || existing.fabric,
          quantity: typeof act.quantity === "number" && act.quantity > 0 ? act.quantity : existing.quantity,
          quantityConfirmed:
            typeof act.quantityConfirmed === "boolean" ? act.quantityConfirmed : existing.quantityConfirmed,
          status: act.status || existing.status,
          currentStation: act.currentStation || existing.currentStation,
          photo: ctx.attachedPhoto || existing.photo,
          updatedAt: new Date().toISOString(),
        };
        lots[idx] = updated;
        summaries.push({
          type: "UPDATE_LOT",
          lotId: updated.id,
          label: `📦 Lote actualizado: ${updated.name}`,
          detail: `${updated.size} · ${updated.color} · ${updated.fabric} · ${
            updated.quantity ? `${updated.quantity} uds${updated.quantityConfirmed ? " ✓" : " (por confirmar)"}` : "cantidad pendiente"
          }`,
        });
      } else {
        const newLot: FieldLot = {
          id: makeId("lot"),
          name,
          garmentType: (act.garmentType || name.split(" ")[0] || "Prenda").trim(),
          size: (act.size || "Por definir").trim(),
          color: (act.color || "Por definir").trim(),
          fabric: (act.fabric || "Por definir").trim(),
          quantity: typeof act.quantity === "number" && act.quantity > 0 ? Math.round(act.quantity) : null,
          quantityConfirmed: Boolean(act.quantityConfirmed && typeof act.quantity === "number" && act.quantity > 0),
          status: act.status || "en_mi_mesa",
          currentStation: (act.currentStation || prev.primaryMachine || "Fileteadora").trim(),
          photo: ctx.attachedPhoto,
          createdDate: ctx.todayDate,
          updatedAt: new Date().toISOString(),
          notes: act.notes,
        };
        lots.unshift(newLot);
        summaries.push({
          type: "OPEN_LOT",
          lotId: newLot.id,
          label: `📦 Nuevo bulto: ${newLot.name}`,
          detail: `${newLot.size} · ${newLot.color} · ${newLot.fabric} · ${
            newLot.quantity
              ? `${newLot.quantity} uds${newLot.quantityConfirmed ? " ✓" : " (estimado)"}`
              : "Cantidad por confirmar"
          }`,
        });
      }
      continue;
    }

    if (act.type === "UPDATE_LOT") {
      const target = findMatchingLot(lots, act.lotId, act.lotName || act.name);
      if (!target) continue;
      const idx = lots.findIndex((l) => l.id === target.id);
      const updated: FieldLot = {
        ...target,
        name: act.name?.trim() || target.name,
        size: act.size?.trim() || target.size,
        color: act.color?.trim() || target.color,
        fabric: act.fabric?.trim() || target.fabric,
        quantity: typeof act.quantity === "number" && act.quantity > 0 ? Math.round(act.quantity) : target.quantity,
        quantityConfirmed:
          typeof act.quantityConfirmed === "boolean" ? act.quantityConfirmed : target.quantityConfirmed,
        status: act.status || target.status,
        currentStation: act.currentStation?.trim() || target.currentStation,
        photo: ctx.attachedPhoto || target.photo,
        notes: act.notes || target.notes,
        updatedAt: new Date().toISOString(),
      };
      lots[idx] = updated;
      const statusText =
        updated.status === "en_otra_maquina"
          ? `⏳ Pasó a: ${updated.currentStation}`
          : updated.status === "terminado"
            ? "✅ Bulto terminado"
            : `🧵 En tu mesa (${updated.currentStation})`;
      summaries.push({
        type: "UPDATE_LOT",
        lotId: updated.id,
        label: `🔄 ${updated.name}`,
        detail: `${statusText}${
          updated.quantity ? ` · ${updated.quantity} uds${updated.quantityConfirmed ? " ✓" : ""}` : ""
        }`,
      });
      continue;
    }

    if (act.type === "START_OPERATION") {
      const lot = findMatchingLot(lots, act.lotId, act.lotName);
      const lotName = lot?.name || (act.lotName || "Corte en proceso").trim();
      const processName = (act.processName || "Proceso de costura").trim();
      const machine = (act.machine || prev.primaryMachine || "Fileteadora").trim();
      const startedAt = act.startedAt || new Date().toISOString();

      // Reemplazar timer duplicado si ya había uno igual corriendo
      const existingIdx = activeTimers.findIndex(
        (t) =>
          t.lotName.toLowerCase() === lotName.toLowerCase() &&
          t.processName.toLowerCase() === processName.toLowerCase()
      );
      const timer: ActiveOperationTimer = {
        id: makeId("tmr"),
        lotId: lot?.id,
        lotName,
        processName,
        machine,
        startedAt,
        startedTimeLabel: ctx.timeLabel,
        date: ctx.todayDate,
        expectedUnits:
          typeof act.expectedUnits === "number" && act.expectedUnits > 0
            ? Math.round(act.expectedUnits)
            : lot?.quantity ?? null,
      };
      if (existingIdx >= 0) {
        activeTimers[existingIdx] = timer;
      } else {
        activeTimers.unshift(timer);
      }

      summaries.push({
        type: "START_OPERATION",
        lotId: lot?.id,
        label: `⏱️ Iniciado: ${processName} (${machine})`,
        detail: `${lotName} · Hora inicio: ${ctx.timeLabel}${
          timer.expectedUnits ? ` · ~${timer.expectedUnits} uds` : ""
        }`,
      });
      continue;
    }

    if (act.type === "LOG_OPERATION") {
      const units = Math.round(Number(act.units) || 0);
      if (units <= 0) continue;

      const opDate = sanitizeDateStr(act.date, ctx.todayDate);
      const completedAt = new Date().toISOString();

      let lot = findMatchingLot(lots, act.lotId, act.lotName);
      if (!lot) {
        lot = {
          id: makeId("lot"),
          name: (act.lotName || "Corte en proceso").trim(),
          garmentType: (act.lotName || "Prenda").split(" ")[0],
          size: "Talla única",
          color: "Por definir",
          fabric: "Por definir",
          quantity: units,
          quantityConfirmed: true,
          status: "en_mi_mesa",
          currentStation: act.machine || prev.primaryMachine,
          photo: ctx.attachedPhoto,
          createdDate: opDate,
          updatedAt: completedAt,
        };
        lots.unshift(lot);
      }

      const processName = (act.processName || "Proceso de costura").trim();
      const machine = (act.machine || prev.primaryMachine || "Fileteadora").trim();

      // Si es de hoy, buscar si había un cronómetro activo para este proceso y cerrarlo con tiempo real exacto
      let matchedTimerIdx = -1;
      if (opDate === ctx.todayDate && activeTimers.length > 0) {
        const procLower = processName.toLowerCase();
        const lotLower = lot.name.toLowerCase();
        matchedTimerIdx = activeTimers.findIndex(
          (t) =>
            (t.lotId && t.lotId === lot!.id) ||
            t.lotName.toLowerCase().includes(lotLower) ||
            lotLower.includes(t.lotName.toLowerCase()) ||
            t.processName.toLowerCase().includes(procLower) ||
            procLower.includes(t.processName.toLowerCase())
        );
        if (matchedTimerIdx === -1 && activeTimers.length === 1 && activeTimers[0].date === ctx.todayDate) {
          matchedTimerIdx = 0;
        }
      }

      let startedAt: string | null = null;
      if (matchedTimerIdx >= 0) {
        startedAt = activeTimers[matchedTimerIdx].startedAt;
        activeTimers.splice(matchedTimerIdx, 1);
      }

      const timing = computeOperationTiming(startedAt, completedAt, units, {
        ...profile,
        timeZone: resolveEffectiveTimeZone(profile.timeZone, ctx.timeZone),
      });
      const rateCop = typeof act.rateCop === "number" && act.rateCop > 0 ? Math.round(act.rateCop) : null;
      const totalCop = rateCop !== null ? Math.round(rateCop * units) : 0;

      // Escudo anti-duplicado accidental (ventana de 5 minutos: mismo bulto + proceso + unidades + fecha)
      const nowMs = Date.parse(completedAt);
      const duplicateOp = operations.find((o) => {
        if (o.date !== opDate || o.units !== units) return false;
        if (o.lotName.toLowerCase().trim() !== lot!.name.toLowerCase().trim()) return false;
        if (o.processName.toLowerCase().trim() !== processName.toLowerCase().trim()) return false;
        const prevMs = o.completedAt ? Date.parse(o.completedAt) : NaN;
        if (!Number.isFinite(prevMs) || !Number.isFinite(nowMs)) return false;
        return Math.abs(nowMs - prevMs) < 5 * 60 * 1000;
      });
      if (duplicateOp) {
        summaries.push({
          type: "LOG_OPERATION",
          operationId: duplicateOp.id,
          lotId: lot.id,
          label: `⚠️ Posible duplicado evitado: ${processName}`,
          detail: `${lot.name} · ${units} uds ya se había registrado hace menos de 5 min`,
          warning: "Registro duplicado omitido automáticamente para proteger tu cuenta.",
        });
        continue;
      }

      const newOp: FieldOperation = {
        id: makeId("op"),
        lotId: lot.id,
        lotName: lot.name,
        processName,
        machine,
        units,
        rateCop,
        totalCop,
        date: opDate,
        timeLabel: ctx.timeLabel,
        startedAt,
        completedAt,
        durationMinutes: timing.durationMinutes,
        minutesPerUnit: timing.minutesPerUnit,
        unitsPerHour: timing.unitsPerHour,
        photo: ctx.attachedPhoto,
        note: act.note,
      };
      operations.unshift(newOp);

      const warning =
        lot.quantityConfirmed && lot.quantity && units > lot.quantity
          ? `Supera la cantidad confirmada del bulto (${lot.quantity} uds)`
          : undefined;

      const timingTag =
        timing.durationMinutes && timing.minutesPerUnit
          ? ` · ⏱️ ${timing.durationMinutes} min (${timing.minutesPerUnit} min/ud${
              timing.lunchDeductedMinutes > 0 ? `, -${timing.lunchDeductedMinutes}m almuerzo` : ""
            })`
          : "";
      const dateTag = opDate !== ctx.todayDate ? ` · 📅 ${opDate}` : "";

      summaries.push({
        type: "LOG_OPERATION",
        operationId: newOp.id,
        lotId: lot.id,
        label: `🧵 ${newOp.processName} (${newOp.machine})`,
        detail: `${lot.name} · ${units} uds · ${
          rateCop !== null ? `${formatCop(rateCop)}/ud = ${formatCop(totalCop)}` : "Tarifa pendiente ⏳"
        }${timingTag}${dateTag}`,
        amountCop: rateCop !== null ? totalCop : null,
        warning,
      });
      continue;
    }

    if (act.type === "UPDATE_OPERATION_RATE") {
      const rateCop = Math.round(Number(act.rateCop) || 0);
      if (rateCop <= 0) continue;

      const targetOp = findTargetOperation(operations, {
        operationId: act.operationId,
        lotName: act.lotName,
        processName: act.processName,
      });
      if (!targetOp) continue;

      const totalCop = Math.round(rateCop * targetOp.units);
      if (ctx.requiresSatelliteApproval) {
        enqueueRectification({
          targetOp,
          changeType: "update_rate",
          proposedRateCop: rateCop,
          proposedTotalCop: totalCop,
          reason: act.reason || "Corrección de tarifa solicitada al Cuaderno IA",
        });
        continue;
      }

      const idx = operations.findIndex((o) => o.id === targetOp.id);
      operations[idx] = { ...targetOp, rateCop, totalCop };
      summaries.push({
        type: "UPDATE_OPERATION_RATE",
        operationId: targetOp.id,
        label: `💵 Tarifa actualizada: ${targetOp.processName}`,
        detail: `${targetOp.lotName} · ${targetOp.units} uds × ${formatCop(rateCop)} = ${formatCop(totalCop)}`,
        amountCop: totalCop,
      });
      continue;
    }

    if (act.type === "UPDATE_OPERATION_UNITS") {
      const units = Math.round(Number(act.units) || 0);
      if (units <= 0) continue;

      const targetOp = findTargetOperation(operations, {
        operationId: act.operationId,
        lotName: act.lotName,
        processName: act.processName,
      });
      if (!targetOp) continue;

      const totalCop = targetOp.rateCop !== null ? Math.round(targetOp.rateCop * units) : 0;
      if (ctx.requiresSatelliteApproval) {
        enqueueRectification({
          targetOp,
          changeType: "update_units",
          proposedUnits: units,
          proposedTotalCop: totalCop,
          reason: act.reason || "Corrección de unidades solicitada al Cuaderno IA",
        });
        continue;
      }

      const idx = operations.findIndex((o) => o.id === targetOp.id);
      operations[idx] = { ...targetOp, units, totalCop };
      summaries.push({
        type: "UPDATE_OPERATION_UNITS",
        operationId: targetOp.id,
        label: `✏️ Cantidad corregida: ${targetOp.processName}`,
        detail: `${targetOp.lotName} · Ahora ${units} uds${
          targetOp.rateCop !== null ? ` = ${formatCop(totalCop)}` : ""
        }`,
        amountCop: targetOp.rateCop !== null ? totalCop : null,
      });
      continue;
    }

    if (act.type === "UPDATE_OPERATION") {
      const targetOp = findTargetOperation(operations, {
        operationId: act.operationId,
        lotName: act.lotName,
        processName: act.processName,
      });
      if (!targetOp) continue;

      const nextUnits =
        typeof act.units === "number" && act.units > 0 ? Math.round(act.units) : targetOp.units;
      const nextRate =
        typeof act.rateCop === "number" && act.rateCop > 0 ? Math.round(act.rateCop) : targetOp.rateCop;
      const unitsChanged = nextUnits !== targetOp.units;
      const rateChanged = nextRate !== targetOp.rateCop;

      if (ctx.requiresSatelliteApproval && (unitsChanged || rateChanged)) {
        const proposedTotal = nextRate !== null ? Math.round(nextRate * nextUnits) : 0;
        enqueueRectification({
          targetOp,
          changeType: unitsChanged ? "update_units" : "update_rate",
          proposedUnits: unitsChanged ? nextUnits : undefined,
          proposedRateCop: rateChanged ? nextRate : undefined,
          proposedTotalCop: proposedTotal,
          reason: act.reason || "Modificación solicitada al Cuaderno IA",
        });
        continue;
      }

      let nextLotId = targetOp.lotId;
      let nextLotName = targetOp.lotName;
      if (act.newLotName && act.newLotName.trim()) {
        const desiredLotName = act.newLotName.trim();
        let destLot = findMatchingLot(lots, undefined, desiredLotName);
        if (!destLot) {
          destLot = {
            id: makeId("lot"),
            name: desiredLotName,
            garmentType: desiredLotName.split(" ")[0] || "Prenda",
            size: "Por definir",
            color: "Por definir",
            fabric: "Por definir",
            quantity: nextUnits,
            quantityConfirmed: true,
            status: "en_mi_mesa",
            currentStation: act.newMachine?.trim() || targetOp.machine || prev.primaryMachine,
            createdDate: targetOp.date,
            updatedAt: new Date().toISOString(),
          };
          lots.unshift(destLot);
        }
        nextLotId = destLot.id;
        nextLotName = destLot.name;
      }

      const nextProcess = act.newProcessName?.trim() || targetOp.processName;
      const nextMachine = act.newMachine?.trim() || targetOp.machine;
      const nextDate = act.date ? sanitizeDateStr(act.date, targetOp.date) : targetOp.date;
      const nextTotal = nextRate !== null ? Math.round(nextRate * nextUnits) : 0;

      const idx = operations.findIndex((o) => o.id === targetOp.id);
      operations[idx] = {
        ...targetOp,
        lotId: nextLotId,
        lotName: nextLotName,
        processName: nextProcess,
        machine: nextMachine,
        units: nextUnits,
        rateCop: nextRate,
        totalCop: nextTotal,
        date: nextDate,
      };

      summaries.push({
        type: "UPDATE_OPERATION",
        operationId: targetOp.id,
        lotId: nextLotId,
        label: `🔄 Operación actualizada: ${nextProcess} (${nextMachine})`,
        detail: `${nextLotName} · ${nextUnits} uds${nextRate !== null ? ` × ${formatCop(nextRate)} = ${formatCop(nextTotal)}` : ""}`,
        amountCop: nextRate !== null ? nextTotal : null,
      });
      continue;
    }

    if (act.type === "DELETE_OPERATION") {
      const targetOp = findTargetOperation(operations, {
        operationId: act.operationId,
        lotName: act.lotName,
        processName: act.processName,
        units: act.units,
        date: act.date,
      });
      if (!targetOp) continue;

      if (ctx.requiresSatelliteApproval) {
        enqueueRectification({
          targetOp,
          changeType: "delete",
          proposedUnits: 0,
          proposedTotalCop: 0,
          reason: act.reason || "Eliminación solicitada por el operario en Cuaderno IA",
        });
        continue;
      }

      const idx = operations.findIndex((o) => o.id === targetOp.id);
      if (idx >= 0) {
        operations.splice(idx, 1);
        summaries.push({
          type: "DELETE_OPERATION",
          operationId: targetOp.id,
          label: `🗑️ Operación eliminada: ${targetOp.processName}`,
          detail: `${targetOp.lotName} · ${targetOp.units} uds eliminadas (-${formatCop(targetOp.totalCop)})`,
          amountCop: targetOp.totalCop > 0 ? -targetOp.totalCop : null,
        });
      }
      continue;
    }

    if (act.type === "LOG_NOVELTY") {
      const lot = findMatchingLot(lots, act.lotId, act.lotName);
      const novDate = sanitizeDateStr(act.date, ctx.todayDate);
      const nov = {
        id: makeId("nov"),
        lotId: lot?.id ?? null,
        lotName: lot?.name || act.lotName || "Nota de planta",
        description: (act.description || "Novedad reportada").trim(),
        affectedUnits: typeof act.affectedUnits === "number" ? Math.round(act.affectedUnits) : null,
        date: novDate,
        timeLabel: ctx.timeLabel,
        photo: ctx.attachedPhoto,
      };
      novelties.unshift(nov);
      summaries.push({
        type: "LOG_NOVELTY",
        label: `📝 Nota / Novedad registrada`,
        detail: `${nov.lotName}: ${nov.description}${nov.affectedUnits ? ` (${nov.affectedUnits} uds)` : ""}`,
      });
      continue;
    }

    if (act.type === "SAVE_CUSTOM_RECIPE") {
      const modelKey = (act.modelKey || act.displayName || "MODELO").trim().toUpperCase();
      const displayName = (act.displayName || modelKey).trim();
      const validOps = Array.isArray(act.operations)
        ? act.operations
            .filter((o) => o && typeof o.operationName === "string" && o.operationName.trim())
            .map((o) => ({
              operationName: o.operationName.trim(),
              part: (o.part || "conjunto").trim().toLowerCase(),
              rateCop: Math.max(0, Math.round(Number(o.rateCop) || 0)),
            }))
        : [];
      if (validOps.length === 0) continue;

      const recipe: CustomModelRecipe = {
        modelKey,
        displayName,
        fabric: (act.fabric || "Por definir").trim(),
        machine: (act.machine || prev.primaryMachine || "Fileteadora").trim(),
        verifiedSource: "user_custom",
        operations: validOps,
        notes: act.notes,
      };
      const existingIdx = customRecipes.findIndex(
        (r) => r.modelKey.toUpperCase() === modelKey
      );
      if (existingIdx >= 0) {
        customRecipes[existingIdx] = recipe;
      } else {
        customRecipes.unshift(recipe);
      }
      const totalPerSet = validOps.reduce((acc, o) => acc + o.rateCop, 0);
      summaries.push({
        type: "SAVE_CUSTOM_RECIPE",
        label: `📚 Receta aprendida: ${displayName}`,
        detail: `${validOps.length} proceso(s) en ${recipe.machine} · Total conjunto: ${formatCop(totalPerSet)}/ud`,
      });
      continue;
    }

    if (act.type === "UPDATE_PROFILE") {
      const requestedTz = act.timeZone?.trim();
      const nextTimeZone =
        requestedTz === "auto" || requestedTz === ""
          ? undefined
          : isValidTimeZone(requestedTz)
            ? requestedTz
            : profile.timeZone;
      profile = {
        ...profile,
        operatorName: act.operatorName?.trim() || profile.operatorName,
        assistantName: act.assistantName?.trim() || profile.assistantName,
        morningStart: act.morningStart?.trim() || profile.morningStart,
        lunchStart: act.lunchStart?.trim() || profile.lunchStart,
        lunchEnd: act.lunchEnd?.trim() || profile.lunchEnd,
        afternoonEnd: act.afternoonEnd?.trim() || profile.afternoonEnd,
        timeZone: nextTimeZone,
      };
      summaries.push({
        type: "UPDATE_PROFILE",
        label: `👤 Ficha actualizada: ${profile.operatorName} & ${profile.assistantName}`,
        detail: `Horario ${profile.morningStart}–${profile.lunchStart} / ${profile.lunchEnd}–${profile.afternoonEnd} · Zona: ${profile.timeZone || ctx.timeZone}`,
      });
      continue;
    }
  }

  return {
    nextState: {
      ...prev,
      lots,
      operations,
      novelties,
      activeTimers,
      customRecipes,
      rectificationRequests,
      profile,
    },
    summaries,
  };
}

function resizePhotoToBase64(file: File): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la foto."));
    reader.onloadend = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no soportado."));
      img.onload = () => {
        const MAX = 640;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        const base64 = dataUrl.split(",")[1] || "";
        resolve({ dataUrl, base64, mimeType: "image/jpeg" });
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el audio."));
    reader.onloadend = () => {
      const res = String(reader.result || "");
      resolve(res.includes(",") ? res.split(",")[1] : res);
    };
    reader.readAsDataURL(blob);
  });
}

export default function FieldNotebookChat({
  storageSuffix,
  userContext,
}: {
  storageSuffix: string;
  userContext?: FieldChatUserContext;
}) {
  const storageKey = `coretextil_field_chat_${storageSuffix}`;
  const includeAbbieCatalog = Boolean(userContext?.enableAbbieCatalog);
  const isAffiliatedToSatellite = Boolean(userContext?.isAffiliatedToSatellite);
  const defaultProfile = useMemo(
    () => buildDefaultProfileForUser(userContext?.fullName),
    [userContext?.fullName]
  );
  const [state, setState] = useState<FieldNotebookState>(() =>
    buildDefaultState(userContext)
  );
  const [localHydrated, setLocalHydrated] = useState(false);
  const [inputText, setInputText] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRecipesModal, setShowRecipesModal] = useState(false);
  const [expandedRecipeKey, setExpandedRecipeKey] = useState<string | null>(null);
  const [copiedRecipes, setCopiedRecipes] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<{
    modelKey: string;
    displayName: string;
    fabric: string;
    notes: string;
    operations: Array<{ operationName: string; part: string; rateCop: string }>;
  } | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [copiedHistory, setCopiedHistory] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<"idle" | "synced" | "local_only">("idle");
  const cloudHydratedRef = useRef(false);
  const syncTimeoutRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [deviceTimeZone, setDeviceTimeZone] = useState<string>(DEFAULT_TIME_ZONE);
  const persona: OperatorPersonaProfile = {
    ...defaultProfile,
    ...(state.profile ?? {}),
  };
  const effectiveTimeZone = resolveEffectiveTimeZone(persona.timeZone, deviceTimeZone);
  const todayDate = getLocalDateStr(new Date(), effectiveTimeZone);
  const [reportDate, setReportDate] = useState<string>(todayDate);
  const [reportMode, setReportMode] = useState<ReportPeriodMode>("day");
  const summary = useMemo(() => computeDaySummary(state, todayDate), [state, todayDate]);
  const reportSummary = useMemo(
    () => computePeriodSummary(state, reportDate || todayDate, reportMode),
    [state, reportDate, todayDate, reportMode]
  );
  const mergedRecipes: EnrichedModelRecipe[] = useMemo(
    () =>
      includeAbbieCatalog
        ? mergeModelRecipes((state.customRecipes ?? []) as AbbieModelRecipe[])
        : mergeModelRecipes((state.customRecipes ?? []) as AbbieModelRecipe[], []),
    [state.customRecipes, includeAbbieCatalog]
  );
  const activeTimers = state.activeTimers ?? [];
  const selectedLot = useMemo(
    () => state.lots.find((l) => l.id === selectedLotId) ?? null,
    [state.lots, selectedLotId]
  );

  // Hidratación segura desde localStorage + detección automática de zona horaria del dispositivo
  // solo en cliente (evita React Hydration #418 entre SSR en UTC y celular en cualquier país LATAM)
  useEffect(() => {
    const detectedTz = resolveDeviceTimeZone();
    setDeviceTimeZone(detectedTz);
    const loaded = loadChatState(storageKey, userContext);
    setState(loaded);
    const resolvedTz = resolveEffectiveTimeZone(loaded.profile?.timeZone, detectedTz);
    setReportDate(getLocalDateStr(new Date(), resolvedTz));
    setLocalHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Sincronización inicial con la nube (sin sobrescribir conversaciones más recientes del celular)
  useEffect(() => {
    if (!localHydrated) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/v1/ai/field-notebook/sync", { method: "GET" });
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled || !json?.ok) return;
        if (json.data?.pendingMigration) {
          setCloudStatus("local_only");
          cloudHydratedRef.current = true;
          return;
        }
        const remote = json.data?.state as Partial<FieldNotebookState> | null;
        const remoteUpdatedMs = json.data?.updatedAt ? Date.parse(String(json.data.updatedAt)) : 0;
        const localUpdatedMs = Number(
          (typeof window !== "undefined" && localStorage.getItem(`${storageKey}_updated_at`)) || "0"
        );
        if (remote && Array.isArray(remote.messages)) {
          setState((local) => {
            const localCount = local.messages.length + local.operations.length + local.lots.length;
            const remoteCount =
              (remote.messages?.length ?? 0) +
              (remote.operations?.length ?? 0) +
              (remote.lots?.length ?? 0);
            const remoteIsNewer = remoteCount > 0 && remoteUpdatedMs > localUpdatedMs;
            // Hidratar desde la nube si la nube tiene cambios más recientes o más historial
            if (remoteIsNewer || remoteCount > localCount) {
              if (typeof window !== "undefined" && remoteUpdatedMs > 0) {
                try {
                  localStorage.setItem(`${storageKey}_updated_at`, String(remoteUpdatedMs));
                } catch {}
              }
              const remoteOps = Array.isArray(remote.operations) ? remote.operations : local.operations;
              const safeRemoteProfile = sanitizeInheritedLegacyProfile({
                profile: remote.profile ?? local.profile,
                accountFullName: userContext?.fullName,
                allowLegacyOwnerDefaults: includeAbbieCatalog,
                hasUserOperations: remoteOps.length > 0,
              });
              const hadLegacyOwnerProfile =
                !includeAbbieCatalog &&
                remote.profile?.operatorName?.toLowerCase() === "wily" &&
                remote.profile?.assistantName?.toLowerCase() === "beatriz" &&
                remoteOps.length === 0;
              const safePrimaryMachine =
                hadLegacyOwnerProfile && remote.primaryMachine === "Fileteadora"
                  ? userContext?.defaultMachine?.trim() || "Plana"
                  : remote.primaryMachine || local.primaryMachine;

              return {
                lots: Array.isArray(remote.lots) ? remote.lots : local.lots,
                operations: remoteOps,
                novelties: Array.isArray(remote.novelties) ? remote.novelties : local.novelties,
                messages: Array.isArray(remote.messages) ? remote.messages : local.messages,
                activeTimers: Array.isArray(remote.activeTimers)
                  ? remote.activeTimers
                  : local.activeTimers ?? [],
                customRecipes: Array.isArray(remote.customRecipes)
                  ? remote.customRecipes
                  : local.customRecipes ?? [],
                rectificationRequests: Array.isArray(remote.rectificationRequests)
                  ? remote.rectificationRequests
                  : local.rectificationRequests ?? [],
                profile: safeRemoteProfile,
                primaryMachine: safePrimaryMachine,
              };
            }
            return local;
          });
        }
        setCloudStatus("synced");
        cloudHydratedRef.current = true;
      } catch {
        cloudHydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [localHydrated, storageKey, includeAbbieCatalog, userContext?.fullName, userContext?.defaultMachine]);

  useEffect(() => {
    if (!localHydrated) return;
    saveChatState(storageKey, state);

    // Subir cambios a Supabase (debounced) para poder leer el historial en PC y celular
    if (!cloudHydratedRef.current || cloudStatus === "local_only") return;
    if (syncTimeoutRef.current) window.clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/v1/ai/field-notebook/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state }),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json?.ok && json.data?.pendingMigration) {
          setCloudStatus("local_only");
        } else if (json?.ok && json.data?.synced) {
          setCloudStatus("synced");
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(
                `${storageKey}_updated_at`,
                String(Date.parse(String(json.data?.savedAt || "")) || Date.now())
              );
            } catch {}
          }
        }
      } catch {
        // Silencioso: localStorage mantiene el respaldo inmediato
      }
    }, 1400);

    return () => {
      if (syncTimeoutRef.current) window.clearTimeout(syncTimeoutRef.current);
    };
  }, [storageKey, state, cloudStatus]);

  function buildFullChatTranscriptText(): string {
    const lines: string[] = [
      `=== HISTORIAL CUADERNO DE CAMPO IA (${todayDate}) ===`,
      `Máquina principal: ${state.primaryMachine}`,
      `Bultos registrados: ${state.lots.length} | Operaciones: ${state.operations.length} | Novedades: ${state.novelties.length}`,
      "",
    ];

    if (state.lots.length > 0) {
      lines.push("--- BULTOS ---");
      for (const l of state.lots) {
        lines.push(
          `• ${l.name} (${l.size} · ${l.color} · ${l.fabric}) | Cant: ${l.quantity ?? "sin confirmar"}${
            l.quantityConfirmed ? " ✓" : " ?"
          } | Estado: ${l.status} (${l.currentStation})${l.notes ? ` | Nota: ${l.notes}` : ""}`
        );
      }
      lines.push("");
    }

    if (state.novelties.length > 0) {
      lines.push("--- NOVEDADES / NOTAS ---");
      for (const n of state.novelties) {
        lines.push(`• [${n.date} ${n.timeLabel}] ${n.lotName}: ${n.description}`);
      }
      lines.push("");
    }

    lines.push("--- CONVERSACIÓN COMPLETA ---");
    for (const m of state.messages) {
      const who = m.role === "user" ? "OPERARIO" : "IA CORETEXTIL";
      const body = m.transcript ? `[VOZ] ${m.transcript}` : m.text;
      lines.push(`[${m.date} ${m.timeLabel}] ${who}: ${body}`);
      if (m.appliedActions && m.appliedActions.length > 0) {
        for (const a of m.appliedActions) {
          lines.push(`   ↳ ${a.label} — ${a.detail}`);
        }
      }
    }
    return lines.join("\n");
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.messages.length, sending]);

  function updateMachine(nextMachine: string) {
    setState((prev) => ({ ...prev, primaryMachine: nextMachine }));
  }

  async function sendToAssistant(opts: {
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    requestReport?: boolean;
  }) {
    const cleanText = (opts.text ?? inputText).trim();
    const photoPayload = pendingPhoto;
    if (!cleanText && !opts.audioBase64 && !photoPayload && !opts.requestReport) return;

    setErrorBanner(null);
    setLastFailedText(null);
    setSending(true);
    setInputText("");
    setPendingPhoto(null);

    const nowDate = getLocalDateStr(new Date(), effectiveTimeZone);
    const nowTime = getLocalTimeLabel(new Date(), effectiveTimeZone);

    const userMsgId = makeId("msg_u");
    const userMsg: FieldChatMessage = {
      id: userMsgId,
      role: "user",
      text:
        cleanText ||
        (opts.audioBase64
          ? "🎙️ Nota de voz enviada..."
          : opts.requestReport
            ? "📊 Dame el reporte del día"
            : "📷 Foto del bulto"),
      image: photoPayload?.dataUrl ?? null,
      hasAudio: Boolean(opts.audioBase64),
      timeLabel: nowTime,
      date: nowDate,
    };

    const historySnapshot = [...state.messages, userMsg];
    setState((prev) => ({ ...prev, messages: [...prev.messages, userMsg] }));

    try {
      // Quitar fotos/imágenes base64 viejas del contexto histórico para no inflar el POST en 4G
      const lightweightLots = state.lots.slice(0, 25).map((l) => ({ ...l, photo: undefined }));
      const lightweightOps = state.operations.slice(0, 50).map((o) => ({ ...o, photo: undefined }));
      const lightweightNovelties = state.novelties.slice(0, 20).map((n) => ({ ...n, photo: undefined }));
      const lightweightHistory = historySnapshot.slice(-14).map((m) => ({ ...m, image: undefined }));

      const res = await fetch("/api/v1/ai/field-notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleanText,
          audioBase64: opts.audioBase64 || undefined,
          audioMimeType: opts.audioMimeType || undefined,
          imageBase64: photoPayload?.base64 || undefined,
          imageMimeType: photoPayload?.mimeType || undefined,
          operatorMachine: state.primaryMachine,
          timeZone: effectiveTimeZone,
          todayDate: nowDate,
          lots: lightweightLots,
          operations: lightweightOps,
          novelties: lightweightNovelties,
          activeTimers: state.activeTimers ?? [],
          customRecipes: state.customRecipes ?? [],
          profile: persona,
          history: lightweightHistory,
          requestReport: Boolean(opts.requestReport),
        }),
      });

      const rawText = await res.text();
      type FieldNotebookApiResponse = {
        ok?: boolean;
        error?: string;
        data?: {
          resolvedTimeZone?: string;
          serverTodayDate?: string;
          serverTimeLabel?: string;
          requiresSatelliteApproval?: boolean;
          transcript?: string | null;
          reply: string;
          actions: FieldNotebookAction[];
          missingDataHints?: string[];
        };
      };
      let json: FieldNotebookApiResponse | null = null;

      try {
        json = rawText ? (JSON.parse(rawText) as FieldNotebookApiResponse) : null;
      } catch {
        json = null;
      }

      if (!res.ok || !json?.ok || !json.data) {
        if (!json) {
          if (res.status === 504 || res.status === 502 || /an error occurred/i.test(rawText)) {
            throw new Error(
              "La IA tardó demasiado en responder por alta demanda en este momento. Toca «Reintentar» en unos segundos."
            );
          }
          if (res.status === 413) {
            throw new Error(
              "El mensaje o archivo adjunto pesó demasiado. Intenta con una foto o nota más corta."
            );
          }
          throw new Error(`El servidor respondió sin formato válido (${res.status}). Intenta de nuevo.`);
        }
        throw new Error(json.error || `Error del servidor (${res.status})`);
      }

      const data = json.data;
      const authoritativeTz = resolveEffectiveTimeZone(data.resolvedTimeZone, effectiveTimeZone);
      const authoritativeDate = sanitizeDateStr(data.serverTodayDate, nowDate);
      const authoritativeTime =
        data.serverTimeLabel || getLocalTimeLabel(new Date(), authoritativeTz);

      setState((prev) => {
        // Actualizar el mensaje del usuario con la transcripción real de su nota de voz
        const messagesWithTranscript = prev.messages.map((m) =>
          m.id === userMsgId && data.transcript
            ? { ...m, transcript: data.transcript, text: data.transcript }
            : m
        );

        const { nextState, summaries } = applyActionsToState(
          { ...prev, messages: messagesWithTranscript },
          data.actions || [],
          {
            todayDate: authoritativeDate,
            timeLabel: authoritativeTime,
            timeZone: authoritativeTz,
            attachedPhoto: photoPayload?.dataUrl ?? null,
            requiresSatelliteApproval:
              typeof data.requiresSatelliteApproval === "boolean"
                ? data.requiresSatelliteApproval
                : isAffiliatedToSatellite,
          }
        );

        const aiMsg: FieldChatMessage = {
          id: makeId("msg_a"),
          role: "assistant",
          text: data.reply,
          timeLabel: authoritativeTime,
          date: authoritativeDate,
          appliedActions: summaries,
          missingDataHints: data.missingDataHints || [],
        };

        return {
          ...nextState,
          messages: [...nextState.messages, aiMsg],
        };
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "No se pudo conectar con la IA.";
      setErrorBanner(errMsg);
      // Si falló una nota de voz sin transcripción ni respuesta, retirar la burbuja optimista para no dejar notas huérfanas
      if (opts.audioBase64) {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.filter((m) => m.id !== userMsgId),
        }));
      }
      if (cleanText && !opts.audioBase64 && !photoPayload) {
        setLastFailedText(cleanText);
      }
    } finally {
      setSending(false);
    }
  }

  async function toggleVoiceRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = null;
      }
      return;
    }

    setErrorBanner(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorBanner("Tu navegador no soporta grabación de audio. Puedes dictar con el teclado o escribir.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime =
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/mp4")
              ? "audio/mp4"
              : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size < 400) {
          setErrorBanner("La nota de voz fue muy corta. Intenta hablar al menos 1 segundo.");
          return;
        }
        try {
          const b64 = await blobToBase64(blob);
          await sendToAssistant({ audioBase64: b64, audioMimeType: mime });
        } catch (e: unknown) {
          setErrorBanner(e instanceof Error ? e.message : "Error enviando nota de voz.");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorBanner("Permiso de micrófono denegado. Activa el micrófono en tu navegador para usar notas de voz.");
    }
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const resized = await resizePhotoToBase64(file);
      setPendingPhoto(resized);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : "No se pudo cargar la foto.");
    }
  }

  function updateOperationInline(opId: string, patch: { units?: number; rateCop?: number | null }) {
    if (isAffiliatedToSatellite) {
      const targetOp = state.operations.find((o) => o.id === opId);
      if (!targetOp) return;
      const reason = prompt("Tu taller está afiliado a CoreTextil. Motivo de la rectificación (requiere aprobación del dueño):", "Corrección de anotación");
      if (reason === null) return;
      const isRate = patch.rateCop !== undefined && patch.rateCop !== null && patch.rateCop > 0;
      const nextUnits = typeof patch.units === "number" && patch.units > 0 ? Math.round(patch.units) : targetOp.units;
      const nextRate = isRate ? Math.round(patch.rateCop!) : targetOp.rateCop;
      const proposedTotal = nextRate !== null ? Math.round(nextRate * nextUnits) : 0;
      const req: FieldRectificationRequest = {
        id: makeId("rect"),
        operationId: targetOp.id,
        lotName: targetOp.lotName,
        processName: targetOp.processName,
        machine: targetOp.machine,
        date: targetOp.date,
        changeType: isRate ? "update_rate" : "update_units",
        previousUnits: targetOp.units,
        previousRateCop: targetOp.rateCop,
        previousTotalCop: targetOp.totalCop,
        proposedUnits: isRate ? undefined : nextUnits,
        proposedRateCop: isRate ? nextRate : undefined,
        proposedTotalCop: proposedTotal,
        reason: reason.trim() || "Corrección solicitada por el operario",
        status: "pending",
        requestedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        rectificationRequests: [req, ...(prev.rectificationRequests ?? []).filter((r) => !(r.operationId === opId && r.status === "pending"))],
      }));
      return;
    }
    setState((prev) => ({
      ...prev,
      operations: prev.operations.map((o) => {
        if (o.id !== opId) return o;
        const nextUnits = typeof patch.units === "number" && patch.units > 0 ? Math.round(patch.units) : o.units;
        const nextRate = patch.rateCop !== undefined ? patch.rateCop : o.rateCop;
        return {
          ...o,
          units: nextUnits,
          rateCop: nextRate,
          totalCop: nextRate !== null && nextRate > 0 ? Math.round(nextRate * nextUnits) : 0,
        };
      }),
    }));
  }

  function deleteOperation(opId: string) {
    if (isAffiliatedToSatellite) {
      const targetOp = state.operations.find((o) => o.id === opId);
      if (!targetOp) return;
      const reason = prompt(
        `Tu taller está afiliado a CoreTextil. Escribe el motivo para solicitar eliminar "${targetOp.processName}" (${targetOp.units} uds). Quedará PENDIENTE de aprobación del dueño del taller:`,
        "Anotación registrada por error"
      );
      if (reason === null) return;
      const req: FieldRectificationRequest = {
        id: makeId("rect"),
        operationId: targetOp.id,
        lotName: targetOp.lotName,
        processName: targetOp.processName,
        machine: targetOp.machine,
        date: targetOp.date,
        changeType: "delete",
        previousUnits: targetOp.units,
        previousRateCop: targetOp.rateCop,
        previousTotalCop: targetOp.totalCop,
        proposedUnits: 0,
        proposedTotalCop: 0,
        reason: reason.trim() || "Eliminación solicitada por el operario",
        status: "pending",
        requestedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        rectificationRequests: [req, ...(prev.rectificationRequests ?? []).filter((r) => !(r.operationId === opId && r.status === "pending"))],
      }));
      return;
    }
    if (!confirm("¿Eliminar este registro de operación?")) return;
    setState((prev) => ({
      ...prev,
      operations: prev.operations.filter((o) => o.id !== opId),
    }));
  }

  function updateLotStatus(lotId: string, status: LotLocationStatus, station?: string) {
    setState((prev) => ({
      ...prev,
      lots: prev.lots.map((l) =>
        l.id === lotId
          ? {
              ...l,
              status,
              currentStation: station || l.currentStation,
              updatedAt: new Date().toISOString(),
            }
          : l
      ),
    }));
  }

  function buildWhatsAppReportText(): string {
    const s = reportSummary;
    const periodTitle =
      reportMode === "week"
        ? `SEMANA (${s.startDate} al ${s.endDate})`
        : reportMode === "fortnight"
          ? s.label.toUpperCase()
          : `DÍA ${s.startDate}`;
    const totalLabel =
      reportMode === "week"
        ? "TOTAL DE LA SEMANA"
        : reportMode === "fortnight"
          ? "TOTAL DE LA QUINCENA"
          : "TOTAL DEL DÍA";
    const lines: string[] = [
      `🧵 *REPORTE DE CAMPO — CORETEXTIL IA*`,
      `📅 Período: ${periodTitle} · Máquina: ${state.primaryMachine}`,
      `💰 *${totalLabel}:* ${formatCop(s.totalEarnedCop)}`,
      `🔢 *Procesos registrados:* ${s.dayOps.length} (${s.totalProcessUnits} uds en procesos${
        reportMode !== "day" ? ` · ${s.daysWorked} día(s) trabajados` : ""
      })`,
    ];

    if (reportMode !== "day" && s.byDate.length > 0) {
      lines.push("\n📆 *RESUMEN POR DÍA:*");
      s.byDate.forEach((d) => {
        lines.push(`   • ${d.date}: ${formatCop(d.totalCop)} (${d.opCount} ops · ${d.units} uds)`);
      });
    }

    if (s.totalTrackedMinutes > 0) {
      lines.push(
        `⏱️ *Tiempo cronometrado:* ${s.totalTrackedMinutes} min${
          s.avgMinutesPerUnit ? ` (ritmo prom. ${s.avgMinutesPerUnit} min/ud)` : ""
        }`
      );
    }
    lines.push("");

    if (s.groupedByLot.length === 0) {
      lines.push(`Sin operaciones registradas en ${s.label}.`);
    } else {
      lines.push("📦 *DESGLOSE POR BULTO:*");
      s.groupedByLot.forEach((group, idx) => {
        const meta = group.lot
          ? ` (${group.lot.size} · ${group.lot.color} · ${group.lot.fabric}${
              group.lot.quantity ? ` · ${group.lot.quantity} uds` : ""
            })`
          : "";
        lines.push(`\n${idx + 1}. *${group.lotName}*${meta}`);
        group.ops.forEach((op) => {
          const rateTxt =
            op.rateCop !== null && op.rateCop > 0
              ? `${formatCop(op.rateCop)} = ${formatCop(op.totalCop)}`
              : "TARIFA PENDIENTE";
          const timeTxt =
            op.durationMinutes && op.minutesPerUnit
              ? ` · ⏱️ ${op.durationMinutes} min (${op.minutesPerUnit} min/ud)`
              : "";
          lines.push(`   • ${op.processName} (${op.machine}): ${op.units} uds × ${rateTxt}${timeTxt}`);
        });
        lines.push(`   Subtotal: ${formatCop(group.subtotalCop)}`);
      });
    }

    if (s.pendingRateOps.length > 0) {
      lines.push(
        `\n⚠️ *Pendiente definir tarifa en ${s.pendingRateOps.length} proceso(s).*`
      );
    }

    if (s.dayNovelties.length > 0) {
      lines.push("\n📝 *NOTAS Y NOVEDADES:*");
      s.dayNovelties.forEach((n) => {
        lines.push(
          `• ${n.lotName}: ${n.description}${n.affectedUnits ? ` (${n.affectedUnits} uds)` : ""}`
        );
      });
    }

    lines.push("\n--- Generado con Cuaderno de Campo IA · CoreTextil (https://coretextil.vercel.app)");
    return lines.join("\n");
  }

  function resetChatToday() {
    if (!confirm("¿Limpiar la conversación del chat? (Tus bultos y operaciones registradas se conservan intactas)")) {
      return;
    }
    setState((prev) => ({ ...prev, messages: [] }));
  }

  function startNewRecipeDraft() {
    setEditingRecipe({
      modelKey: "",
      displayName: "",
      fabric: "Crepé",
      notes: "",
      operations: [
        { operationName: "", part: "blusa", rateCop: "" },
        { operationName: "", part: "pantalón", rateCop: "" },
      ],
    });
  }

  function startEditRecipeDraft(recipe: EnrichedModelRecipe) {
    setEditingRecipe({
      modelKey: recipe.modelKey,
      displayName: recipe.displayName,
      fabric: recipe.fabric,
      notes: recipe.notes || "",
      operations: recipe.operations.map((o) => ({
        operationName: o.operationName,
        part: o.part || "conjunto",
        rateCop: String(Math.round(o.rateCop)),
      })),
    });
  }

  function saveEditingRecipe() {
    if (!editingRecipe) return;
    const displayName = editingRecipe.displayName.trim();
    if (!displayName) return;

    const validOps = editingRecipe.operations
      .map((o) => ({
        operationName: o.operationName.trim(),
        part: (o.part || "conjunto").trim().toLowerCase(),
        rateCop: Math.max(0, parseInt(o.rateCop.replace(/[^0-9]/g, ""), 10) || 0),
      }))
      .filter((o) => o.operationName && o.rateCop > 0);

    if (validOps.length === 0) return;

    const modelKey = (
      editingRecipe.modelKey.trim() ||
      displayName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/\s+/)[0] ||
      displayName
    )
      .trim()
      .toUpperCase();

    const nextRecipe: CustomModelRecipe = {
      modelKey,
      displayName,
      fabric: editingRecipe.fabric.trim() || "Por definir",
      machine: state.primaryMachine || "Fileteadora",
      verifiedSource: "user_custom",
      operations: validOps,
      notes: editingRecipe.notes.trim() || undefined,
    };

    setState((prev) => {
      const existing = [...(prev.customRecipes ?? [])];
      const idx = existing.findIndex((r) => r.modelKey.toUpperCase() === modelKey);
      if (idx >= 0) {
        existing[idx] = nextRecipe;
      } else {
        existing.unshift(nextRecipe);
      }
      return { ...prev, customRecipes: existing };
    });

    setExpandedRecipeKey(modelKey);
    setEditingRecipe(null);
  }

  function removeCustomRecipe(modelKey: string) {
    if (!confirm("¿Quitar tu versión personalizada de este conjunto?")) return;
    setState((prev) => ({
      ...prev,
      customRecipes: (prev.customRecipes ?? []).filter(
        (r) => r.modelKey.toUpperCase() !== modelKey.toUpperCase()
      ),
    }));
  }

  return (
    <div className="space-y-4">
      {/* 1. BARRA SUPERIOR VIVA: DINERO HOY + MÁQUINA + BOTÓN REPORTE */}
      <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-slate-950 to-cyan-950/40 p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h2 className="text-lg font-extrabold text-slate-100">
                🤖 {persona.assistantName} · Cuaderno IA
              </h2>
              <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                Voz + Foto + SAM
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Operario: <strong className="text-slate-200">{persona.operatorName}</strong> · Horario {persona.morningStart}–{persona.lunchStart} / {persona.lunchEnd}–{persona.afternoonEnd} (almuerzo descontado en SAM).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-cyan-500"
              title="Editar nombre del operario, nombre de tu aliada IA y horario de almuerzo"
            >
              👤 {persona.operatorName}
            </button>
            <select
              value={state.primaryMachine}
              onChange={(e) => updateMachine(e.target.value)}
              aria-label="Mi máquina principal"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-cyan-300 focus:border-cyan-500 focus:outline-none"
            >
              {MACHINES.map((m) => (
                <option key={m} value={m}>
                  ⚙️ {m}
                </option>
              ))}
            </select>

            <VideoGuideButton guideId="cuaderno_ia" variant="compact" label="🎬 Guía" />

            <button
              type="button"
              onClick={() => setShowRecipesModal(true)}
              className="rounded-xl border border-cyan-500/40 bg-cyan-950/60 px-3 py-1.5 text-xs font-extrabold text-cyan-200 transition hover:bg-cyan-900"
              title="Ver y alimentar tu lista personal de precios por conjunto"
            >
              📚 Conjuntos ({mergedRecipes.length})
            </button>

            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-500"
            >
              📊 Reporte ({summary.dayOps.length})
            </button>
          </div>
        </div>

        {/* Métricas exactas del día (hora Colombia) */}
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Ganado hoy ({todayDate.slice(5)})
            </p>
            <p className="text-xl font-black text-emerald-400 sm:text-2xl">
              {formatCop(summary.totalEarnedCop)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Operaciones hoy
            </p>
            <p className="text-xl font-black text-cyan-300 sm:text-2xl">
              {summary.dayOps.length}{" "}
              <span className="text-xs font-normal text-slate-400">({summary.totalProcessUnits} uds)</span>
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Por completar
            </p>
            <p
              className={`text-sm font-extrabold sm:text-base mt-1 ${
                summary.pendingRateOps.length > 0 || summary.unconfirmedLots.length > 0
                  ? "text-amber-300"
                  : "text-emerald-300"
              }`}
            >
              {summary.pendingRateOps.length > 0
                ? `⏳ ${summary.pendingRateOps.length} tarifa(s)`
                : summary.unconfirmedLots.length > 0
                  ? `🔢 ${summary.unconfirmedLots.length} cant.`
                  : "✅ Al día"}
            </p>
          </div>
        </div>

        {/* Solicitudes de rectificación pendientes (Modo Taller Satélite Afiliado) */}
        {(state.rectificationRequests ?? []).filter((r) => r.status === "pending").length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 space-y-1.5">
            <p className="text-[11px] font-bold text-amber-300">
              ⏳ {(state.rectificationRequests ?? []).filter((r) => r.status === "pending").length}{" "}
              rectificación(es) PENDIENTE(S) de aprobación del dueño de tu taller satélite:
            </p>
            {(state.rectificationRequests ?? [])
              .filter((r) => r.status === "pending")
              .slice(0, 4)
              .map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-amber-500/20 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-amber-100/90"
                >
                  <span className="font-bold">
                    {r.changeType === "delete"
                      ? `Eliminar ${r.processName} (${r.previousUnits} uds · ${formatCop(r.previousTotalCop)})`
                      : r.changeType === "update_units"
                        ? `Corregir ${r.processName}: ${r.previousUnits} → ${r.proposedUnits} uds`
                        : `Corregir tarifa ${r.processName}: ${formatCop(r.previousRateCop ?? 0)} → ${formatCop(r.proposedRateCop ?? 0)}`}
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    {r.lotName} · Motivo: {r.reason}
                  </span>
                </div>
              ))}
          </div>
        )}

        {/* Cronómetros automáticos en curso (trazabilidad inicio → fin) */}
        {activeTimers.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              ⏱️ En curso (cronometrando automáticamente):
            </p>
            <div className="flex flex-wrap gap-2">
              {activeTimers.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-100"
                >
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-bold">{t.processName}</span>
                  <span className="text-[11px] text-emerald-300/90">
                    · {t.lotName} · inició {t.startedTimeLabel}
                  </span>
                  <button
                    type="button"
                    title="Cancelar cronómetro"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        activeTimers: (prev.activeTimers ?? []).filter((x) => x.id !== t.id),
                      }))
                    }
                    className="ml-1 text-[10px] text-slate-400 hover:text-red-300"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pastillas de Bultos Activos (toca para inspeccionar / cambiar estado) */}
        {state.lots.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              📦 Mis bultos en seguimiento (toca uno para ver detalle):
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {state.lots.slice(0, 12).map((lot) => {
                const badgeCls =
                  lot.status === "terminado"
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                    : lot.status === "en_otra_maquina"
                      ? "border-amber-500/50 bg-amber-950/40 text-amber-200"
                      : "border-cyan-500/50 bg-cyan-950/50 text-cyan-100";
                const dot =
                  lot.status === "terminado" ? "✅" : lot.status === "en_otra_maquina" ? "⏳" : "🧵";
                return (
                  <button
                    key={lot.id}
                    type="button"
                    onClick={() => setSelectedLotId(lot.id)}
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-left text-xs transition hover:brightness-110 ${badgeCls}`}
                  >
                    <p className="font-bold">
                      {dot} {lot.name}
                    </p>
                    <p className="text-[10px] opacity-80">
                      {lot.quantity ? `${lot.quantity} uds${lot.quantityConfirmed ? " ✓" : "?"}` : "Cant. ?"} ·{" "}
                      {lot.currentStation}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. FLUJO DE CHAT CONVERSACIONAL */}
      <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-950/90 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/70 px-4 py-2.5 text-xs">
          <span className="font-semibold text-slate-300">
            💬 Memoria contextual activa · {state.primaryMachine}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => sendToAssistant({ requestReport: true })}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              🧾 Revisar faltantes y cerrar día
            </button>
            {state.messages.length > 0 && (
              <button
                type="button"
                onClick={resetChatToday}
                className="text-[11px] text-slate-500 hover:text-slate-300"
                title="Limpiar historial visual del chat"
              >
                Limpiar chat
              </button>
            )}
          </div>
        </div>

        {/* Mensajes */}
        <div className="h-[420px] space-y-3 overflow-y-auto p-4 sm:h-[470px]">
          {state.messages.length === 0 && (
            <div className="space-y-3 rounded-2xl border border-cyan-500/20 bg-slate-900/60 p-4 text-xs text-slate-300">
              <p className="font-bold text-cyan-300">
                👋 ¡Hola, {persona.operatorName}! Soy {persona.assistantName}, tu Cuaderno de Campo personal.
              </p>
              <p className="leading-relaxed text-slate-400">
                Tu memoria es 100% individual para tu cuenta. Elige tu máquina principal o toca el micrófono 🎙️ para empezar:
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {MACHINES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateMachine(m)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      state.primaryMachine === m
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    ⚙️ {m}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/60"
                >
                  ✏️ Mi horario y nombre
                </button>
                <VideoGuideButton
                  guideId="cuaderno_ia"
                  variant="compact"
                  label="🎬 Ver cómo usar este chat (1 min)"
                />
              </div>
              <ul className="space-y-1 text-[11.5px] text-slate-300">
                <li>• <em>«Me llegó un bulto de pantalón crepé negro, 24 unidades»</em></li>
                <li>• <em>«Ya cerré costados a los 24 a 350 pesos»</em></li>
                <li>• <em>«Guarda el conjunto Verano: blusa 1.000 y pantalón 1.500»</em></li>
              </ul>
            </div>
          )}

          {state.messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] space-y-2 rounded-2xl px-3.5 py-2.5 text-sm shadow-md sm:max-w-[78%] ${
                    isUser
                      ? "rounded-br-sm bg-cyan-600 text-white"
                      : "rounded-bl-sm border border-slate-800 bg-slate-900 text-slate-100"
                  }`}
                >
                  {msg.image && (
                    <img
                      src={msg.image}
                      alt="Foto del bulto"
                      className="max-h-48 w-auto rounded-xl border border-white/15 object-cover"
                    />
                  )}
                  {msg.hasAudio && (
                    <span className="inline-block rounded-md bg-black/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                      🎙️ Nota de voz transcrita
                    </span>
                  )}
                  <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                    {renderInlineMarkdown(msg.text)}
                  </p>

                  {/* Tarjetas estructuradas confirmadas por código exacto */}
                  {!isUser && msg.appliedActions && msg.appliedActions.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {msg.appliedActions.map((act, idx) => (
                        <div
                          key={`${msg.id}_act_${idx}`}
                          className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3 py-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-emerald-300">{act.label}</p>
                              <p className="text-[11px] text-slate-300">{act.detail}</p>
                              {act.warning && (
                                <p className="mt-0.5 text-[11px] font-semibold text-amber-300">
                                  ⚠️ {act.warning}
                                </p>
                              )}
                            </div>
                            {act.operationId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const op = state.operations.find((o) => o.id === act.operationId);
                                  if (!op) return;
                                  const rateInput = prompt(
                                    `Tarifa por pieza (COP) para «${op.processName}» (${op.units} uds):`,
                                    op.rateCop ? String(op.rateCop) : ""
                                  );
                                  if (rateInput !== null && rateInput.trim() !== "") {
                                    const parsed = parseInt(rateInput.replace(/[^0-9]/g, ""), 10);
                                    if (parsed > 0) updateOperationInline(op.id, { rateCop: parsed });
                                  }
                                }}
                                className="shrink-0 rounded-lg border border-cyan-500/40 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-cyan-950"
                                title="Editar tarifa rápidamente"
                              >
                                ✏️ Tarifa
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isUser && msg.missingDataHints && msg.missingDataHints.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {msg.missingDataHints.map((hint, i) => (
                        <span
                          key={i}
                          className="rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-0.5 text-[10px] font-medium text-amber-200"
                        >
                          ⏳ {hint}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className={`text-right text-[10px] ${isUser ? "text-cyan-100/80" : "text-slate-500"}`}>
                    {msg.timeLabel}
                  </p>
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs text-cyan-300 animate-pulse">
                🤖 Escuchando y anotando en tu cuaderno...
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Atajos rápidos de 1 toque */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800/70 bg-slate-900/50 px-3 py-2">
          {[
            { label: "📦 Llegó bulto", fill: "Me acaba de llegar un bulto de " },
            { label: "🧵 Terminé proceso", fill: "Ya terminé el proceso de " },
            { label: "➡️ Al planero", fill: "Se lo pasé al planero el bulto " },
            { label: "↩️ Volvió bulto", fill: "Ya volvió del planero el bulto " },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => setInputText(chip.fill)}
              className="shrink-0 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-[11px] font-semibold text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {errorBanner && (
          <div className="flex items-center justify-between gap-2 border-t border-red-500/30 bg-red-950/50 px-4 py-2 text-xs text-red-200">
            <span>⚠️ {errorBanner}</span>
            {lastFailedText && !sending && (
              <button
                type="button"
                onClick={() => {
                  const retryTxt = lastFailedText;
                  setLastFailedText(null);
                  setErrorBanner(null);
                  void sendToAssistant({ text: retryTxt });
                }}
                className="shrink-0 rounded-lg border border-red-400/50 bg-red-900/70 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-800"
              >
                ↻ Reintentar
              </button>
            )}
          </div>
        )}

        {/* Vista previa de foto adjunta antes de enviar */}
        {pendingPhoto && (
          <div className="flex items-center gap-3 border-t border-slate-800 bg-slate-900/80 px-4 py-2">
            <img
              src={pendingPhoto.dataUrl}
              alt="Foto lista"
              className="h-12 w-12 rounded-lg border border-cyan-500/40 object-cover"
            />
            <div className="flex-1 text-xs text-slate-300">
              <p className="font-bold text-cyan-300">Foto lista para analizar</p>
              <p className="text-[11px] text-slate-400">
                Envíala sola, con texto o con una nota de voz.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPendingPhoto(null)}
              className="rounded-lg border border-red-500/40 px-2 py-1 text-xs font-bold text-red-300 hover:bg-red-950"
            >
              Quitar
            </button>
          </div>
        )}

        {/* 3. BARRA INFERIOR TÁCTIL (CÁMARA + TEXTO + MICRÓFONO GIGANTE) */}
        <div className="flex items-center gap-2 border-t border-slate-800 bg-slate-900 p-3">
          <label
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-lg text-slate-300 transition hover:border-cyan-500 hover:text-cyan-300"
            title="Tomar o adjuntar foto del bulto o prenda"
          >
            📷
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoPick}
              className="hidden"
            />
          </label>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendToAssistant({});
              }
            }}
            disabled={sending || recording}
            placeholder={
              recording
                ? `🎙️ Grabando (${recSeconds}s)...`
                : "Escribe o usa 🎙️..."
            }
            className="h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none disabled:opacity-60"
          />

          {inputText.trim() || pendingPhoto ? (
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendToAssistant({})}
              className="flex h-11 shrink-0 items-center justify-center rounded-xl bg-cyan-600 px-3.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-cyan-500 disabled:opacity-50"
            >
              ➤
            </button>
          ) : (
            <button
              type="button"
              disabled={sending}
              onClick={() => void toggleVoiceRecording()}
              className={`flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl px-3.5 text-sm font-extrabold text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
                recording
                  ? "bg-red-600 animate-pulse hover:bg-red-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
              }`}
              title={recording ? "Toca para detener y enviar nota de voz" : "Toca para grabar nota de voz"}
            >
              <span>{recording ? `⏹️ ${recSeconds}s` : "🎙️ Voz"}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. MODAL DETALLE DE BULTO SELECCIONADO */}
      {selectedLot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-100">📦 {selectedLot.name}</h3>
                <p className="text-xs text-slate-400">
                  Talla: <strong className="text-slate-200">{selectedLot.size}</strong> · Color:{" "}
                  <strong className="text-slate-200">{selectedLot.color}</strong> · Tela:{" "}
                  <strong className="text-slate-200">{selectedLot.fabric}</strong>
                </p>
                <p className="mt-1 text-xs text-cyan-300">
                  Cantidad:{" "}
                  <strong>
                    {selectedLot.quantity
                      ? `${selectedLot.quantity} uds (${selectedLot.quantityConfirmed ? "confirmada" : "estimada"})`
                      : "Pendiente por contar"}
                  </strong>{" "}
                  · Estación actual: <strong>{selectedLot.currentStation}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLotId(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {selectedLot.photo && (
              <img
                src={selectedLot.photo}
                alt={selectedLot.name}
                className="max-h-44 w-full rounded-xl border border-slate-800 object-cover"
              />
            )}

            {/* Cambio rápido de ubicación del bulto */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => updateLotStatus(selectedLot.id, "en_mi_mesa", state.primaryMachine)}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  selectedLot.status === "en_mi_mesa"
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                🧵 En mi mesa
              </button>
              <button
                type="button"
                onClick={() => updateLotStatus(selectedLot.id, "en_otra_maquina", "Mesa del planero")}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  selectedLot.status === "en_otra_maquina"
                    ? "border-amber-400 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                ⏳ En planero
              </button>
              <button
                type="button"
                onClick={() => updateLotStatus(selectedLot.id, "terminado", "Entregado")}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  selectedLot.status === "terminado"
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                ✅ Terminado
              </button>
            </div>

            {/* Operaciones registradas en este bulto */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Procesos registrados en este bulto
              </h4>
              {state.operations.filter((o) => o.lotId === selectedLot.id).length === 0 ? (
                <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-500">
                  Aún no has registrado procesos en este bulto. Avísame en el chat cuando termines el primero.
                </p>
              ) : (
                state.operations
                  .filter((o) => o.lotId === selectedLot.id)
                  .map((op) => (
                    <div
                      key={op.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-100">
                          {op.processName} <span className="text-cyan-400">({op.machine})</span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {op.date} · {op.timeLabel} · {op.units} uds ×{" "}
                          {op.rateCop ? formatCop(op.rateCop) : "Tarifa pendiente"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-extrabold ${
                            op.rateCop ? "text-emerald-400" : "text-amber-300"
                          }`}
                        >
                          {op.rateCop ? formatCop(op.totalCop) : "⏳"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const val = prompt("Tarifa por pieza (COP):", op.rateCop ? String(op.rateCop) : "");
                            if (val !== null && val.trim() !== "") {
                              const parsed = parseInt(val.replace(/[^0-9]/g, ""), 10);
                              if (parsed > 0) updateOperationInline(op.id, { rateCop: parsed });
                            }
                          }}
                          className="rounded-lg border border-cyan-500/40 px-2 py-0.5 text-[10px] font-bold text-cyan-300"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteOperation(op.id)}
                          className="rounded-lg border border-red-500/40 px-2 py-0.5 text-[10px] font-bold text-red-300"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL REPORTE DEL DÍA Y CUENTA DE COBRO WHATSAPP */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-emerald-500/40 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-100">
                  📊{" "}
                  {reportMode === "day"
                    ? `Reporte del Día (${reportSummary.startDate})`
                    : reportMode === "week"
                      ? `Consolidado Semanal`
                      : `Consolidado Quincenal`}
                </h3>
                <p className="text-xs text-slate-400">
                  {reportSummary.label} · Máquina: {state.primaryMachine}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Selector de Período: Día / Semana / Quincena */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1">
              {(
                [
                  { id: "day", label: "📅 Día" },
                  { id: "week", label: "📆 Semana" },
                  { id: "fortnight", label: "🗓️ Quincena" },
                ] as Array<{ id: ReportPeriodMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setReportMode(m.id)}
                  className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                    reportMode === m.id
                      ? "bg-emerald-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {summary.availableDates.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {summary.availableDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setReportDate(d)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      reportDate === d
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    {d === todayDate ? `Hoy (${d})` : d}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4">
              <div>
                <p className="text-xs text-emerald-200/80">
                  {reportMode === "week"
                    ? "Total de la semana"
                    : reportMode === "fortnight"
                      ? "Total de la quincena"
                      : "Total del día"}
                </p>
                <p className="text-2xl font-black text-emerald-400">{formatCop(reportSummary.totalEarnedCop)}</p>
                {reportMode !== "day" && (
                  <p className="text-[11px] text-emerald-200/70 mt-0.5">
                    {reportSummary.daysWorked} día(s) con actividad
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-cyan-200/80">Procesos / Unidades</p>
                <p className="text-2xl font-black text-cyan-300">
                  {reportSummary.dayOps.length}{" "}
                  <span className="text-xs font-normal text-slate-300">({reportSummary.totalProcessUnits} uds)</span>
                </p>
              </div>
              {reportSummary.totalTrackedMinutes > 0 && (
                <div className="col-span-2 border-t border-emerald-500/20 pt-2 text-xs text-emerald-200">
                  ⏱️ Tiempo cronometrado: <strong>{reportSummary.totalTrackedMinutes} min</strong>
                  {reportSummary.avgMinutesPerUnit ? (
                    <> · Ritmo real: <strong>{reportSummary.avgMinutesPerUnit} min/ud</strong></>
                  ) : null}
                </div>
              )}
            </div>

            {reportMode !== "day" && reportSummary.byDate.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  📆 Desglose diario del período
                </p>
                {reportSummary.byDate.map((d) => (
                  <div key={d.date} className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      {d.date} · <span className="text-slate-500">{d.opCount} ops ({d.units} uds)</span>
                    </span>
                    <span className="font-bold text-emerald-300">{formatCop(d.totalCop)}</span>
                  </div>
                ))}
              </div>
            )}

            {reportSummary.pendingRateOps.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs">
                <p className="font-bold text-amber-300">
                  ⚠️ Faltan {reportSummary.pendingRateOps.length} tarifa(s) para completar tu cuenta:
                </p>
                {reportSummary.pendingRateOps.map((op) => (
                  <div key={op.id} className="flex items-center justify-between gap-2">
                    <span className="text-amber-100">
                      • {op.lotName} — {op.processName} ({op.units} uds)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const val = prompt(`¿Cuánto pagan por «${op.processName}» (${op.lotName})?`, "");
                        if (val !== null && val.trim() !== "") {
                          const parsed = parseInt(val.replace(/[^0-9]/g, ""), 10);
                          if (parsed > 0) updateOperationInline(op.id, { rateCop: parsed });
                        }
                      }}
                      className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                    >
                      Poner tarifa
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {reportSummary.groupedByLot.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Aún no hay operaciones registradas el {reportDate}. Cuéntame en el chat qué estás cosiendo.
                </p>
              ) : (
                reportSummary.groupedByLot.map((group) => (
                  <div
                    key={group.lotId}
                    className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-cyan-300">📦 {group.lotName}</p>
                      <span className="font-extrabold text-emerald-400">
                        {formatCop(group.subtotalCop)}
                      </span>
                    </div>
                    {group.lot && (
                      <p className="text-[11px] text-slate-500">
                        {group.lot.size} · {group.lot.color} · {group.lot.fabric}
                        {group.lot.quantity ? ` · ${group.lot.quantity} uds` : ""}
                      </p>
                    )}
                    {group.ops.map((op) => (
                      <div key={op.id} className="flex items-center justify-between gap-2 text-[11.5px] text-slate-300">
                        <span>
                          • {op.processName} ({op.machine}) × {op.units}
                          {op.durationMinutes ? (
                            <span className="ml-1 text-[10px] text-cyan-400">
                              · ⏱️ {op.durationMinutes}m{op.minutesPerUnit ? ` (${op.minutesPerUnit}m/u)` : ""}
                            </span>
                          ) : null}
                        </span>
                        <span className={op.rateCop ? "text-emerald-300 font-semibold" : "text-amber-300"}>
                          {op.rateCop ? `${formatCop(op.rateCop)} = ${formatCop(op.totalCop)}` : "Pendiente"}
                        </span>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(buildWhatsAppReportText())}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full rounded-xl bg-emerald-600 py-3 text-center text-xs font-black text-white shadow-lg hover:bg-emerald-500"
              >
                📲 Enviar Reporte / Cuenta por WhatsApp
              </a>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(buildWhatsAppReportText());
                    setCopiedReport(true);
                    setTimeout(() => setCopiedReport(false), 2000);
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-950 py-2 text-xs font-bold text-slate-200 hover:border-cyan-500"
                >
                  {copiedReport ? "✅ ¡Copiado!" : "📋 Copiar reporte"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReportModal(false);
                    void sendToAssistant({ requestReport: true });
                  }}
                  className="rounded-xl border border-cyan-500/40 bg-cyan-950/60 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-900"
                >
                  🤖 Revisar con la IA
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(buildFullChatTranscriptText());
                  setCopiedHistory(true);
                  setTimeout(() => setCopiedHistory(false), 2500);
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 text-xs font-bold text-slate-300 hover:border-emerald-500 hover:text-emerald-300"
              >
                {copiedHistory
                  ? "✅ ¡Historial completo del chat copiado!"
                  : "💬 Copiar historial completo del chat y notas"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 6. MODAL PERFIL DE OPERARIO, ALIADA IA Y HORARIO LABORAL */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-cyan-500/40 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-100">
                  👤 Ficha Personal y Horario SAM
                </h3>
                <p className="text-xs text-slate-400">
                  Personaliza tu nombre, tu aliada contadora y tu pausa de almuerzo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Tu nombre (Operario)</span>
                <input
                  type="text"
                  value={persona.operatorName}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, operatorName: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Nombre de tu IA</span>
                <input
                  type="text"
                  value={persona.assistantName}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, assistantName: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Inicio mañana</span>
                <input
                  type="time"
                  value={persona.morningStart}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, morningStart: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Fin tarde</span>
                <input
                  type="time"
                  value={persona.afternoonEnd}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, afternoonEnd: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-emerald-300">Inicio almuerzo</span>
                <input
                  type="time"
                  value={persona.lunchStart}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, lunchStart: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-emerald-500/40 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-emerald-300">Fin almuerzo</span>
                <input
                  type="time"
                  value={persona.lunchEnd}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, lunchEnd: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-emerald-500/40 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="font-bold text-cyan-300">
                  🌐 Zona horaria (activa: {effectiveTimeZone})
                </span>
                <select
                  value={persona.timeZone || ""}
                  onChange={(e) => {
                    const nextTz = e.target.value || undefined;
                    setState((prev) => ({
                      ...prev,
                      profile: { ...persona, timeZone: nextTz },
                    }));
                    const resolved = resolveEffectiveTimeZone(nextTz, deviceTimeZone);
                    setReportDate(getLocalDateStr(new Date(), resolved));
                  }}
                  className="w-full rounded-xl border border-cyan-500/40 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  {LATAM_TIMEZONE_OPTIONS.map((opt) => (
                    <option key={opt.value || "auto"} value={opt.value}>
                      {opt.value === ""
                        ? `🌐 Automática del dispositivo (${deviceTimeZone})`
                        : opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {(state.customRecipes?.length ?? 0) > 0 && (
              <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <p className="font-bold text-cyan-300">
                  📚 Recetas personalizadas aprendidas ({state.customRecipes?.length}):
                </p>
                {state.customRecipes?.map((r) => (
                  <p key={r.modelKey} className="text-[11px] text-slate-300">
                    • <strong>{r.displayName}</strong> ({r.operations.length} ops ·{" "}
                    {formatCop(r.operations.reduce((a, o) => a + o.rateCop, 0))}/ud)
                  </p>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowProfileModal(false)}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-500"
            >
              ✅ Guardar y cerrar
            </button>
          </div>
        </div>
      )}

      {/* 7. MODAL TARIFARIO POR CONJUNTO (BASE ABBIE + EXPERIENCIA PERSONAL) */}
      {showRecipesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-cyan-500/40 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-100">
                  📚 Precios por Conjunto ({mergedRecipes.length})
                </h3>
                <p className="text-xs text-slate-400">
                  {includeAbbieCatalog
                    ? `Base ABBIE + tu experiencia personal en ${state.primaryMachine}.`
                    : `Tu tarifario personal de prendas y conjuntos en ${state.primaryMachine}.`}{" "}
                  Se sincroniza con la nube y alimenta a {persona.assistantName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRecipe(null);
                  setShowRecipesModal(false);
                }}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {editingRecipe ? (
              <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-extrabold text-cyan-300">
                    {editingRecipe.modelKey ? `✏️ Editar ${editingRecipe.displayName}` : "➕ Nuevo conjunto personal"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingRecipe(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-300">Nombre del conjunto</span>
                    <input
                      type="text"
                      placeholder="Ej. PAULINA BENGALINA"
                      value={editingRecipe.displayName}
                      onChange={(e) =>
                        setEditingRecipe((prev) => (prev ? { ...prev, displayName: e.target.value } : null))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-cyan-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-300">Tela</span>
                    <input
                      type="text"
                      placeholder="Ej. Crepé / Burda"
                      value={editingRecipe.fabric}
                      onChange={(e) =>
                        setEditingRecipe((prev) => (prev ? { ...prev, fabric: e.target.value } : null))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-cyan-500 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Operaciones y tarifas (COP/ud)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingRecipe((prev) =>
                          prev
                            ? {
                                ...prev,
                                operations: [
                                  ...prev.operations,
                                  { operationName: "", part: "pantalón", rateCop: "" },
                                ],
                              }
                            : null
                        )
                      }
                      className="rounded-lg border border-cyan-500/40 px-2 py-0.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-950"
                    >
                      + Operación
                    </button>
                  </div>

                  {editingRecipe.operations.map((op, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5">
                      <select
                        value={op.part}
                        onChange={(e) =>
                          setEditingRecipe((prev) => {
                            if (!prev) return null;
                            const nextOps = [...prev.operations];
                            nextOps[idx] = { ...nextOps[idx], part: e.target.value };
                            return { ...prev, operations: nextOps };
                          })
                        }
                        className="col-span-3 rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-[11px] text-cyan-200"
                      >
                        <option value="blusa">Blusa</option>
                        <option value="pantalón">Pantalón</option>
                        <option value="chaqueta">Chaqueta</option>
                        <option value="chaleco">Chaleco</option>
                        <option value="camisa">Camisa</option>
                        <option value="enterizo">Enterizo</option>
                        <option value="conjunto">Conjunto</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Nombre operación"
                        value={op.operationName}
                        onChange={(e) =>
                          setEditingRecipe((prev) => {
                            if (!prev) return null;
                            const nextOps = [...prev.operations];
                            nextOps[idx] = { ...nextOps[idx], operationName: e.target.value };
                            return { ...prev, operations: nextOps };
                          })
                        }
                        className="col-span-5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-100"
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="$ COP"
                        value={op.rateCop}
                        onChange={(e) =>
                          setEditingRecipe((prev) => {
                            if (!prev) return null;
                            const nextOps = [...prev.operations];
                            nextOps[idx] = { ...nextOps[idx], rateCop: e.target.value };
                            return { ...prev, operations: nextOps };
                          })
                        }
                        className="col-span-3 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-emerald-300"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecipe((prev) => {
                            if (!prev || prev.operations.length <= 1) return prev;
                            return {
                              ...prev,
                              operations: prev.operations.filter((_, i) => i !== idx),
                            };
                          })
                        }
                        className="col-span-1 rounded-lg border border-red-500/30 text-[11px] text-red-300 hover:bg-red-950"
                        title="Quitar fila"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="font-bold text-slate-300">Notas de taller (opcional)</span>
                  <input
                    type="text"
                    placeholder="Ej. Lleva ribete en cuello o doble delantero..."
                    value={editingRecipe.notes}
                    onChange={(e) =>
                      setEditingRecipe((prev) => (prev ? { ...prev, notes: e.target.value } : null))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>

                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2">
                  <span className="text-[11px] text-emerald-200">Total conjunto calculado:</span>
                  <span className="text-sm font-black text-emerald-400">
                    {formatCop(
                      editingRecipe.operations.reduce(
                        (acc, o) => acc + (parseInt(o.rateCop.replace(/[^0-9]/g, ""), 10) || 0),
                        0
                      )
                    )}
                    /ud
                  </span>
                </div>

                <button
                  type="button"
                  onClick={saveEditingRecipe}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-500"
                >
                  💾 Guardar en mi lista personal
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={startNewRecipeDraft}
                    className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-extrabold text-white shadow hover:bg-cyan-500"
                  >
                    ➕ Agregar conjunto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        formatRecipesSummaryText(
                          (state.customRecipes ?? []) as AbbieModelRecipe[],
                          state.primaryMachine,
                          includeAbbieCatalog
                        )
                      );
                      setCopiedRecipes(true);
                      setTimeout(() => setCopiedRecipes(false), 2000);
                    }}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-200 hover:border-cyan-500"
                  >
                    {copiedRecipes ? "✅ ¡Lista copiada!" : "📋 Copiar lista"}
                  </button>
                </div>

                <div className="space-y-2">
                  {mergedRecipes.length === 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-center text-xs text-slate-400">
                      Aún no tienes conjuntos guardados en tu tarifario personal. Toca{" "}
                      <strong className="text-cyan-300">➕ Agregar conjunto</strong> o díctaselo a{" "}
                      <strong className="text-slate-200">{persona.assistantName}</strong> en el chat para guardarlo para siempre.
                    </div>
                  )}
                  {mergedRecipes.map((recipe, idx) => {
                    const isExpanded = expandedRecipeKey === recipe.modelKey;
                    const isCustom = recipe.verifiedSource === "user_custom";
                    return (
                      <div
                        key={recipe.modelKey}
                        className="rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRecipeKey(isExpanded ? null : recipe.modelKey)
                          }
                          className="flex w-full items-start justify-between gap-2 text-left"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                                #{idx + 1}
                              </span>
                              <span className="font-extrabold text-slate-100">
                                {recipe.displayName}
                              </span>
                              {isCustom && (
                                <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                  ⭐ Personal
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {recipe.fabric} ·{" "}
                              {recipe.partTotals
                                .map(
                                  (p) =>
                                    `${p.part.charAt(0).toUpperCase() + p.part.slice(1)} ${formatCop(p.subtotalCop)}`
                                )
                                .join(" + ")}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-black text-emerald-400">
                              {formatCop(recipe.totalSetCop)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {recipe.operations.length} op(s) {isExpanded ? "▲" : "▼"}
                            </p>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-2.5 space-y-2 border-t border-slate-800/80 pt-2.5">
                            {recipe.operations.map((op, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between gap-2 text-[11px] text-slate-300"
                              >
                                <span>
                                  <span className="mr-1 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-cyan-300">
                                    {op.part}
                                  </span>
                                  {op.operationName}
                                </span>
                                <span className="shrink-0 font-bold text-emerald-300">
                                  {formatCop(op.rateCop)}
                                </span>
                              </div>
                            ))}
                            {recipe.notes && (
                              <p className="rounded-lg bg-slate-900/90 p-2 text-[11px] text-slate-400">
                                💡 {recipe.notes}
                              </p>
                            )}
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => startEditRecipeDraft(recipe)}
                                className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-900"
                              >
                                ✏️ Editar / Actualizar
                              </button>
                              {isCustom && (
                                <button
                                  type="button"
                                  onClick={() => removeCustomRecipe(recipe.modelKey)}
                                  className="rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-900/60"
                                >
                                  🗑️ Quitar personal
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-[11px] text-slate-400">
                  🎙️ Tip: También puedes dictarle al chat algo como <em>«Guarda el conjunto Paulina: blusa 900 y pantalón 1.550»</em> y {persona.assistantName} lo suma automáticamente aquí.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
