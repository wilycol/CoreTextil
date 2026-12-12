import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import SuperAdminClient from "./SuperAdminClient";

export default async function SuperAdminPage() {
  const { profile } = await getSession();
  if (profile.role !== "superadmin") {
    redirect("/dashboard");
  }
  return <SuperAdminClient />;
}
