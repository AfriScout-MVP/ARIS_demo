"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "@/components/icons/glyphs";
import { RequireRole } from "@/components/auth/RequireRole";
import { AdminPage } from "@/components/admin/AdminPage";
import { Dialog } from "@/components/admin/Dialog";
import { SelectField, TextField } from "@/components/admin/fields";
import { ErrorState, ListSkeleton } from "@/components/admin/states";
import { Badge, Button, Card, EmptyState, Td, Th } from "@/components/ui";
import { FilterChipGroup, FilterSelect } from "@/components/ui/FilterBar";
import { useAction, useResource } from "@/lib/admin/hooks";
import { countryLabel } from "@/lib/admin/labels";
import { listCountries } from "@/lib/api/admin";
import { listCompetitions } from "@/lib/api/competitions";
import { createDelegation, listDelegations, listLeagues, revokeDelegation } from "@/lib/api/leagues";
import { useDataset } from "@/lib/dataset/DatasetProvider";
import { isAdmin } from "@/lib/roles";
import { useLocale, useT } from "@/lib/i18n/LocaleProvider";
import { useToast } from "@/lib/toast/ToastProvider";

const DEFAULT_ACTIONS = [
  "fixtures.manage",
  "appointments.propose",
  "appointments.validate",
  "appointments.publish",
  "assessments.view",
  "payments.prepare",
  "payments.approve",
  "discipline.intake",
];

export default function DelegationsPage() {
  return (
    <RequireRole roles={["admin", "federation"]}>
      <DelegationsView />
    </RequireRole>
  );
}

function GrantDelegationDialog({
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

  // Step 1: Country -> Step 2: League & Competition (only fetched once Country is picked)
  const countriesRes = useResource("countries|active", (signal) => listCountries(false, signal), isSuper);
  const [countryCode, setCountryCode] = useState(isSuper ? "" : defaultCountry);

  const leaguesRes = useResource("admin:leagues", listLeagues, countryCode !== "");
  const compsRes = useResource(
    `competitions|${countryCode}`,
    (signal) => listCompetitions(countryCode, signal),
    countryCode !== "",
  );

  const [leagueId, setLeagueId] = useState("");
  const [competitionId, setCompetitionId] = useState("");
  const [payerType, setPayerType] = useState<"league" | "federation">("league");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));

  const countryLeagues = useMemo(
    () => (leaguesRes.data?.leagues ?? []).filter((l) => l.status === "active" && l.countryCode === countryCode),
    [leaguesRes.data, countryCode],
  );
  const countryComps = useMemo(
    () => (compsRes.data ?? []).filter((c) => c.isActive !== false),
    [compsRes.data],
  );

  async function submit() {
    if (!countryCode || !leagueId || !competitionId) return;
    const res = await run(() =>
      createDelegation({
        leagueId,
        competitionId,
        actions: DEFAULT_ACTIONS,
        payerType,
        effectiveFrom,
      }),
    );
    if (res.ok) {
      toast.push("success", t("admin.delegations.title"));
      onDone();
    }
  }

  return (
    <Dialog
      title={t("admin.delegations.title")}
      description={t("admin.delegations.subtitle")}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      footer={
        <>
          <Button type="button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !countryCode || !leagueId || !competitionId}>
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
            setLeagueId("");
            setCompetitionId("");
          }}
          placeholder={countriesRes.loading ? t("admin.common.loading") : t("admin.federations.chooseCountry")}
          options={(countriesRes.data ?? []).map((c) => ({ value: c.code, label: `${countryLabel(c, locale)} (${c.code})` }))}
          required
        />
      )}
      <SelectField
        label={t("nav.adminLeagues")}
        value={leagueId}
        onChange={setLeagueId}
        disabled={!countryCode || leaguesRes.loading}
        placeholder={!countryCode ? t("admin.federations.chooseCountry") : t("admin.accounts.chooseFederation")}
        options={countryLeagues.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
        required
      />
      <SelectField
        label={t("nav.adminCompetitions")}
        value={competitionId}
        onChange={setCompetitionId}
        disabled={!countryCode || compsRes.loading}
        placeholder={!countryCode ? t("admin.federations.chooseCountry") : t("fixtures.chooseCompetition")}
        options={countryComps.map((c) => ({ value: c.id, label: `${c.name} (${c.season})` }))}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("admin.accounts.role")}
          value={payerType}
          onChange={(v) => setPayerType(v as "league" | "federation")}
          options={[
            { value: "league", label: t("nav.adminLeagues") },
            { value: "federation", label: t("admin.nav.federations") },
          ]}
        />
        <TextField label={t("fixtures.fields.date")} type="date" value={effectiveFrom} onChange={setEffectiveFrom} required />
      </div>
    </Dialog>
  );
}

function DelegationsView() {
  const t = useT();
  const { locale } = useLocale();
  const { user } = useDataset();
  const toast = useToast();
  const superAdmin = isAdmin(user);
  const res = useResource("admin:delegations", listDelegations);
  const countriesRes = useResource("countries|active", (signal) => listCountries(false, signal), superAdmin);

  const [countryFilter, setCountryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [openGrant, setOpenGrant] = useState(false);

  async function onRevoke(id: string) {
    try {
      await revokeDelegation(id);
      toast.push("success", t("admin.accounts.deactivated"));
      await res.reload();
    } catch (err) {
      toast.push("error", err instanceof Error ? err.message : t("admin.common.loadFailed"));
    }
  }

  const rows = useMemo(() => {
    return (res.data?.delegations ?? []).filter((d) => {
      if (countryFilter && d.countryCode !== countryFilter) return false;
      if (statusFilter && d.status !== statusFilter) return false;
      return true;
    });
  }, [res.data, countryFilter, statusFilter]);

  return (
    <AdminPage
      titleKey="admin.delegations.title"
      subtitleKey="admin.delegations.subtitle"
      action={
        <Button variant="primary" onClick={() => setOpenGrant(true)}>
          <Plus size={16} />
          {t("admin.delegations.title")}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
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
          {superAdmin && (
            <FilterSelect
              className="w-full md:w-64"
              label={t("admin.teams.country")}
              value={countryFilter}
              onChange={setCountryFilter}
              allLabel={t("admin.common.allCountries")}
              options={(countriesRes.data ?? []).map((c) => ({ value: c.code, label: `${countryLabel(c, locale)} (${c.code})` }))}
            />
          )}
        </div>

        {res.error ? (
          <ErrorState onRetry={res.reload} />
        ) : res.loading ? (
          <ListSkeleton rows={4} />
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState title={t("admin.delegations.title")} hint={t("admin.delegations.subtitle")} />
          </Card>
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <Th>{t("nav.adminLeagues")}</Th>
                  <Th>{t("nav.adminCompetitions")}</Th>
                  <Th>{t("admin.accounts.role")}</Th>
                  <Th>{t("fixtures.fields.date")}</Th>
                  <Th>{t("admin.accounts.status")}</Th>
                  <Th className="text-right">{t("admin.common.actions")}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-t border-line">
                    <Td className="font-medium text-chalk">{d.leagueName}</Td>
                    <Td>{d.competitionName} ({d.season})</Td>
                    <Td><Badge tone="neutral">{d.payerType}</Badge></Td>
                    <Td className="text-xs text-chalk-dim">{d.effectiveFrom}{d.effectiveTo ? ` — ${d.effectiveTo}` : ""}</Td>
                    <Td><Badge tone={d.status === "active" ? "pitch" : "red"}>{d.status}</Badge></Td>
                    <Td className="text-right">
                      {d.status === "active" && (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void onRevoke(d.id)}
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
        <GrantDelegationDialog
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
