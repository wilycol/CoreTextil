import Link from "next/link";
import { getSession } from "@/lib/session";
import SignOutButton from "./SignOutButton";
import GlobalBackButton from "./GlobalBackButton";
import NotificationBell from "./NotificationBell";
import Logo from "@/components/Logo";

const ROLE_LABEL: Record<string, string> = {
  brand_admin: "Marca",
  designer: "Diseñador",
  cutter: "Corte",
  satellite_owner: "Taller satélite",
  operator: "Operario",
  factory_admin: "🏭 Fábrica Integrada",
  superadmin: "👑 SuperAdmin",
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await getSession();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <GlobalBackButton />
            <Link href="/dashboard" className="flex shrink-0 items-center gap-2 group">
              <Logo heightClass="h-7 sm:h-8" />
            </Link>
            {profile.role === "superadmin" ? (
              <Link
                href="/dashboard/superadmin"
                className="truncate rounded-full border border-cyan-500/40 bg-cyan-950/60 px-2.5 py-1 text-[11px] font-bold text-cyan-300 transition hover:bg-cyan-900 sm:px-3 sm:text-xs"
              >
                {ROLE_LABEL[profile.role]} · QA
              </Link>
            ) : (
              <span className="truncate rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 sm:px-3 sm:text-xs">
                {ROLE_LABEL[profile.role] ?? profile.role}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-4">
            <NotificationBell />
            <span className="hidden text-slate-400 sm:inline">
              {profile.full_name}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
