"use client";

import { useCallback, useEffect, useState } from "react";
import { formatCop } from "@/lib/cop";
import type { QaFinding } from "@/lib/chatQaSupervisor";

interface SuperAdminUserRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isAffiliated: boolean;
  isOnline: boolean;
  isActiveToday: boolean;
  lastSeenAt: string | null;
  primaryMachine: string | null;
  messagesCount: number;
  operationsCount: number;
  lotsCount: number;
  pendingRectifications: number;
  totalEarnedCop: number;
  openFindingsCount: number;
  recentMessages: Array<{
    id: string;
    role: "user" | "assistant";
    date: string;
    timeLabel: string;
    text: string;
    appliedActions: Array<{ type: string; label: string; detail: string }>;
  }>;
}

interface OverviewPayload {
  generatedAt: string;
  incidentsTableReady: boolean;
  kpis: {
    totalUsers: number;
    onlineUsers: number;
    activeTodayUsers: number;
    activeChatSessions: number;
    totalOperations: number;
    totalTrackedCop: number;
    openCriticalFindings: number;
    openWarningFindings: number;
    roleCounts: Record<string, number>;
  };
  findings: QaFinding[];
  users: SuperAdminUserRow[];
}

export default function SuperAdminClient() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [auditing, setAuditing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [tab, setTab] = useState<"qa" | "users">("qa");
  const [sevFilter, setSevFilter] = useState<"all" | "critical" | "warning">("all");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const fetchOverview = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch("/api/v1/superadmin/overview", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setData(json.data as OverviewPayload);
      } else {
        setBanner(json?.error || "No se pudo cargar el panel SuperAdmin.");
      }
    } catch {
      setBanner("Error de red cargando el panel SuperAdmin.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/superadmin/overview", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json?.ok) {
          setData(json.data as OverviewPayload);
        } else {
          setBanner(json?.error || "No se pudo cargar el panel SuperAdmin.");
        }
      })
      .catch(() => {
        if (active) setBanner("Error de red cargando el panel SuperAdmin.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function runAuditNow() {
    setAuditing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/superadmin/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_audit" }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setBanner(
          `🤖 Agente Supervisor completado: ${json.data.auditedSessions} chats auditados · ${json.data.totalFindings} hallazgo(s) detectados.`
        );
        await fetchOverview();
      } else {
        setBanner(json?.error || "Error ejecutando auditoría.");
      }
    } finally {
      setAuditing(false);
    }
  }

  async function setIncidentStatus(finding: QaFinding, status: "resolved" | "ignored" | "open") {
    const res = await fetch("/api/v1/superadmin/overview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_incident",
        fingerprint: finding.fingerprint,
        userId: finding.userId,
        userName: finding.userName,
        userEmail: finding.userEmail,
        severity: finding.severity,
        category: finding.category,
        title: finding.title,
        evidence: finding.evidence,
        status,
      }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              findings: prev.findings.map((f) =>
                f.fingerprint === finding.fingerprint ? { ...f, status } : f
              ),
            }
          : prev
      );
    } else {
      setBanner(json?.error || "No se pudo actualizar la incidencia.");
    }
  }

  const selectedUser = data?.users.find((u) => u.id === selectedUserId) ?? null;
  const visibleFindings = (data?.findings ?? []).filter((f) => {
    if (f.status === "resolved" || f.status === "ignored") return false;
    if (sevFilter === "all") return true;
    return f.severity === sevFilter;
  });

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        Cargando Centro de Control SuperAdmin y Agente Supervisor QA…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40 p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">
            👑 Centro de Control SuperAdmin · CoreTextil IA
          </p>
          <h1 className="text-2xl font-extrabold text-white mt-1">
            Telemetría Global & Agente Supervisor de Chats
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Monitorea usuarios en línea, inspecciona conversaciones reales y detecta fallas de la IA al instante.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading}
            className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-50"
          >
            🔄 Actualizar
          </button>
          <button
            type="button"
            onClick={() => void runAuditNow()}
            disabled={auditing}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500 disabled:opacity-50"
          >
            {auditing ? "Auditando chats…" : "🤖 Ejecutar Agente Supervisor QA"}
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-4 py-3 text-xs font-semibold text-cyan-200">
          {banner}
        </div>
      )}

      {data && !data.incidentsTableReady && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          ⚠️ La auditoría en vivo ya está activa, pero para persistir incidencias resueltas y presencia <code>last_seen_at</code> ejecuta la migración <code>0039_field_notebook_chat_archives.sql</code> en el SQL Editor de Supabase.
        </div>
      )}

      {/* KPIs */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-4">
            <p className="text-[11px] font-semibold text-emerald-300/80 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              En línea (&lt; 5 min)
            </p>
            <p className="text-3xl font-black text-emerald-400 mt-1">{data.kpis.onlineUsers}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Activos hoy: {data.kpis.activeTodayUsers}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-[11px] font-semibold text-slate-400">Usuarios Totales</p>
            <p className="text-3xl font-black text-white mt-1">{data.kpis.totalUsers}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Operarios: {data.kpis.roleCounts.operator_free + data.kpis.roleCounts.operator_affiliated} · Satélites: {data.kpis.roleCounts.satellite_owner} · Marcas: {data.kpis.roleCounts.brand_admin}
            </p>
          </div>

          <div className="rounded-2xl border border-red-500/30 bg-red-950/20 p-4">
            <p className="text-[11px] font-semibold text-red-300/90">Fallas IA Abiertas</p>
            <p className="text-3xl font-black text-red-400 mt-1">
              {data.kpis.openCriticalFindings}
              <span className="text-sm font-bold text-amber-300 ml-2">+{data.kpis.openWarningFindings} warn</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Chats auditados: {data.kpis.activeChatSessions}</p>
          </div>

          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4">
            <p className="text-[11px] font-semibold text-cyan-300/80">Producción en Cuaderno IA</p>
            <p className="text-2xl font-black text-cyan-300 mt-1">{formatCop(data.kpis.totalTrackedCop)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{data.kpis.totalOperations} operaciones registradas</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1">
        <button
          type="button"
          onClick={() => setTab("qa")}
          className={`flex-1 rounded-lg py-2.5 text-xs font-extrabold transition ${
            tab === "qa" ? "bg-red-600/90 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          🚨 Agente Supervisor QA ({visibleFindings.length} abiertas)
        </button>
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`flex-1 rounded-lg py-2.5 text-xs font-extrabold transition ${
            tab === "users" ? "bg-cyan-600 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          👥 Usuarios & Visor de Chats ({data?.users.length ?? 0})
        </button>
      </div>

      {/* Tab 1: QA Supervisor */}
      {tab === "qa" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "all", label: "Todas" },
                { id: "critical", label: "🔴 Críticas" },
                { id: "warning", label: "🟡 Advertencias" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSevFilter(f.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  sevFilter === f.id
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleFindings.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-8 text-center text-sm text-emerald-300">
              ✅ Sin fallas abiertas detectadas por el Agente Supervisor QA en este filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleFindings.map((f) => (
                <div
                  key={f.fingerprint}
                  className={`rounded-2xl border p-4 text-xs ${
                    f.severity === "critical"
                      ? "border-red-500/40 bg-red-950/20"
                      : f.severity === "warning"
                        ? "border-amber-500/40 bg-amber-950/20"
                        : "border-slate-700 bg-slate-900/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-white">
                      {f.severity === "critical" ? "🔴" : f.severity === "warning" ? "🟡" : "ℹ️"}{" "}
                      {f.title}
                    </p>
                    <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-mono text-slate-300">
                      {f.userName} ({f.userEmail}) · {f.date || "s/f"}
                    </span>
                  </div>
                  <p className="mt-2 rounded-lg bg-slate-950/70 p-2.5 text-slate-300 leading-relaxed">
                    {f.evidence}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserId(f.userId);
                        setTab("users");
                      }}
                      className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-3 py-1.5 font-bold text-cyan-200 hover:bg-cyan-900"
                    >
                      🔍 Inspeccionar Chat
                    </button>
                    {data?.incidentsTableReady && (
                      <>
                        <button
                          type="button"
                          onClick={() => void setIncidentStatus(f, "resolved")}
                          className="rounded-lg bg-emerald-600/90 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                        >
                          ✅ Marcar Resuelta
                        </button>
                        <button
                          type="button"
                          onClick={() => void setIncidentStatus(f, "ignored")}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
                        >
                          Ignorar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Users + Read-Only Chat Inspector */}
      {tab === "users" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
            {(data?.users ?? []).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUserId(u.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition ${
                  selectedUserId === u.id
                    ? "border-cyan-400 bg-cyan-950/30"
                    : "border-slate-800 bg-slate-900/60 hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm text-white flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        u.isOnline ? "bg-emerald-400 animate-pulse" : u.isActiveToday ? "bg-cyan-400" : "bg-slate-600"
                      }`}
                    />
                    {u.fullName}
                  </p>
                  {u.openFindingsCount > 0 && (
                    <span className="rounded-full bg-red-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
                      {u.openFindingsCount} fallo(s)
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {u.email} · <span className="text-cyan-300">{u.role}</span>
                  {u.role === "operator" ? (u.isAffiliated ? " (Afiliado)" : " (Independiente)") : ""}
                </p>
                <p className="text-[11px] text-slate-300 mt-1.5">
                  💬 {u.messagesCount} msgs · 🧵 {u.operationsCount} ops · 💰{" "}
                  <strong className="text-emerald-400">{formatCop(u.totalEarnedCop)}</strong>
                </p>
              </button>
            ))}
          </div>

          {/* Chat Viewer */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 max-h-[65vh] overflow-y-auto">
            {!selectedUser ? (
              <p className="py-16 text-center text-xs text-slate-500">
                Selecciona un usuario a la izquierda para inspeccionar su historial de chat y acciones de la IA.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="border-b border-slate-800 pb-2">
                  <h3 className="font-extrabold text-sm text-white">{selectedUser.fullName}</h3>
                  <p className="text-[11px] text-slate-400">
                    {selectedUser.email} · Máquina: {selectedUser.primaryMachine || "N/A"} · Total:{" "}
                    {formatCop(selectedUser.totalEarnedCop)}
                  </p>
                </div>
                {selectedUser.recentMessages.length === 0 ? (
                  <p className="text-xs text-slate-500">Este usuario aún no tiene mensajes en su Cuaderno IA.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedUser.recentMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 text-xs ${
                          m.role === "user"
                            ? "bg-cyan-950/40 border border-cyan-500/20 ml-6"
                            : "bg-slate-950/80 border border-slate-800 mr-4"
                        }`}
                      >
                        <p className="text-[10px] font-bold text-slate-400 mb-1">
                          {m.role === "user" ? "👤 OPERARIO" : "🤖 CORETEXTIL IA"} · {m.date} {m.timeLabel}
                        </p>
                        <p className="text-slate-200 whitespace-pre-wrap">{m.text}</p>
                        {m.appliedActions.length > 0 && (
                          <div className="mt-2 space-y-1 border-t border-slate-800 pt-1.5">
                            {m.appliedActions.map((a, idx) => (
                              <p key={idx} className="text-[10px] font-mono text-emerald-300">
                                ⚡ [{a.type}] {a.label} — {a.detail}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
