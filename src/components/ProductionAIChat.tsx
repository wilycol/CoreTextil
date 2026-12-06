"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ProductionChatAudience,
  ProductionChatMessage,
  ProductionSnapshot,
} from "@/lib/productionChat";
import { getSuggestedPrompts } from "@/lib/productionChat";

interface Props {
  audience: ProductionChatAudience;
  userName: string;
  initialOrgName: string;
}

const AUDIENCE_BADGE: Record<
  ProductionChatAudience,
  { label: string; subtitle: string; accentClass: string }
> = {
  brand: {
    label: "🏢 Asistente IA de Producción · Marca",
    subtitle:
      "Pregunta en lenguaje natural por tus órdenes de corte, avance por operación, cuellos de botella, talleres y liquidaciones.",
    accentClass: "border-cyan-500/40 bg-cyan-950/40 text-cyan-200",
  },
  satellite: {
    label: "🏭 Asistente IA de Producción · Taller Satélite",
    subtitle:
      "Consulta en vivo cuánto lleva producido y ganado cada operario hoy, el avance de tus cortes y atados, nómina y tickets.",
    accentClass: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  },
  factory: {
    label: "🏭 Asistente IA de Producción · Fábrica Integrada",
    subtitle:
      "Visión completa de tus órdenes de corte, avance de planta interna, producción por operario y nómina en tiempo real.",
    accentClass: "border-violet-500/40 bg-violet-950/40 text-violet-200",
  },
  superadmin: {
    label: "👑 Asistente IA de Producción · Vista Global",
    subtitle:
      "Monitoreo en vivo de cortes, talleres, operarios, cuellos de botella y liquidaciones en toda la plataforma.",
    accentClass: "border-amber-500/40 bg-amber-950/40 text-amber-200",
  },
};

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Bogota";
  } catch {
    return "America/Bogota";
  }
}

function formatCop(amount: number): string {
  return `$${Math.round(amount || 0).toLocaleString("es-CO")}`;
}

