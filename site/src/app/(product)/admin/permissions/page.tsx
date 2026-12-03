"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "@/components/icons/glyphs";
import { RequireRole } from "@/components/auth/RequireRole";
import { AdminPage } from "@/components/admin/AdminPage";
import { Dialog } from "@/components/admin/Dialog";
import { SelectField } from "@/components/admin/fields";
import { ErrorState, ListSkeleton } from "@/components/admin/states";
import { Badge, Button, Card, EmptyState, Td, Th } from "@/components/ui";
import { FilterChipGroup } from "@/components/ui/FilterBar";
import { useAction, useResource } from "@/lib/admin/hooks";
import { countryLabel } from "@/lib/admin/labels";
import { listCountries, listFederations, listUsers } from "@/lib/api/admin";
import { grantMembership, listLeagues, listMemberships, revokeMembership } from "@/lib/api/leagues";
import { useDataset } from "@/lib/dataset/DatasetProvider";
import { isAdmin } from "@/lib/roles";
import { useLocale, useT } from "@/lib/i18n/LocaleProvider";
import { useToast } from "@/lib/toast/ToastProvider";

const TEMPLATES = [
  "league_admin",
  "commission_director",
  "appointment_officer",
  "appointment_validator",
  "observer",
  "assessment_reviewer",
  "training_officer",
  "finance_preparer",
  "finance_approver",
  "discipline_officer",
  "auditor",
] as const;

export default function PermissionsPage() {
  return (
    <RequireRole roles={["admin", "federation", "league"]}>
      <PermissionsView />
    </RequireRole>
  );
}

function GrantMembershipDialog({
  isSuper,
  defaultCountry,
  onClose,
  onDone,
}: {
  isSuper: boolean;
  defaultCountry: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const { locale } = useLocale();
  const toast = useToast();
  const { busy, run } = useAction();

  // Cascading order: Country -> Org Type -> Organization -> User -> Template
  const countriesRes = useResource("countries|active", (signal) => listCountries(false, signal), isSuper);
  const [countryCode, setCountryCode] = useState(isSuper ? "" : defaultCountry);
  const [orgType, setOrgType] = useState<"league" | "federation">("league");
  const [orgId, setOrgId] = useState("");
  const [userId, setUserId] = useState("");
  const [template, setTemplate] = useState<string>("appointment_officer");

  const leaguesRes = useResource("admin:leagues", listLeagues, countryCode !== "" && orgType === "league");
  const fedsRes = useResource("federations", listFederations, countryCode !== "" && orgType === "federation");
  const usersRes = useResource(`users|${countryCode}`, (signal) => listUsers({ country: countryCode || undefined }, signal), countryCode !== "");

  const orgOptions = useMemo(() => {
    if (!countryCode) return [];
    if (orgType === "league") {
      return (leaguesRes.data?.leagues ?? [])
        .filter((l) => l.status === "active" && l.countryCode === countryCode)
        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
    }
    return (fedsRes.data ?? [])
      .filter((f) => f.status === "active" && f.country === countryCode)
      .map((f) => ({ value: f.id, label: `${f.code} · ${f.name}` }));
  }, [countryCode, orgType, leaguesRes.data, fedsRes.data]);

  const userOptions = useMemo(() => {
    if (!countryCode) return [];
    return (usersRes.data ?? [])
      .filter((u) => u.active && (!u.country || u.country === countryCode))
      .map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }));
  }, [usersRes.data, countryCode]);

  async function submit() {
    if (!orgId || !userId || !template) return;
    const res = await run(() =>
      grantMembership({
        userId,
        orgType,
        orgId,
        template,
      }),
    );
    if (res.ok) {
      toast.push("success", t("admin.permissions.title"));
      onDone();
    }
  }

  return (
    <Dialog
      title={t("admin.permissions.title")}
      description={t("admin.permissions.subtitle")}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      footer={
        <>
          <Button type="button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !orgId || !userId}>
            {busy ? t("admin.common.working") : t("common.save")}
          </Button>
        </>
      }
    >
      {isSuper && (
        <SelectField
          label={t("admin.teams.country")}
          value={countryCode}
          onChange={(next) => {
            setCountryCode(next);
            setOrgId("");
            setUserId("");
          }}
          placeholder={countriesRes.loading ? t("admin.common.loading") : t("admin.federations.chooseCountry")}
          options={(countriesRes.data ?? []).map((c) => ({ value: c.code, label: `${countryLabel(c, locale)} (${c.code})` }))}
          required
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("admin.accounts.role")}
          value={orgType}
          onChange={(v) => {
            setOrgType(v as "league" | "federation");
            setOrgId("");
          }}
          options={[
            { value: "league", label: t("nav.adminLeagues") },
            { value: "federation", label: t("admin.nav.federations") },
          ]}
        />
        <SelectField
          label={t("nav.adminLeagues")}
          value={orgId}
          onChange={setOrgId}
          disabled={!countryCode}
          placeholder={!countryCode ? t("admin.federations.chooseCountry") : t("admin.accounts.chooseFederation")}
          options={orgOptions}
          required
        />
      </div>
      <SelectField
        label={t("admin.accounts.name")}
        value={userId}
        onChange={setUserId}
        disabled={!countryCode || usersRes.loading}
        placeholder={!countryCode ? t("admin.federations.chooseCountry") : t("admin.accounts.officialSearchPlaceholder")}
        options={userOptions}
        required
      />
      <SelectField
        label={t("admin.permissions.title")}
        value={template}
        onChange={setTemplate}
        options={TEMPLATES.map((tpl) => ({ value: tpl, label: tpl }))}
        required
      />
    </Dialog>
  );
}

