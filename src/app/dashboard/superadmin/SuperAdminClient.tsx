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

interface SupportTicketItem {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_email: string;
  role: string | null;
  type: "bug" | "feature_request" | "improvement" | "question";
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  page_url: string | null;
  attachment_url: string | null;
  status: "open" | "in_review" | "resolved" | "closed";
  admin_reply?: string | null;
  replied_at?: string | null;
  created_at: string;
}

const QUICK_REPLY_TEMPLATES: Record<
  SupportTicketItem["type"],
  Array<{ label: string; status: SupportTicketItem["status"]; text: string }>
> = {
  bug: [
    {
      label: "👀 Revisando",
      status: "in_review",
      text: "Gracias por reportarlo. Ya estamos revisando esta falla técnica y te avisamos en cuanto quede corregida.",
    },
    {
      label: "✅ Corregido",
      status: "resolved",
      text: "¡Listo! Ya corregimos esta falla en CoreTextil. Por favor recarga la aplicación y verifica que todo funcione bien.",
    },
  ],
  question: [
    {
      label: "✅ Respondido",
      status: "resolved",
      text: "Gracias por escribirnos. Si necesitas acompañamiento en vivo, puedes tocar el botón de WhatsApp en Soporte y te ayudamos de inmediato.",
    },
  ],
  improvement: [
    {
      label: "🗺️ En hoja de ruta",
      status: "in_review",
      text: "¡Excelente sugerencia! Ya la anotamos en nuestra hoja de ruta para incluirla en próximas mejoras de CoreTextil.",
    },
    {
      label: "🚀 Publicado",
      status: "resolved",
      text: "¡Buenas noticias! Esta mejora ya fue implementada en CoreTextil. Recarga la app para probarla.",
    },
  ],
  feature_request: [
    {
      label: "🗺️ En evaluación",
      status: "in_review",
      text: "Gracias por proponer esta nueva función. Nuestro equipo la está evaluando para próximas versiones de CoreTextil.",
    },
    {
      label: "🚀 Disponible",
      status: "resolved",
      text: "¡Ya está disponible esta nueva función en CoreTextil! Recarga la app y cuéntanos cómo te va.",
    },
  ],
};

const TICKET_TYPE_LABELS: Record<SupportTicketItem["type"], string> = {
  bug: "🐞 Falla Técnica",
  feature_request: "💡 Nueva Función",
  improvement: "✨ Sugerencia",
  question: "❓ Ayuda / Consulta",
};

const TICKET_STATUS_META: Record<
  SupportTicketItem["status"],
  { label: string; badgeClass: string }
> = {
  open: { label: "Abierto", badgeClass: "bg-red-500/20 text-red-300 border-red-500/40" },
  in_review: { label: "En revisión", badgeClass: "bg-amber-500/20 text-amber-200 border-amber-500/40" },
  resolved: { label: "Resuelto", badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
  closed: { label: "Cerrado", badgeClass: "bg-slate-700/60 text-slate-300 border-slate-600" },
};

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
    openTicketsCount: number;
    totalTicketsCount: number;
    roleCounts: Record<string, number>;
  };
  findings: QaFinding[];
  supportTickets: SupportTicketItem[];
  users: SuperAdminUserRow[];
}

