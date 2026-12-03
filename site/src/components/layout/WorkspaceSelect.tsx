"use client";

import { Badge } from "@/components/ui";
import { getWorkspaceOrg, setWorkspaceOrg } from "@/lib/api/client";
import { useDataset } from "@/lib/dataset/DatasetProvider";

export function WorkspaceSelect() {
  const { user, reload } = useDataset();
  const workspaces = user?.workspaces ?? [];
  const active = user?.activeWorkspace ?? null;

  if (!user || (workspaces.length === 0 && !active)) return null;

  if (workspaces.length <= 1 && active) {
    return (
      <Badge tone="var">
        {active.orgCode} · {active.countryCode}
      </Badge>
    );
  }

  const currentVal = active ? `${active.orgType}:${active.orgId}` : (getWorkspaceOrg() ?? "");

  return (
    <select
      aria-label="Active workspace"
      value={currentVal}
      onChange={(e) => {
        const v = e.target.value || null;
        setWorkspaceOrg(v);
        void reload();
      }}
      className="h-9 rounded-lg border border-field bg-ink-2 px-2.5 text-xs font-medium text-chalk"
    >
      {user.role === "federation" && (
        <option value="">
          {user.federationCode ?? "FED"} · {user.country ?? ""}
        </option>
      )}
      {workspaces.map((w) => (
        <option key={w.id} value={`${w.orgType}:${w.orgId}`}>
          {w.orgCode} · {w.orgName}
        </option>
      ))}
    </select>
  );
}
