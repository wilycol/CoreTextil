"use server";

import { createClient } from "@/lib/supabase/server";

export type TicketInput = {
  title: string;
  description: string;
  type: "bug" | "feature_request" | "improvement" | "question";
  severity?: "low" | "medium" | "high" | "critical";
  pageUrl?: string;
  attachmentUrl?: string;
};

const TYPE_LABELS: Record<TicketInput["type"], string> = {
  bug: "🐞 Falla Técnica",
  feature_request: "💡 Nueva Función",
  improvement: "✨ Sugerencia de Mejora",
  question: "❓ Consulta / Asistencia",
};

const SEVERITY_LABELS: Record<NonNullable<TicketInput["severity"]>, string> = {
  low: "🔵 Baja",
  medium: "🟡 Media",
  high: "🟠 Alta",
  critical: "🔴 CRÍTICA",
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function notifySupportChannels(ticket: {
  userName: string;
  userEmail: string;
  role: string;
  type: TicketInput["type"];
  severity: NonNullable<TicketInput["severity"]>;
  title: string;
  description: string;
  hasAttachment: boolean;
}) {
  const typeLabel = TYPE_LABELS[ticket.type] || ticket.type;
  const sevLabel = SEVERITY_LABELS[ticket.severity] || ticket.severity;
  const panelUrl = "https://coretextil.vercel.app/dashboard/soporte";

  const tasks: Promise<unknown>[] = [];

  // 1. Alerta instantánea a Telegram
  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChat = process.env.TELEGRAM_CHAT_ID;
  if (tgToken && tgChat) {
    const html = [
      `🆘 <b>NUEVO TICKET DE SOPORTE — CORETEXTIL</b>`,
      ``,
      `• <b>Tipo:</b> ${escapeHtml(typeLabel)}`,
      `• <b>Urgencia:</b> ${escapeHtml(sevLabel)}`,
      `• <b>Usuario:</b> ${escapeHtml(ticket.userName)} (${escapeHtml(ticket.role)})`,
      `• <b>Correo:</b> ${escapeHtml(ticket.userEmail)}`,
      `• <b>Título:</b> ${escapeHtml(ticket.title)}`,
      `• <b>Detalle:</b> ${escapeHtml(ticket.description.slice(0, 600))}`,
      ticket.hasAttachment ? `• <b>Adjunto:</b> 📎 Incluye captura de pantalla` : null,
      ``,
      `👉 Responder en panel: ${panelUrl}`,
    ]
      .filter((line) => line !== null)
      .join("\n");

    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgChat,
          text: html,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(6000),
      }).catch((err) => console.error("Telegram support alert error:", err))
    );
  }

  // 2. Alerta instantánea a Nexus Command (Cloudflare Edge D1)
  const cfUrl = process.env.NEXUS_CF_API_URL?.replace(/\/+$/, "");
  const cfKey = process.env.NEXUS_CF_API_KEY;
  if (cfUrl && cfKey) {
    const nexusText = [
      `🆘 NUEVO TICKET CORETEXTIL (${sevLabel} · ${typeLabel})`,
      `👤 ${ticket.userName} (${ticket.role}) — ${ticket.userEmail}`,
      `📌 ${ticket.title}`,
      `📝 ${ticket.description.slice(0, 450)}`,
      ticket.hasAttachment ? `📎 Incluye captura de pantalla` : null,
      `🔗 Panel: ${panelUrl}`,
    ]
      .filter((line) => line !== null)
      .join("\n");

    tasks.push(
      fetch(`${cfUrl}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Nexus-Key": cfKey,
        },
        body: JSON.stringify({
          sender_id: "BEATRIZ_AI",
          type: "text",
          content: nexusText,
          metadata: {
            source: "coretextil_support_ticket",
            severity: ticket.severity,
            ticket_type: ticket.type,
            user_email: ticket.userEmail,
          },
        }),
        signal: AbortSignal.timeout(6000),
      }).catch((err) => console.error("Nexus Command support alert error:", err))
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function createSupportTicket(input: TicketInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "Sesión no válida" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, role")
    .eq("id", user.id)
    .single();

  const userName = profile?.full_name || user.email || "Usuario CoreTextil";
  const userEmail = profile?.email || user.email || "";
  const userRole = profile?.role || "operator";
  const severity = input.severity || "medium";
  const cleanTitle = input.title.trim();
  const cleanDesc = input.description.trim();

  const { error } = await supabase.from("support_tickets").insert({
    user_id: user.id,
    user_name: userName,
    user_email: userEmail,
    role: userRole,
    type: input.type,
    severity,
    title: cleanTitle,
    description: cleanDesc,
    page_url: input.pageUrl || null,
    attachment_url: input.attachmentUrl || null,
    status: "open",
  });

  if (error) {
    console.error("Error al crear ticket:", error);
    return { ok: false, error: error.message };
  }

  // Dispara alertas en vivo (Telegram + Nexus Command Cloudflare) sin bloquear al usuario si alguna falla
  await notifySupportChannels({
    userName,
    userEmail,
    role: userRole,
    type: input.type,
    severity,
    title: cleanTitle,
    description: cleanDesc,
    hasAttachment: Boolean(input.attachmentUrl),
  });

  return { ok: true };
}

export async function getSupportTickets() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role === "superadmin") {
    const { data } = await supabase
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false });
    return data || [];
  }

  const { data } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return data || [];
}

export async function updateTicketStatus(ticketId: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autorizado" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "superadmin") {
    return { ok: false, error: "Solo superadmin puede actualizar tickets" };
  }

  const { data: ticketRow } = await supabase
    .from("support_tickets")
    .select("user_id, title")
    .eq("id", ticketId)
    .maybeSingle();

  const { error } = await supabase
    .from("support_tickets")
    .update({ status })
    .eq("id", ticketId);

  if (error) return { ok: false, error: error.message };

  if (ticketRow?.user_id) {
    const statusLabelMap: Record<string, string> = {
      open: "reabierto",
      in_review: "en revisión",
      resolved: "resuelto ✅",
      closed: "cerrado",
    };
    const statusText = statusLabelMap[status] || status;
    await supabase.from("notifications").insert({
      user_id: ticketRow.user_id,
      title: `🎫 Tu ticket "${String(ticketRow.title || "Soporte").slice(0, 60)}" está ${statusText}`,
      body: `El equipo de soporte actualizó tu solicitud a: ${statusText}. Toca aquí para ver el detalle.`,
      type: "ticket_update",
      is_read: false,
      action_url: "/dashboard/soporte",
    });
  }

  return { ok: true };
}
