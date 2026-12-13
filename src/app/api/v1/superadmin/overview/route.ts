import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseRaw } from "@supabase/supabase-js";
import { auditFieldNotebookSession, type QaFinding } from "@/lib/chatQaSupervisor";
import type { FieldNotebookState } from "@/lib/fieldChatTypes";

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createSupabaseRaw(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadSuperAdminDataset() {
  const admin = getAdminSupabase();
  const client = admin ?? (await createClient());

  const [{ data: profiles }, { data: sessions }, incidentsRes, ticketsRes] = await Promise.all([
    client
      .from("profiles")
      .select("id, full_name, email, role, satellite_owner_id, tenant_id, created_at, last_seen_at")
      .order("created_at", { ascending: false })
      .limit(500),
    client
      .from("field_notebook_sessions")
      .select("user_id, state, updated_at")
      .order("updated_at", { ascending: false })
      .limit(500),
    client
      .from("ai_qa_incidents")
      .select("id, fingerprint, status, notes, detected_at, resolved_at")
      .limit(500),
    client
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const incidentsTableReady = !incidentsRes.error;
  const incidentStatusMap = new Map<string, { status: "open" | "resolved" | "ignored"; notes?: string | null }>();
  if (incidentsTableReady && Array.isArray(incidentsRes.data)) {
    for (const row of incidentsRes.data as Array<{
      fingerprint: string;
      status: "open" | "resolved" | "ignored";
      notes?: string | null;
    }>) {
      incidentStatusMap.set(row.fingerprint, { status: row.status, notes: row.notes });
    }
  }

  return {
    client,
    profiles: (profiles ?? []) as Array<{
      id: string;
      full_name: string | null;
      email: string | null;
      role: string;
      satellite_owner_id: string | null;
      tenant_id: string | null;
      created_at?: string | null;
      last_seen_at?: string | null;
    }>,
    sessions: (sessions ?? []) as Array<{
      user_id: string;
      state: Partial<FieldNotebookState> | null;
      updated_at: string | null;
    }>,
    incidentsTableReady,
    incidentStatusMap,
    supportTickets: (!ticketsRes.error && Array.isArray(ticketsRes.data) ? ticketsRes.data : []) as Array<{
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
    }>,
  };
}

export async function GET() {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);
  if (profile.role !== "superadmin") {
    return fail("Acceso restringido exclusivamente al SuperAdmin.", 403);
  }

  try {
    const { profiles, sessions, incidentsTableReady, incidentStatusMap, supportTickets } =
      await loadSuperAdminDataset();
    const sessionMap = new Map(sessions.map((s) => [s.user_id, s]));
    const nowMs = Date.now();
    const FIVE_MIN = 5 * 60 * 1000;
    const ONE_DAY = 24 * 60 * 60 * 1000;

    const allFindings: QaFinding[] = [];
    const roleCounts: Record<string, number> = {
      brand_admin: 0,
      factory_admin: 0,
      satellite_owner: 0,
      operator_affiliated: 0,
      operator_free: 0,
      superadmin: 0,
      other: 0,
    };

    let onlineCount = 0;
    let activeTodayCount = 0;
    let totalTrackedCop = 0;
    let totalOperations = 0;

    const users = profiles.map((p) => {
      const sess = sessionMap.get(p.id);
      const lastSeenIso = p.last_seen_at || sess?.updated_at || null;
      const lastSeenMs = lastSeenIso ? Date.parse(lastSeenIso) : NaN;
      const isOnline = Number.isFinite(lastSeenMs) && nowMs - lastSeenMs <= FIVE_MIN;
      const isActiveToday = Number.isFinite(lastSeenMs) && nowMs - lastSeenMs <= ONE_DAY;
      if (isOnline) onlineCount++;
      if (isActiveToday) activeTodayCount++;

      if (p.role === "operator") {
        if (p.satellite_owner_id) roleCounts.operator_affiliated++;
        else roleCounts.operator_free++;
      } else if (p.role in roleCounts) {
        roleCounts[p.role]++;
      } else {
        roleCounts.other++;
      }

      const st = sess?.state;
      const ops = Array.isArray(st?.operations) ? st.operations : [];
      const msgs = Array.isArray(st?.messages) ? st.messages : [];
      const lots = Array.isArray(st?.lots) ? st.lots : [];
      const rects = Array.isArray(st?.rectificationRequests) ? st.rectificationRequests : [];
      const userCop = ops.reduce((acc, o) => acc + (Number(o.totalCop) || 0), 0);
      totalTrackedCop += userCop;
      totalOperations += ops.length;

      const userFindings = auditFieldNotebookSession({
        userId: p.id,
        userName: p.full_name || "Usuario",
        userEmail: p.email || "",
        state: st,
        nowMs,
      }).map((f) => ({
        ...f,
        status: incidentStatusMap.get(f.fingerprint)?.status ?? "open",
      }));
      allFindings.push(...userFindings);

      return {
        id: p.id,
        fullName: p.full_name || "Usuario sin nombre",
        email: p.email || "",
        role: p.role,
        isAffiliated: Boolean(p.satellite_owner_id),
        isOnline,
        isActiveToday,
        lastSeenAt: lastSeenIso,
        primaryMachine: st?.primaryMachine || null,
        messagesCount: msgs.length,
        operationsCount: ops.length,
        lotsCount: lots.length,
        pendingRectifications: rects.filter((r) => r.status === "pending").length,
        totalEarnedCop: userCop,
        openFindingsCount: userFindings.filter((f) => f.status === "open").length,
        recentMessages: msgs.slice(-30).map((m) => ({
          id: m.id,
          role: m.role,
          date: m.date,
          timeLabel: m.timeLabel,
          text: (m.transcript || m.text || "").slice(0, 400),
          appliedActions: (m.appliedActions ?? []).map((a) => ({
            type: a.type,
            label: a.label,
            detail: a.detail,
          })),
        })),
      };
    });

    users.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return (b.lastSeenAt || "").localeCompare(a.lastSeenAt || "");
    });

    allFindings.sort((a, b) => {
      const sevOrder = { critical: 0, warning: 1, info: 2 };
      if (sevOrder[a.severity] !== sevOrder[b.severity]) return sevOrder[a.severity] - sevOrder[b.severity];
      return (b.date || "").localeCompare(a.date || "");
    });

    return ok({
      generatedAt: new Date().toISOString(),
      incidentsTableReady,
      kpis: {
        totalUsers: profiles.length,
        onlineUsers: onlineCount,
        activeTodayUsers: activeTodayCount,
        activeChatSessions: sessions.length,
        totalOperations,
        totalTrackedCop,
        openCriticalFindings: allFindings.filter((f) => f.status === "open" && f.severity === "critical").length,
        openWarningFindings: allFindings.filter((f) => f.status === "open" && f.severity === "warning").length,
        openTicketsCount: supportTickets.filter((t) => t.status === "open" || t.status === "in_review").length,
        totalTicketsCount: supportTickets.length,
        roleCounts,
      },
      findings: allFindings,
      supportTickets,
      users,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error cargando telemetría SuperAdmin.";
    return fail(msg, 500);
  }
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);
  if (profile.role !== "superadmin") {
    return fail("Acceso restringido exclusivamente al SuperAdmin.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("JSON inválido.");
  }

  const action = String(body.action || "");
  const { client, profiles, sessions, incidentsTableReady } = await loadSuperAdminDataset();

  if (action === "run_audit") {
    const pmap = new Map(profiles.map((p) => [p.id, p]));
    const findings: QaFinding[] = [];
    for (const s of sessions) {
      const u = pmap.get(s.user_id);
      findings.push(
        ...auditFieldNotebookSession({
          userId: s.user_id,
          userName: u?.full_name || "Usuario",
          userEmail: u?.email || "",
          state: s.state,
        })
      );
    }

    let persisted = 0;
    if (incidentsTableReady && findings.length > 0) {
      const rows = findings.map((f) => ({
        user_id: f.userId,
        user_name: f.userName,
        user_email: f.userEmail,
        severity: f.severity,
        category: f.category,
        fingerprint: f.fingerprint,
        title: f.title,
        evidence: f.evidence,
      }));
      const { error } = await client
        .from("ai_qa_incidents")
        .upsert(rows, { onConflict: "fingerprint", ignoreDuplicates: true });
      if (!error) persisted = rows.length;
    }

    return ok({
      auditedSessions: sessions.length,
      totalFindings: findings.length,
      persisted,
      incidentsTableReady,
    });
  }

  if (action === "update_incident") {
    if (!incidentsTableReady) {
      return fail("Ejecuta primero la migración 0041_field_notebook_chat_archives.sql en Supabase.", 400);
    }
    const fingerprint = typeof body.fingerprint === "string" ? body.fingerprint.trim() : "";
    const status =
      body.status === "open" || body.status === "resolved" || body.status === "ignored"
        ? body.status
        : null;
    if (!fingerprint || !status) return fail("Parámetros inválidos.");

    const { error } = await client
      .from("ai_qa_incidents")
      .upsert(
        {
          fingerprint,
          user_id: String(body.userId || profile.id),
          user_name: typeof body.userName === "string" ? body.userName : null,
          user_email: typeof body.userEmail === "string" ? body.userEmail : null,
          severity:
            body.severity === "critical" || body.severity === "warning" || body.severity === "info"
              ? body.severity
              : "warning",
          category: typeof body.category === "string" ? body.category : "manual",
          title: typeof body.title === "string" ? body.title : "Incidencia QA",
          evidence: typeof body.evidence === "string" ? body.evidence : "",
          status,
          resolved_at: status === "resolved" ? new Date().toISOString() : null,
        },
        { onConflict: "fingerprint" }
      );

    if (error) return fail(error.message, 500);
    return ok({ fingerprint, status });
  }

  if (action === "update_ticket_status") {
    const ticketId = typeof body.ticketId === "string" ? body.ticketId.trim() : "";
    const status =
      body.status === "open" ||
      body.status === "in_review" ||
      body.status === "resolved" ||
      body.status === "closed"
        ? body.status
        : null;
    const adminReply =
      typeof body.adminReply === "string" ? body.adminReply.trim().slice(0, 2000) : "";
    if (!ticketId || !status) return fail("Parámetros de ticket inválidos.");

    const { data: existingTicket } = await client
      .from("support_tickets")
      .select("id, user_id, title, type")
      .eq("id", ticketId)
      .maybeSingle();

    const nowIso = new Date().toISOString();
    let replySaved = false;
    let replyColumnsMissing = false;

    if (adminReply) {
      const { error: fullErr } = await client
        .from("support_tickets")
        .update({
          status,
          admin_reply: adminReply,
          replied_at: nowIso,
          replied_by: profile.id,
          user_seen_reply: false,
        })
        .eq("id", ticketId);

      if (fullErr) {
        // Fallback seguro si todavía no se ha ejecutado 0040_support_tickets_replies.sql
        if (fullErr.message.includes("admin_reply") || fullErr.message.includes("replied_at")) {
          replyColumnsMissing = true;
          const { error: statusOnlyErr } = await client
            .from("support_tickets")
            .update({ status })
            .eq("id", ticketId);
          if (statusOnlyErr) return fail(statusOnlyErr.message, 500);
        } else {
          return fail(fullErr.message, 500);
        }
      } else {
        replySaved = true;
      }
    } else {
      const { error } = await client
        .from("support_tickets")
        .update({ status })
        .eq("id", ticketId);
      if (error) return fail(error.message, 500);
    }

    // Notificar al usuario dentro de la app (campana 🔔)
    let notified = false;
    if (existingTicket?.user_id) {
      const statusLabelMap: Record<string, string> = {
        open: "reabierto",
        in_review: "en revisión",
        resolved: "resuelto ✅",
        closed: "cerrado",
      };
      const statusText = statusLabelMap[status] || status;
      const notifTitle = `🎫 Tu ticket "${String(existingTicket.title || "Soporte").slice(0, 60)}" está ${statusText}`;
      const notifBody = adminReply
        ? `Respuesta del equipo CoreTextil: ${adminReply.slice(0, 280)}`
        : `El equipo de soporte actualizó el estado de tu solicitud a: ${statusText}.`;

      const { error: notifErr } = await client.from("notifications").insert({
        user_id: existingTicket.user_id,
        title: notifTitle,
        body: notifBody,
        type: "ticket_update",
        is_read: false,
        action_url: "/dashboard/soporte",
      });
      if (!notifErr) notified = true;
    }

    return ok({
      ticketId,
      status,
      adminReply: replySaved ? adminReply : undefined,
      repliedAt: replySaved ? nowIso : undefined,
      notified,
      replyColumnsMissing,
    });
  }

  return fail("Acción no reconocida.");
}