function PermissionsView() {
  const t = useT();
  const { user } = useDataset();
  const toast = useToast();
  const superAdmin = isAdmin(user);
  const res = useResource("admin:memberships", listMemberships);
  const [statusFilter, setStatusFilter] = useState("active");
  const [openGrant, setOpenGrant] = useState(false);

  async function onRevoke(id: string) {
    try {
      await revokeMembership(id);
      toast.push("success", t("admin.accounts.deactivated"));
      await res.reload();
    } catch (err) {
      toast.push("error", err instanceof Error ? err.message : t("admin.common.loadFailed"));
    }
  }

  const rows = useMemo(
    () => (res.data?.memberships ?? []).filter((m) => !statusFilter || m.status === statusFilter),
    [res.data, statusFilter],
  );

  return (
    <AdminPage
      titleKey="admin.permissions.title"
      subtitleKey="admin.permissions.subtitle"
      action={
        <Button variant="primary" onClick={() => setOpenGrant(true)}>
          <Plus size={16} />
          {t("admin.permissions.title")}
        </Button>
      }
    >
      <div className="space-y-4">
        <FilterChipGroup
          label={t("admin.accounts.status")}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "", label: t("common.all") },
            { value: "active", label: t("admin.accounts.active") },
            { value: "revoked", label: t("admin.accounts.inactive") },
          ]}
        />

        {res.error ? (
          <ErrorState onRetry={res.reload} />
        ) : res.loading ? (
          <ListSkeleton rows={4} />
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState title={t("admin.permissions.title")} hint={t("admin.permissions.subtitle")} />
          </Card>
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <Th>{t("admin.accounts.name")}</Th>
                  <Th>{t("nav.adminLeagues")}</Th>
                  <Th>{t("admin.permissions.title")}</Th>
                  <Th>{t("admin.accounts.status")}</Th>
                  <Th className="text-right">{t("admin.common.actions")}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <Td>
                      <div className="font-medium text-chalk">{m.userName}</div>
                      <div className="text-xs text-chalk-faint">{m.userEmail}</div>
                    </Td>
                    <Td className="text-xs">{m.orgType}: {m.orgId}</Td>
                    <Td><Badge tone="var">{m.template}</Badge></Td>
                    <Td><Badge tone={m.status === "active" ? "pitch" : "red"}>{m.status}</Badge></Td>
                    <Td className="text-right">
                      {m.status === "active" && (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void onRevoke(m.id)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-500/10 sm:h-9 sm:w-9"
                            title={t("admin.teams.delete")}
                            aria-label={t("admin.teams.delete")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      {openGrant && (
        <GrantMembershipDialog
          isSuper={superAdmin}
          defaultCountry={user?.country ?? ""}
          onClose={() => setOpenGrant(false)}
          onDone={() => {
            setOpenGrant(false);
            void res.reload();
          }}
        />
      )}
    </AdminPage>
  );
}
