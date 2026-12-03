"use client";

import { RequireRole } from "@/components/auth/RequireRole";
import { PageHeading } from "@/components/layout/PageHeading";
import { ErrorState, ListSkeleton } from "@/components/admin/states";
import { Badge, Board, Card } from "@/components/ui";
import { useResource } from "@/lib/admin/hooks";
import { api } from "@/lib/api/client";

interface DataQualityReport {
  country: string | null;
  scope: "platform" | "federation" | "league";
  officials: { total: number; withCoords: number; missingFitness: number };
  stadiums: { total: number; withCoords: number };
  assessments: { filed: number; published: number };
  positioning: { total: number; imported: number; manual: number };
}

export default function DataQualityPage() {
  return (
    <RequireRole roles={["admin", "federation", "league"]}>
      <DataQualityView />
    </RequireRole>
  );
}

function DataQualityView() {
  const res = useResource("reports:data-quality", (signal) => api<DataQualityReport>("/reports/data-quality", { signal }));
  const d = res.data;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeading titleKey="nav.reports" subtitleKey="subtitles.reports" />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-chalk">Data quality & provenance</h2>
            <p className="text-xs text-chalk-dim">
              Missing fitness records, optional geo-coordinates for ARAE travel estimates, and manual vs imported positioning samples.
            </p>
          </div>
          {d && <Badge tone="var">{d.scope}{d.country ? ` · ${d.country}` : ""}</Badge>}
        </div>
      </Card>

      {res.error ? (
        <ErrorState onRetry={res.reload} />
      ) : res.loading || !d ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Board label="Officials with coordinates" value={`${d.officials.withCoords} / ${d.officials.total}`} hint="Used for straight-line travel estimates" />
          <Board label="Missing fitness tests" value={d.officials.missingFitness} tone={d.officials.missingFitness > 0 ? "amber" : "pitch"} hint="Active officials without a recorded test" />
          <Board label="Stadiums with coordinates" value={`${d.stadiums.withCoords} / ${d.stadiums.total}`} hint="Falls back to zone heuristic when missing" />
          <Board label="Positioning provenance" value={`${d.positioning.manual} manual · ${d.positioning.imported} imported`} hint="No automated camera or GPS tracking" />
        </div>
      )}
    </div>
  );
}