export default function SuperAdminClient() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [auditing, setAuditing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [tab, setTab] = useState<"qa" | "tickets" | "users">("qa");
  const [sevFilter, setSevFilter] = useState<"all" | "critical" | "warning">("all");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<"active" | "all" | "closed">("active");
  const [ticketTypeFilter, setTicketTypeFilter] = useState<"all" | SupportTicketItem["type"]>("all");
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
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

  async function updateTicketStatus(
    ticketId: string,
    status: SupportTicketItem["status"],
    explicitReply?: string
  ) {
    setUpdatingTicketId(ticketId);
    const adminReply = (explicitReply ?? replyDrafts[ticketId] ?? "").trim();
    try {
      const res = await fetch("/api/v1/superadmin/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_ticket_status",
          ticketId,
          status,
          adminReply: adminReply || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setData((prev) => {
          if (!prev) return prev;
          const nextTickets = prev.supportTickets.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  status,
                  admin_reply: json.data.adminReply ?? t.admin_reply,
                  replied_at: json.data.repliedAt ?? t.replied_at,
                }
              : t
          );
          return {
            ...prev,
            supportTickets: nextTickets,
            kpis: {
              ...prev.kpis,
              openTicketsCount: nextTickets.filter(
                (t) => t.status === "open" || t.status === "in_review"
              ).length,
            },
          };
        });
        if (adminReply) {
          setReplyDrafts((prev) => ({ ...prev, [ticketId]: "" }));
        }
        if (json.data.replyColumnsMissing) {
          setBanner(
            "⚠️ Estado actualizado y notificación enviada, pero falta ejecutar la migración 0042_support_tickets_replies.sql en Supabase para guardar el texto de respuesta."
          );
        } else {
          setBanner(
            json.data.notified
              ? "✅ Ticket actualizado y usuario notificado en su campana 🔔."
              : "✅ Ticket actualizado."
          );
        }
      } else {
        setBanner(json?.error || "No se pudo actualizar el estado del ticket.");
      }
    } finally {
      setUpdatingTicketId(null);
    }
  }

  const selectedUser = data?.users.find((u) => u.id === selectedUserId) ?? null;
  const visibleFindings = (data?.findings ?? []).filter((f) => {
    if (f.status === "resolved" || f.status === "ignored") return false;
    if (sevFilter === "all") return true;
    return f.severity === sevFilter;
  });
  const visibleTickets = (data?.supportTickets ?? []).filter((t) => {
    if (ticketStatusFilter === "active" && t.status !== "open" && t.status !== "in_review") {
      return false;
    }
    if (ticketStatusFilter === "closed" && t.status !== "resolved" && t.status !== "closed") {
      return false;
    }
    if (ticketTypeFilter !== "all" && t.type !== ticketTypeFilter) {
      return false;
    }
    return true;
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
          ⚠️ La auditoría en vivo ya está activa, pero para persistir incidencias resueltas y presencia <code>last_seen_at</code> ejecuta la migración <code>0041_field_notebook_chat_archives.sql</code> en el SQL Editor de Supabase.
        </div>
      )}

      {/* KPIs */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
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

          <button
            type="button"
            onClick={() => setTab("tickets")}
            className={`text-left rounded-2xl border p-4 transition ${
              data.kpis.openTicketsCount > 0
                ? "border-amber-500/40 bg-amber-950/25 hover:border-amber-400"
                : "border-slate-800 bg-slate-900/70 hover:border-cyan-500/40"
            }`}
          >
            <p className="text-[11px] font-semibold text-amber-300/90">🎫 Tickets Abiertos</p>
            <p className="text-3xl font-black text-amber-400 mt-1">{data.kpis.openTicketsCount}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Total recibidos: {data.kpis.totalTicketsCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTab("qa")}
            className="text-left rounded-2xl border border-red-500/30 bg-red-950/20 p-4 hover:border-red-400 transition"
          >
            <p className="text-[11px] font-semibold text-red-300/90">Fallas IA Abiertas</p>
            <p className="text-3xl font-black text-red-400 mt-1">
              {data.kpis.openCriticalFindings}
              <span className="text-sm font-bold text-amber-300 ml-2">+{data.kpis.openWarningFindings} warn</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Chats auditados: {data.kpis.activeChatSessions}</p>
          </button>

          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-semibold text-cyan-300/80">Producción en Cuaderno IA</p>
            <p className="text-2xl font-black text-cyan-300 mt-1">{formatCop(data.kpis.totalTrackedCop)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{data.kpis.totalOperations} operaciones</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
        <button
          type="button"
          onClick={() => setTab("qa")}
          className={`flex-1 min-w-[140px] rounded-lg py-2.5 px-2 text-xs font-extrabold transition ${
            tab === "qa" ? "bg-red-600/90 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          🚨 Agente Supervisor QA ({visibleFindings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("tickets")}
          className={`flex-1 min-w-[140px] rounded-lg py-2.5 px-2 text-xs font-extrabold transition ${
            tab === "tickets" ? "bg-amber-600 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          🎫 Tickets de Usuarios ({data?.kpis.openTicketsCount ?? 0} abiertos)
        </button>
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`flex-1 min-w-[140px] rounded-lg py-2.5 px-2 text-xs font-extrabold transition ${
            tab === "users" ? "bg-cyan-600 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          👥 Usuarios & Chats ({data?.users.length ?? 0})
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

      {/* Tab 2: Tickets de Usuarios (Ayuda, Sugerencias y Reporte de Fallas) */}
      {tab === "tickets" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "active", label: "🔔 Abiertos / En revisión" },
                  { id: "all", label: "Todos" },
                  { id: "closed", label: "✅ Resueltos / Cerrados" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTicketStatusFilter(f.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                    ticketStatusFilter === f.id
                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "Todos los tipos" },
                  { id: "bug", label: "🐞 Fallas" },
                  { id: "question", label: "❓ Ayuda" },
                  { id: "improvement", label: "✨ Sugerencias" },
                  { id: "feature_request", label: "💡 Nuevas funciones" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTicketTypeFilter(t.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    ticketTypeFilter === t.id
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {visibleTickets.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              ✅ No hay tickets en este filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTickets.map((t) => {
                const statusMeta = TICKET_STATUS_META[t.status] ?? TICKET_STATUS_META.open;
                const createdLabel = new Date(t.created_at).toLocaleString("es-CO", {
                  dateStyle: "short",
                  timeStyle: "short",
                });
                const isBusy = updatingTicketId === t.id;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-4 text-xs ${
                      t.severity === "critical" || t.severity === "high"
                        ? "border-red-500/35 bg-red-950/15"
                        : "border-slate-800 bg-slate-900/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300 border border-slate-800">
                            {TICKET_TYPE_LABELS[t.type] || t.type}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] uppercase font-bold text-slate-300">
                            Urgencia: {t.severity}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-white">{t.title}</h3>
                      </div>

                      <div className="text-right text-[11px] text-slate-400">
                        <p className="font-semibold text-slate-200">
                          {t.user_name || "Usuario"} {t.role ? `(${t.role})` : ""}
                        </p>
                        <p>{t.user_email}</p>
                        <p className="text-[10px] text-slate-500">{createdLabel}</p>
                      </div>
                    </div>

                    <p className="mt-2.5 whitespace-pre-wrap rounded-xl bg-slate-950/80 p-3 text-slate-200 leading-relaxed">
                      {t.description}
                    </p>

                    {(t.page_url || t.attachment_url) && (
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                        {t.page_url && (
                          <span className="text-slate-400">
                            📍 Ruta: <code className="text-cyan-300">{t.page_url}</code>
                          </span>
                        )}
                        {t.attachment_url && (
                          <a
                            href={t.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-cyan-300 underline hover:text-cyan-200"
                          >
                            📎 Ver captura adjunta
                          </a>
                        )}
                      </div>
                    )}

                    {t.admin_reply && (
                      <div className="mt-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                          💬 Respuesta enviada al usuario
                          {t.replied_at
                            ? ` · ${new Date(t.replied_at).toLocaleString("es-CO", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}`
                            : ""}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-100">{t.admin_reply}</p>
                      </div>
                    )}

                    {/* Caja de respuesta oficial + plantillas rápidas */}
                    <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-300">
                          ✍️ Respuesta oficial (notifica al usuario en su campana 🔔)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(QUICK_REPLY_TEMPLATES[t.type] ?? []).map((tpl) => (
                            <button
                              key={tpl.label}
                              type="button"
                              onClick={() =>
                                setReplyDrafts((prev) => ({ ...prev, [t.id]: tpl.text }))
                              }
                              className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300 hover:border-cyan-400"
                            >
                              {tpl.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={replyDrafts[t.id] ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        placeholder="Escribe tu respuesta para el usuario (opcional al cambiar estado)..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.status !== "in_review" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateTicketStatus(t.id, "in_review")}
                          className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50"
                        >
                          👀 En revisión
                        </button>
                      )}
                      {t.status !== "resolved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateTicketStatus(t.id, "resolved")}
                          className="rounded-lg bg-emerald-600/90 px-3 py-1.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          ✅ Resolver y notificar
                        </button>
                      )}
                      {(replyDrafts[t.id] ?? "").trim().length > 0 && t.status === "resolved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateTicketStatus(t.id, "resolved")}
                          className="rounded-lg bg-cyan-600 px-3 py-1.5 font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                        >
                          📩 Actualizar respuesta
                        </button>
                      )}
                      {t.status !== "closed" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateTicketStatus(t.id, "closed")}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                        >
                          Cerrar
                        </button>
                      )}
                      {(t.status === "resolved" || t.status === "closed") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateTicketStatus(t.id, "open")}
                          className="rounded-lg border border-red-500/40 px-3 py-1.5 text-red-300 hover:bg-red-950/40 disabled:opacity-50"
                        >
                          Reabrir
                        </button>
                      )}
                      {t.user_email && (
                        <a
                          href={`mailto:${t.user_email}?subject=${encodeURIComponent(`CoreTextil Soporte: ${t.title}`)}`}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-300 hover:border-cyan-400 hover:text-white"
                        >
                          ✉️ Correo
                        </a>
                      )}
                      {t.user_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUserId(t.user_id);
                            setTab("users");
                          }}
                          className="rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-3 py-1.5 font-bold text-cyan-200 hover:bg-cyan-900/50"
                        >
                          🔍 Ver Chat IA del Usuario
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Users + Read-Only Chat Inspector */}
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
