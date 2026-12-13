"use client";

import { useEffect, useState } from "react";

export default function StrictWorkflowToggle() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/workflow/strict-mode", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.ok) return;
        setEnabled(Boolean(json.data.strictWorkflowEnabled));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setNote(null);
    try {
      const res = await fetch("/api/v1/workflow/strict-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strictWorkflowEnabled: next }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setEnabled(next);
        setNote(
          next
            ? "🔒 Modo Estricto ACTIVADO: ningún operario podrá marcar piezas antes de Confirmar Corte ni saltar prerrequisitos DAG."
            : "🔓 Modo Flexible ACTIVADO: los operarios pueden marcar operaciones sin bloqueo secuencial."
        );
      } else {
        setNote(json?.error || "No se pudo actualizar el modo de flujo.");
      }
    } catch {
      setNote("Error de red al guardar el modo de flujo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`rounded-2xl border p-5 transition ${
        enabled
          ? "border-emerald-500/40 bg-emerald-950/25"
          : "border-slate-800 bg-slate-900/70"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-white">
              {enabled ? "🔒" : "🔓"} Control Estricto de Flujo (Gate de Corte + DAG)
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                enabled
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {loading ? "Cargando..." : enabled ? "Activo" : "Flexible"}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Cuando está activo, los atados solo se desbloquean cuando <strong>Mesa de Corte</strong> pulsa{" "}
            <em>Confirmar Corte</em> (Gate 0), y cada operación con prerrequisito solo permite marcar hasta el
            número de unidades ya completadas en la operación anterior (permitiendo operaciones en paralelo).
          </p>
        </div>

        <button
          type="button"
          disabled={loading || saving}
          onClick={() => void toggle()}
          className={`rounded-xl px-4 py-2.5 text-xs font-extrabold transition disabled:opacity-50 ${
            enabled
              ? "border border-slate-600 bg-slate-950 text-slate-200 hover:border-amber-400"
              : "bg-emerald-600 text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500"
          }`}
        >
          {saving ? "Guardando..." : enabled ? "Cambiar a Modo Flexible" : "🔒 Activar Modo Estricto"}
        </button>
      </div>

      {note && <p className="mt-3 text-xs font-semibold text-cyan-300">{note}</p>}
    </div>
  );
}
