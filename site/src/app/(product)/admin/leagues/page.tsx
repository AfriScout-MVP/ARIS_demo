"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, RefreshCcw, Trash2 } from "@/components/icons/glyphs";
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
import { createLeague, listLeagues, updateLeague, type ApiLeague } from "@/lib/api/leagues";
import { useDataset } from "@/lib/dataset/DatasetProvider";
import { isAdmin } from "@/lib/roles";
import { useLocale, useT } from "@/lib/i18n/LocaleProvider";
import { useToast } from "@/lib/toast/ToastProvider";

export default function LeaguesPage() {
  return (
    <RequireRole roles={["admin", "federation"]}>
      <LeaguesView />
    </RequireRole>
  );
}

function LeagueFormDialog({
  league,
  isSuper,
  defaultCountry,
  onClose,
  onDone,
}: {
  league?: ApiLeague;
  isSuper: boolean;
  defaultCountry: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const { locale } = useLocale();
  const toast = useToast();
  const { busy, run } = useAction();
  const countriesRes = useResource("countries|active", (signal) => listCountries(false, signal), !league && isSuper);

  const [countryCode, setCountryCode] = useState(league?.countryCode ?? defaultCountry);
  const [code, setCode] = useState(league?.code ?? "");
  const [name, setName] = useState(league?.name ?? "");
  const [legalName, setLegalName] = useState(league?.legalName ?? "");

  async function submit() {
    if (!name.trim() || (!league && (!code.trim() || (isSuper && !countryCode)))) return;
    const res = await run(async () => {
      if (league) {
        return updateLeague(league.id, { name: name.trim(), legalName: legalName.trim() || null });
      }
      return createLeague({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        legalName: legalName.trim() || undefined,
        countryCode: isSuper ? countryCode : undefined,
      });
    });
    if (res.ok) {
      toast.push("success", t(league ? "admin.federations.updated" : "admin.federations.created", { name: name.trim() }));
      onDone();
    }
  }

  return (
    <Dialog
      title={league ? `${league.code} — ${league.name}` : t("admin.leagues.title")}
      description={t("admin.leagues.subtitle")}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      footer={
        <>
          <Button type="button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !name.trim() || (!league && (!code.trim() || (isSuper && !countryCode)))}>
            {busy ? t("admin.common.working") : t("common.save")}
          </Button>
        </>
      }
    >
      {!league && isSuper && (
        <SelectField
          label={t("admin.teams.country")}
          value={countryCode}
          onChange={setCountryCode}
          placeholder={countriesRes.loading ? t("admin.common.loading") : t("admin.federations.chooseCountry")}
          options={(countriesRes.data ?? []).map((c) => ({ value: c.code, label: `${countryLabel(c, locale)} (${c.code})` }))}
          required
        />
      )}
      {!league && (
        <TextField
          label={t("admin.federations.code")}
          value={code}
          onChange={(v) => setCode(v.toUpperCase())}
          maxLength={20}
          required
          autoComplete="off"
        />
      )}
      <TextField label={t("admin.federations.name")} value={name} onChange={setName} required autoComplete="off" />
      <TextField label={t("admin.accounts.name")} value={legalName} onChange={setLegalName} autoComplete="off" />
    </Dialog>
  );
}

function LeaguesView() {
  const t = useT();
  const { locale } = useLocale();
  const { user } = useDataset();
  const toast = useToast();
  const superAdmin = isAdmin(user);
  const res = useResource("admin:leagues", listLeagues);
  const countriesRes = useResource("countries|active", (signal) => listCountries(false, signal), superAdmin);

  const [countryFilter, setCountryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [dialog, setDialog] = useState<{ open: true; league?: ApiLeague } | null>(null);

  async function toggleArchive(l: ApiLeague) {
    try {
      await updateLeague(l.id, { status: l.status === "active" ? "archived" : "active" });
      toast.push("success", t("admin.federations.updated", { name: l.name }));
      await res.reload();
    } catch (err) {
      toast.push("error", err instanceof Error ? err.message : t("admin.common.loadFailed"));
    }
  }

  const rows = useMemo(() => {
    return (res.data?.leagues ?? []).filter((l) => {
      if (countryFilter && l.countryCode !== countryFilter) return false;
      if (statusFilter && l.status !== statusFilter) return false;
      return true;
    });
  }, [res.data, countryFilter, statusFilter]);

  return (
    <AdminPage
      titleKey="admin.leagues.title"
      subtitleKey="admin.leagues.subtitle"
      action={
        <Button variant="primary" onClick={() => setDialog({ open: true })}>
          <Plus size={16} />
          {t("admin.leagues.title")}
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
              { value: "archived", label: t("admin.accounts.inactive") },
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
            <EmptyState title={t("admin.leagues.title")} hint={t("admin.leagues.subtitle")} />
          </Card>
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <Th>{t("admin.federations.code")}</Th>
                  <Th>{t("admin.federations.name")}</Th>
                  <Th>{t("admin.teams.country")}</Th>
                  <Th>{t("admin.accounts.status")}</Th>
                  <Th className="text-right">{t("admin.common.actions")}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className="border-t border-line">
                    <Td className="font-mono text-xs font-semibold text-chalk">{l.code}</Td>
                    <Td className="font-medium text-chalk">{l.name}</Td>
                    <Td>{l.countryCode}</Td>
                    <Td>
                      <Badge tone={l.status === "active" ? "pitch" : "neutral"}>{l.status}</Badge>
                    </Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDialog({ open: true, league: l })}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-amber-500 transition-colors hover:bg-amber-500/10 sm:h-9 sm:w-9"
                          title={t("admin.teams.edit")}
                          aria-label={t("admin.teams.edit")}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleArchive(l)}
                          className={
                            l.status === "active"
                              ? "inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-500/10 sm:h-9 sm:w-9"
                              : "inline-flex h-11 w-11 items-center justify-center rounded-lg text-green-600 transition-colors hover:bg-green-500/10 sm:h-9 sm:w-9"
                          }
                          title={l.status === "active" ? t("admin.teams.delete") : t("admin.accounts.active")}
                          aria-label={l.status === "active" ? t("admin.teams.delete") : t("admin.accounts.active")}
                        >
                          {l.status === "active" ? <Trash2 className="h-4 w-4" /> : <RefreshCcw className="h-4 w-4" />}
                        </button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      {dialog && (
        <LeagueFormDialog
          league={dialog.league}
          isSuper={superAdmin}
          defaultCountry={user?.country ?? ""}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void res.reload();
          }}
        />
      )}
    </AdminPage>
  );
}
