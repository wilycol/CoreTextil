import { getApiUser, ok, fail } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, title, body, type, is_read, action_url, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      return ok({ notifications: [], unreadCount: 0 });
    }

    const notifications = data ?? [];
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    return ok({ notifications, unreadCount });
  } catch {
    return ok({ notifications: [], unreadCount: 0 });
  }
}

export async function POST(request: Request) {
  const profile = await getApiUser();
  if (!profile) return fail("Sesión expirada.", 401);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("JSON inválido.");
  }

  const supabase = await createClient();
  if (body.markAll === true) {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", profile.id)
      .eq("is_read", false);
    if (error) return fail(error.message, 500);
    return ok({ updated: "all" });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return fail("ID de notificación requerido.");

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", profile.id);

  if (error) return fail(error.message, 500);
  return ok({ updated: id });
}