export default function ProductionAIChat({ audience, userName, initialOrgName }: Props) {
  const [snapshot, setSnapshot] = useState<ProductionSnapshot | null>(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(() =>
    getSuggestedPrompts(audience)
  );
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ProductionChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      text:
        audience === "brand"
          ? `¡Hola ${userName}! Soy tu Asistente IA de Producción para **${initialOrgName}**. Pregúntame por el avance de tus cortes, atados, cuellos de botella en talleres satélite, tickets de reposición o liquidaciones.`
          : audience === "satellite"
            ? `¡Hola ${userName}! Soy tu Asistente IA de Producción para **${initialOrgName}**. Pregúntame cuánto lleva producido y ganado cada operario hoy, cómo van los cortes activos, cuellos de botella o tu nómina acumulada.`
            : `¡Hola ${userName}! Soy tu Asistente IA de Producción para **${initialOrgName}**. Tengo en vivo tus órdenes de corte, avance de planta y producción de operarios. ¿Qué quieres revisar hoy?`,
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showLiveTables, setShowLiveTables] = useState(false);

  // Voice note recording
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSnapshot = useCallback(async () => {
    setLoadingSnapshot(true);
    setSnapshotError(null);
    try {
      const tz = encodeURIComponent(getBrowserTimeZone());
      const res = await fetch(`/api/v1/ai/production-chat?tz=${tz}`, {
        method: "GET",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "No se pudo cargar el estado en vivo de producción.");
      }
      setSnapshot(json.data.snapshot as ProductionSnapshot);
      if (Array.isArray(json.data.suggestedPrompts) && json.data.suggestedPrompts.length > 0) {
        setSuggestedPrompts(json.data.suggestedPrompts);
      }
    } catch (err: unknown) {
      setSnapshotError(err instanceof Error ? err.message : "Error cargando datos.");
    } finally {
      setLoadingSnapshot(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = useCallback(
    async (opts: { text?: string; audioBase64?: string; audioMimeType?: string }) => {
      const text = (opts.text ?? "").trim();
      if (!text && !opts.audioBase64) return;
      if (sending) return;

      setChatError(null);
      setSending(true);

      const userMsgId = `u-${Date.now()}`;
      const optimisticUserMsg: ProductionChatMessage = {
        id: userMsgId,
        role: "user",
        text: text || "🎙️ Nota de voz enviada...",
        createdAt: new Date().toISOString(),
      };

      const historyPayload = messages.slice(-8);
      setMessages((prev) => [...prev, optimisticUserMsg]);
      if (text) setInput("");

      try {
        const res = await fetch("/api/v1/ai/production-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            audioBase64: opts.audioBase64,
            audioMimeType: opts.audioMimeType,
            timeZone: getBrowserTimeZone(),
            history: historyPayload,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || "No se pudo obtener respuesta del asistente.");
        }

        const replyText: string = json.data.reply || "Sin respuesta.";
        const transcript: string | null = json.data.transcript || null;
        if (json.data.snapshot) {
          setSnapshot(json.data.snapshot as ProductionSnapshot);
        }

        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === userMsgId && transcript ? { ...m, text: `🎙️ ${transcript}` } : m
          );
          return [
            ...updated,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: replyText,
              createdAt: new Date().toISOString(),
            },
          ];
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Error de conexión.";
        setChatError(msg);
      } finally {
        setSending(false);
      }
    },
    [messages, sending]
  );

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setChatError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const mr = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          if (dataUrl) {
            void sendMessage({ audioBase64: dataUrl, audioMimeType: mimeType });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setChatError("No se pudo acceder al micrófono. Verifica los permisos del navegador.");
    }
  };

  const badge = AUDIENCE_BADGE[audience];
  const s = snapshot?.summary;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="space-y-1.5">
          <span
            className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${badge.accentClass}`}
          >
            {badge.label}
          </span>
          <h1 className="text-2xl font-bold text-slate-100">
            {snapshot?.organizationName || initialOrgName}
          </h1>
          <p className="max-w-2xl text-sm text-slate-400">{badge.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLiveTables((v) => !v)}
            className="rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500 hover:text-cyan-200"
          >
            {showLiveTables ? "Ocultar datos en vivo" : "📊 Ver datos en vivo"}
          </button>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loadingSnapshot}
            className="rounded-xl border border-cyan-500/40 bg-cyan-950/50 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-900/60 disabled:opacity-50"
          >
            {loadingSnapshot ? "Actualizando..." : "↻ Actualizar"}
          </button>
        </div>
      </div>

      {/* KPIs en vivo */}
      {snapshotError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          ⚠️ {snapshotError}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="text-xs text-slate-400">Cortes activos</p>
          <p className="mt-1 text-2xl font-bold text-cyan-300">
            {s ? `${s.activeOrders} / ${s.totalOrders}` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {s ? `${s.totalUnitsInActiveOrders} prendas en curso` : "Cargando..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="text-xs text-slate-400">Avance promedio</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">
            {s ? `${s.avgActiveProgressPct}%` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Calculado por operación real</p>
        </div>

        {audience === "brand" ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <p className="text-xs text-slate-400">Saldo por liquidar</p>
            <p className="mt-1 text-xl font-bold text-slate-100">
              {s ? formatCop(s.totalPendingOrderValueCop) : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {s ? `Liquidado: ${formatCop(s.totalLiquidatedCop)}` : "COP"}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <p className="text-xs text-slate-400">Operarios hoy</p>
            <p className="mt-1 text-xl font-bold text-amber-300">
              {s ? `${s.operatorUnitsToday} ops` : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {s ? `${formatCop(s.operatorEarnedTodayCop)} COP (${s.totalOperators} op.)` : "Cargando..."}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="text-xs text-slate-400">Tickets abiertos</p>
          <p
            className={`mt-1 text-2xl font-bold ${
              s && s.openTicketsCount > 0 ? "text-amber-300" : "text-slate-200"
            }`}
          >
            {s ? s.openTicketsCount : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Faltantes / novedades</p>
        </div>
      </div>

      {/* Drawer opcional con tablas en vivo */}
      {showLiveTables && snapshot && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
          <div>
            <h2 className="text-sm font-semibold text-cyan-300">
              ✂️ Órdenes de corte en vivo ({snapshot.orders.length})
            </h2>
            {snapshot.orders.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No hay órdenes registradas todavía.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Orden</th>
                      <th className="py-2 pr-3">Prenda</th>
                      <th className="py-2 pr-3">Taller</th>
                      <th className="py-2 pr-3">Unidades</th>
                      <th className="py-2 pr-3">Avance</th>
                      <th className="py-2">Cuello de botella</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-200">
                    {snapshot.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 pr-3 font-mono text-cyan-300">{o.orderNumber}</td>
                        <td className="py-2 pr-3">{o.garmentName}</td>
                        <td className="py-2 pr-3 text-slate-400">{o.satelliteName}</td>
                        <td className="py-2 pr-3">
                          {o.totalUnits} uds ({o.bundleCount} atados)
                        </td>
                        <td className="py-2 pr-3 font-semibold text-emerald-300">
                          {o.progressPct}%
                        </td>
                        <td className="py-2 text-amber-300">
                          {o.bottleneckOperation
                            ? `${o.bottleneckOperation} (-${o.bottleneckRemainingUnits})`
                            : "Al día"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {audience !== "brand" && (
            <div>
              <h2 className="text-sm font-semibold text-emerald-300">
                👷 Producción por operario ({snapshot.operators.length})
              </h2>
              {snapshot.operators.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No hay operarios vinculados ni marcaciones aún.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Operario</th>
                        <th className="py-2 pr-3">Hoy (ops)</th>
                        <th className="py-2 pr-3">Ganado hoy</th>
                        <th className="py-2 pr-3">Acumulado (ops)</th>
                        <th className="py-2">Ganado total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-200">
                      {snapshot.operators.map((op) => (
                        <tr key={op.operatorId}>
                          <td className="py-2 pr-3 font-medium">{op.operatorName}</td>
                          <td className="py-2 pr-3">{op.unitsToday}</td>
                          <td className="py-2 pr-3 text-emerald-300">
                            {formatCop(op.earnedTodayCop)}
                          </td>
                          <td className="py-2 pr-3">{op.unitsTotal}</td>
                          <td className="py-2 font-semibold text-cyan-300">
                            {formatCop(op.earnedTotalCop)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preguntas rápidas sugeridas */}
      <div className="flex flex-wrap gap-2">
        {suggestedPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => void sendMessage({ text: prompt })}
            className="rounded-full border border-slate-700/90 bg-slate-900/80 px-3.5 py-1.5 text-left text-xs text-slate-300 transition hover:border-cyan-500 hover:bg-slate-800 hover:text-cyan-200 disabled:opacity-50"
          >
            ✨ {prompt}
          </button>
        ))}
      </div>

      {/* Ventana de Chat */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-xl">
        <div className="max-h-[460px] min-h-[280px] space-y-3 overflow-y-auto p-4 sm:p-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                  m.role === "user"
                    ? "bg-cyan-600 text-white"
                    : "border border-slate-700/80 bg-slate-800/85 text-slate-100"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-700/80 bg-slate-800/70 px-4 py-3 text-sm text-cyan-300">
                Analizando producción en vivo...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {chatError && (
          <div className="border-t border-rose-500/30 bg-rose-950/40 px-4 py-2 text-xs text-rose-200">
            ⚠️ {chatError}
          </div>
        )}

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage({ text: input });
          }}
          className="flex items-center gap-2 border-t border-slate-800 bg-slate-950/70 p-3"
        >
          <button
            type="button"
            onClick={() => void toggleVoiceRecording()}
            disabled={sending}
            title={recording ? "Detener y enviar nota de voz" : "Preguntar por nota de voz"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-base transition ${
              recording
                ? "animate-pulse border-rose-500 bg-rose-600 text-white"
                : "border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500"
            }`}
          >
            {recording ? "⏹" : "🎙️"}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              audience === "brand"
                ? "Ej: ¿Cómo van mis cortes de camisas y pantalonetas?"
                : "Ej: ¿Cuánto lleva producido cada operario hoy?"
            }
            disabled={sending || recording}
            className="h-10 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={sending || recording || !input.trim()}
            className="h-10 shrink-0 rounded-xl bg-cyan-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
