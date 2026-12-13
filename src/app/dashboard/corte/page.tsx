import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import CorteClient, { type CorteOrderItem } from "./CorteClient";

export const dynamic = "force-dynamic";

export default async function MesaDeCortePage() {
  const { profile } = await getSession();
  const allowed =
    profile.role === "cutter" ||
    profile.role === "brand_admin" ||
    profile.role === "factory_admin" ||
    profile.role === "superadmin";

  if (!allowed) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  let q = supabase
    .from("production_orders")
    .select("id, order_number, status, total_units, created_at, garment_id, cut_confirmed_at, cut_notes, garments(name, reference_code)")
    .neq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(40);

  if (profile.role !== "superadmin" && profile.tenant_id) {
    q = q.eq("tenant_id", profile.tenant_id);
  }

  const initialRes = await q;
  let rawOrders = initialRes.data;
  const error = initialRes.error;
  // Fallback si 0043 aún no se ha corrido en Supabase
  if (error && error.message.includes("cut_confirmed_at")) {
    let qLegacy = supabase
      .from("production_orders")
      .select("id, order_number, status, total_units, created_at, garment_id, garments(name, reference_code)")
      .neq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(40);
    if (profile.role !== "superadmin" && profile.tenant_id) {
      qLegacy = qLegacy.eq("tenant_id", profile.tenant_id);
    }
    const retry = await qLegacy;
    rawOrders = retry.data as typeof rawOrders;
  }

  const orderRows = (rawOrders ?? []) as Array<{
    id: string;
    order_number: string;
    status: string;
    total_units: number;
    created_at: string;
    garment_id: string;
    cut_confirmed_at?: string | null;
    cut_notes?: string | null;
    garments?: { name?: string; reference_code?: string } | null;
  }>;

  const orderIds = orderRows.map((o) => o.id);
  const garmentIds = Array.from(new Set(orderRows.map((o) => o.garment_id).filter(Boolean)));

  const [{ data: bundles }, { data: parts }] = await Promise.all([
    orderIds.length > 0
      ? supabase
          .from("order_bundles")
          .select("*")
          .in("order_id", orderIds)
          .order("bundle_code", { ascending: true })
      : Promise.resolve({ data: [] }),
    garmentIds.length > 0
      ? supabase
          .from("garment_parts")
          .select("garment_id, part_name, quantity_per_garment")
          .in("garment_id", garmentIds)
      : Promise.resolve({ data: [] }),
  ]);

  const bundlesByOrder = new Map<string, CorteOrderItem["bundles"]>();
  for (const b of (bundles ?? []) as Array<{
    id: string;
    order_id: string;
    bundle_code: string;
    size: string;
    color: string;
    units_count: number;
    component_label?: string | null;
    cut_confirmed_at?: string | null;
  }>) {
    const arr = bundlesByOrder.get(b.order_id) ?? [];
    arr.push(b);
    bundlesByOrder.set(b.order_id, arr);
  }

  const partsByGarment = new Map<string, string[]>();
  for (const p of (parts ?? []) as Array<{
    garment_id: string;
    part_name: string;
    quantity_per_garment?: number | null;
  }>) {
    const arr = partsByGarment.get(p.garment_id) ?? [];
    arr.push(
      p.quantity_per_garment && p.quantity_per_garment > 1
        ? `${p.part_name} ×${p.quantity_per_garment}`
        : p.part_name
    );
    partsByGarment.set(p.garment_id, arr);
  }

  const items: CorteOrderItem[] = orderRows.map((o) => ({
    id: o.id,
    order_number: o.order_number,
    status: o.status,
    total_units: Number(o.total_units) || 0,
    created_at: o.created_at,
    cut_confirmed_at: o.cut_confirmed_at ?? null,
    cut_notes: o.cut_notes ?? null,
    garmentName: o.garments?.name || "Prenda",
    garmentRef: o.garments?.reference_code || "REF",
    parts: partsByGarment.get(o.garment_id) ?? [],
    bundles: bundlesByOrder.get(o.id) ?? [],
  }));

  return (
    <div className="mx-auto max-w-5xl">
      <CorteClient initialOrders={items} />
    </div>
  );
}
