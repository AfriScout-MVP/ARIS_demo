"use client";

import Link from "next/link";
import {
  Globe2,
  Handshake,
  History,
  Landmark,
  Scale,
  ShieldAlert,
  Trophy,
  Users,
  Flag,
  type IconType,
} from "@/components/icons/glyphs";
import { AdminPage } from "@/components/admin/AdminPage";
import { RequireRole } from "@/components/auth/RequireRole";
import { Card } from "@/components/ui";
import { useActor } from "@/lib/admin/hooks";
import { useT, type TKey } from "@/lib/i18n/LocaleProvider";

interface HubLink {
  href: string;
  labelKey: TKey;
  icon: IconType;
  roles: Array<"admin" | "federation" | "league">;
}

const HUB_LINKS: HubLink[] = [
  { href: "/admin/accounts", labelKey: "admin.nav.accounts", icon: Users, roles: ["admin", "federation"] },
  { href: "/admin/leagues", labelKey: "nav.adminLeagues", icon: Landmark, roles: ["admin", "federation"] },
  { href: "/admin/delegations", labelKey: "nav.adminDelegations", icon: Scale, roles: ["admin", "federation"] },
  { href: "/admin/permissions", labelKey: "nav.adminPermissions", icon: ShieldAlert, roles: ["admin", "federation", "league"] },
  { href: "/admin/partnerships", labelKey: "admin.nav.partnerships", icon: Handshake, roles: ["admin"] },
  { href: "/admin/federations", labelKey: "admin.nav.federations", icon: Landmark, roles: ["admin"] },
  { href: "/admin/countries", labelKey: "admin.nav.countries", icon: Globe2, roles: ["admin"] },
  { href: "/admin/competitions", labelKey: "admin.nav.competitions", icon: Trophy, roles: ["admin", "federation"] },
  { href: "/admin/teams", labelKey: "admin.nav.teams", icon: Flag, roles: ["admin", "federation"] },
  { href: "/admin/grid", labelKey: "admin.nav.grid", icon: Scale, roles: ["admin"] },
  { href: "/admin/audit", labelKey: "admin.nav.audit", icon: History, roles: ["admin", "federation"] },
];

export default function AdminIndexPage() {
  return (
    <RequireRole roles={["admin", "federation", "league"]}>
      <AdminHub />
    </RequireRole>
  );
}

function AdminHub() {
  const t = useT();
  const actor = useActor();
  const role = (actor?.role ?? "admin") as "admin" | "federation" | "league";
  const items = HUB_LINKS.filter((item) => item.roles.includes(role));

  return (
    <AdminPage titleKey="nav.groupAdmin" subtitleKey="admin.nav.label">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <Link key={item.href} href={item.href} className="group block">
            <Card className="flex items-center gap-3.5 transition-colors group-hover:border-green-600/50 dark:group-hover:border-green-500/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-600/10 text-green-700 dark:bg-green-500/15 dark:text-green-400">
                <item.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1 font-semibold text-chalk">{t(item.labelKey)}</span>
            </Card>
          </Link>
        ))}
      </div>
    </AdminPage>
  );
}
