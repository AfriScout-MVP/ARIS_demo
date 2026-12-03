import type { Locale } from "@/locales";
import type { AvailabilityState, CrewRole, Localized } from "@/lib/store/types";

export type { ApiFixture } from "@/lib/store/types";

/** Five roles: admin, federation, referee, tagger, and organization-scoped league staff. */
export type Role = "admin" | "federation" | "referee" | "tagger" | "league";

export interface WorkspaceGrant {
  id: string;
  orgType: "federation" | "league";
  orgId: string;
  orgCode: string;
  orgName: string;
  countryCode: string;
  template: string;
  capabilities: string[];
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** Referee accounts: their own official record. */
  officialId: string | null;
  /** Federation seats: the federation they sit for. */
  federationId: string | null;
  /** Active league id when operating in a league workspace. */
  leagueId?: string | null;
  /** Federation seats: e.g. "FSF". */
  federationCode: string | null;
  /** Federation/league seats: ISO alpha-3 of the one country they are confined to, e.g. "MAR". */
  country: string | null;
  locale: Locale;
  /** The password was set by someone else (account created or reset by staff): it must be changed before anything else. */
  mustChangePassword?: boolean;
  workspaces?: WorkspaceGrant[];
  activeWorkspace?: WorkspaceGrant | null;
}

export interface ApiNotification {
  id: string;
  title: Localized;
  detail: Localized;
  tone: "pitch" | "amber" | "red" | "var";
  href: string;
  createdAt: string;
  read: boolean;
}

export interface AutofillResult {
  runId: string | null;
  filled: number;
  skipped: number;
  stale?: number;
  assignments: Array<{ fixtureId: string; role: CrewRole; officialId: string; reason: { rating: number; travel: number; rest: number; friction: string; score: number } }>;
}

export interface SnapshotAvailability {
  officialId: string;
  date: string;
  state: AvailabilityState;
}
