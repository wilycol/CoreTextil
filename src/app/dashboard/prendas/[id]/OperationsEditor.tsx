"use client";

import { useState } from "react";
import { addGarmentOperation, deleteGarmentOperation } from "./actions";
import { formatCop } from "@/lib/cop";

type Operation = {
  id: string;
  step_order: number;
  operation_name: string;
  machine_type: string;
  base_rate_cop: number;
  sam_minutes: number | null;
};

const MACHINE_OPTIONS = [
  { value: "plana", label: "Plana (Una aguja)" },
  { value: "fileteadora", label: "Fileteadora (Overlock)" },
  { value: "collarin", label: "Recubridora (Collarín)" },
  { value: "manual", label: "Manual / Mesa (Hilos, Marcas)" },
  { value: "plancha", label: "Planchado y Doblado" },
  { value: "empaque", label: "Empaquetado y Embalaje" },
];

export default function OperationsEditor({
  garmentId,
  initialOperations,
}: {
  garmentId: string;
  initialOperations: Operation[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [opName, setOpName] = useState("");
  const [machineType, setMachineType] = useState("manual");
  const [rateCop, setRateCop] = useState("");
  const [samMinutes, setSamMinutes] = useState("1.0");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd() {
    if (!opName.trim()) {
      setError("Indica el nombre de la operación.");
      return;
    }
    const numRate = Number(rateCop);
    if (isNaN(numRate) || numRate < 0) {
      setError("Tarifa COP inválida.");
      return;
    }

    setIsSaving(true);
    setError(null);

    const res = await addGarmentOperation(garmentId, {
      operation_name: opName.trim(),
      machine_type: machineType,
      base_rate_cop: numRate,
      sam_minutes: Number(samMinutes) || 1.0,
    });

    setIsSaving(false);
    if (res.ok) {
      setOpName("");
      setRateCop("");
      setIsOpen(false);
      window.location.reload();
    } else {
      setError(res.error ?? "No se pudo agregar la operación.");
    }
  }

  async function handleDelete(opId: string) {
    setDeletingId(opId);
    setError(null);
    const res = await deleteGarmentOperation(opId, garmentId);
    setDeletingId(null);
    if (res.ok) {
      window.location.reload();
    } else {
      setError(res.error ?? "No se pudo eliminar la operación.");
    }
  }

  return (
    <div className="space-y-4 print:hidden">
      {error && (
        <p className="rounded-lg border border-red-500/40 bg-red-950/60 p-2 text-xs font-semibold text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          💡 <strong className="text-slate-200">Ruta Operativa de Ensamble:</strong> Agrega o ajusta las operaciones reales y los procesos ocultos (ej: despeluzado, planchado, empacado) para que los operarios registren su conteo diario.
        </p>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="shrink-0 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-cyan-500"
        >
          {isOpen ? "✕ Cancelar" : "+ Agregar Operación Oculta / Manual"}
        </button>
      </div>

      {isOpen && (
        <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-slate-950/80 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            Nueva Operación para la Ruta de Ensamble
          </h4>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">Nombre Operación</label>
              <input
                type="text"
                placeholder="Ej: Despeluzado y remate de hilos"
                value={opName}
                onChange={(e) => setOpName(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">Tipo de Máquina / Proceso</label>
              <select
                value={machineType}
                onChange={(e) => setMachineType(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                {MACHINE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">Tarifa Destajo (COP/pieza)</label>
              <input
                type="number"
                placeholder="Ej: 150"
                value={rateCop}
                onChange={(e) => setRateCop(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">SAM (minutos/pieza)</label>
              <input
                type="number"
                step="0.1"
                placeholder="1.0"
                value={samMinutes}
                onChange={(e) => setSamMinutes(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          </div>

          {/* Sugerencias Rápidas de Operaciones Ocultas */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-400">Sugerencias rápidas:</span>
            {[
              { name: "Despeluzado y deshebrado", machine: "manual", rate: 120 },
              { name: "Remate y control de calidad", machine: "manual", rate: 150 },
              { name: "Planchado y doblado", machine: "plancha", rate: 200 },
              { name: "Empaquetado final y embolsado", machine: "empaque", rate: 100 },
            ].map((sug) => (
              <button
                key={sug.name}
                type="button"
                onClick={() => {
                  setOpName(sug.name);
                  setMachineType(sug.machine);
                  setRateCop(String(sug.rate));
                }}
                className="rounded-md border border-cyan-500/40 bg-cyan-950/60 px-2 py-0.5 text-[10px] font-medium text-cyan-200 transition hover:bg-cyan-900/70"
              >
                + {sug.name}
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setIsOpen(false)}
              disabled={isSaving}
              className="rounded-md border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              onClick={handleAdd}
              disabled={isSaving}
              className="rounded-md bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              {isSaving ? "Guardando..." : "Guardar Operación"}
            </button>
          </div>
        </div>
      )}

      {/* Lista de operaciones existentes con opción de eliminar */}
      {initialOperations.length > 0 && (
        <div className="space-y-1">
          {initialOperations.map((op) => (
            <div
              key={op.id}
              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition hover:bg-slate-800/70"
            >
              <span className="w-6 font-mono text-slate-400">#{op.step_order}</span>
              <span className="flex-1 font-medium text-slate-200">{op.operation_name}</span>
              <span className="w-28 text-slate-400">{op.machine_type}</span>
              <span className="w-24 text-right font-semibold text-emerald-400">{formatCop(op.base_rate_cop)}</span>
              <button
                onClick={() => handleDelete(op.id)}
                disabled={deletingId === op.id}
                className="ml-3 text-xs font-bold text-red-400 hover:text-red-300 disabled:opacity-50"
                title="Eliminar operación"
              >
                {deletingId === op.id ? "..." : "✕"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
