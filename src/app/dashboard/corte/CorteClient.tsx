"use client";

import { useState } from "react";
import Link from "next/link";

export interface CorteBundleRow {
  id: string;
  bundle_code: string;
  size: string;
  color: string;
  units_count: number;
  component_label?: string | null;
  cut_confirmed_at?: string | null;
}

export interface CorteOrderItem {
  id: string;
  order_number: string;
  status: string;
  total_units: number;
  created_at: string;
  cut_confirmed_at?: string | null;
  cut_notes?: string | null;
  garmentName: string;
  garmentRef: string;
  parts: string[];
  bundles: CorteBundleRow[];
}

export default function CorteClient({
  initialOrders,
}: {
  initialOrders: CorteOrderItem[];
}) {
  const [orders, setOrders] = useState<CorteOrderItem[]>(initialOrders);
  const [filter, setFilter] = useState<"pending" | "confirmed" | "all">("pending");
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  async function handleConfirmCut(orderId: string) {
    setBusyId(orderId);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/corte/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          cutNotes: (notesDraft[orderId] ?? "").trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        const nowIso = json.data.cutConfirmedAt as string;
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: json.data.status || o.status,
                  cut_confirmed_at: nowIso,
                  cut_notes: (notesDraft[orderId] ?? "").trim() || o.cut_notes,
                  bundles: o.bundles.map((b) => ({ ...b, cut_confirmed_at: nowIso })),
                }
              : o
          )
        );
        setBanner(
          "✂️ ¡Corte confirmado! Gate 0 desbloqueado: los atados QR ya están habilitados para costura en planta y talleres satélite."
        );
      } else {
        setBanner(json?.error || "No se pudo confirmar el corte.");
      }
    } catch {
      setBanner("Error de red al confirmar el corte.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingCount = orders.filter((o) => !o.cut_confirmed_at).length;
  const confirmedCount = orders.filter((o) => Boolean(o.cut_confirmed_at)).length;

  const visible = orders.filter((o) => {
    if (filter === "pending") return !o.cut_confirmed_at;
    if (filter === "confirmed") return Boolean(o.cut_confirmed_at);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 p-5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
          ✂️ Estación de Mesa de Corte · Gate 0 & Trazabilidad Multi-QR
        </p>
        <h1 className="text-2xl font-extrabold text-white mt-1">
          Cola de Corte y Liberación de Atados QR
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Revisa la nomenclatura de piezas y la matriz talla × color × componente. Al pulsar{" "}
          <strong className="text-emerald-300">Confirmar Corte</strong>, se abre el Gate 0 y costura puede
          empezar a marcar producción.
        </p>
      </div>

      {banner && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-4 py-3 text-xs font-semibold text-cyan-200">
          {banner}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "pending", label: `✂️ Por cortar (${pendingCount})` },
            { id: "confirmed", label: `✅ Cortes liberados (${confirmedCount})` },
            { id: "all", label: `Todos (${orders.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
              filter === t.id
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          ✅ No hay órdenes en esta vista de Mesa de Corte.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((o) => {
            const isConfirmed = Boolean(o.cut_confirmed_at);
            const isBusy = busyId === o.id;
            return (
              <div
                key={o.id}
                className={`rounded-2xl border p-5 space-y-4 ${
                  isConfirmed
                    ? "border-emerald-500/35 bg-emerald-950/15"
                    : "border-amber-500/35 bg-slate-900/80"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-950 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-300 border border-slate-800">
                        {o.order_number}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          isConfirmed
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                        }`}
                      >
                        {isConfirmed ? "✅ Gate 0 Liberado" : "⏳ Pendiente de Corte"}
                      </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-white mt-1.5">
                      {o.garmentName}{" "}
                      <span className="text-xs font-mono text-slate-400">[{o.garmentRef}]</span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      Total unidades orden: <strong className="text-white">{o.total_units} uds</strong> ·{" "}
                      Tarjetones QR: <strong className="text-cyan-300">{o.bundles.length}</strong>
                    </p>
                  </div>

                  <Link
                    href={`/dashboard/ordenes/${o.id}`}
                    className="rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-900/60"
                  >
                    🖨️ Ver / Imprimir Tarjetones QR
                  </Link>
                </div>

                {/* Nomenclatura de piezas del ADN de prenda */}
                {o.parts.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <p className="text-[11px] font-bold text-slate-300 mb-1.5">
                      🧩 Nomenclatura de Piezas a Cortar (ADN de Prenda):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {o.parts.map((part, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
                        >
                          {part}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Matriz de Atados / Tarjetones QR por Componente */}
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Código QR</th>
                        <th className="px-3 py-2">Componente / Bolsa</th>
                        <th className="px-3 py-2">Talla</th>
                        <th className="px-3 py-2">Color</th>
                        <th className="px-3 py-2 text-right">Unidades</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-900/50">
                      {o.bundles.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2 font-mono text-cyan-300">{b.bundle_code}</td>
                          <td className="px-3 py-2 font-semibold text-amber-200">
                            {b.component_label || "Completo"}
                          </td>
                          <td className="px-3 py-2 font-bold text-white">{b.size}</td>
                          <td className="px-3 py-2 text-slate-300">{b.color}</td>
                          <td className="px-3 py-2 text-right font-extrabold text-emerald-300">
                            {b.units_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Confirmación de corte */}
                {!isConfirmed ? (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <input
                      type="text"
                      value={notesDraft[o.id] ?? ""}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [o.id]: e.target.value }))
                      }
                      placeholder="Novedad opcional de corte (ej. merma, retazo, cambio de tono)..."
                      className="flex-1 min-w-[220px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConfirmCut(o.id)}
                      className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {isBusy ? "Liberando corte..." : "✂️ Confirmar Corte y Liberar Atados QR"}
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-300/90">
                    ✅ Corte confirmado el{" "}
                    {new Date(o.cut_confirmed_at!).toLocaleString("es-CO", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                    {o.cut_notes ? ` · Nota: ${o.cut_notes}` : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
