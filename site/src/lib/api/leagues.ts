import { api } from "./client";

export interface ApiLeague {
  id: string;
  federationId: string;
  countryCode: string;
  code: string;
  name: string;
  legalName: string | null;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
}

export interface ApiDelegation {
  id: string;
  federationId: string;
  leagueId: string;
  leagueName: string;
  competitionId: string;
  competitionName: string;
  season: string;
  countryCode: string;
  actions: string[];
  payerType: "federation" | "league";
  payerId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "active" | "revoked";
  createdAt: string;
  revokedAt: string | null;
}

export interface ApiMembership {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  orgType: "federation" | "league";
  orgId: string;
  countryCode: string;
  template: string;
  capabilities: string[];
  status: "active" | "revoked";
  expiresAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export const listLeagues = (signal?: AbortSignal) => api<{ leagues: ApiLeague[] }>("/leagues", { signal });
export const createLeague = (body: { countryCode?: string; code: string; name: string; legalName?: string }) =>
  api<{ league: ApiLeague }>("/leagues", { method: "POST", body });
export const updateLeague = (id: string, body: { name?: string; legalName?: string | null; status?: "active" | "archived" }) =>
  api<{ league: ApiLeague }>(`/leagues/${id}`, { method: "PATCH", body });

export const listDelegations = (signal?: AbortSignal) => api<{ delegations: ApiDelegation[] }>("/delegations", { signal });
export const createDelegation = (body: {
  leagueId: string;
  competitionId: string;
  actions: string[];
  payerType: "federation" | "league";
  effectiveFrom: string;
  effectiveTo?: string | null;
}) => api<{ delegation: ApiDelegation }>("/delegations", { method: "POST", body });
export const revokeDelegation = (id: string) => api<{ ok: boolean }>(`/delegations/${id}/revoke`, { method: "POST" });

export const listMemberships = (signal?: AbortSignal) => api<{ memberships: ApiMembership[] }>("/memberships", { signal });
export const grantMembership = (body: {
  userId: string;
  orgType: "federation" | "league";
  orgId: string;
  template: string;
  capabilities?: string[];
  expiresAt?: string | null;
}) => api<{ ok: boolean }>("/memberships", { method: "POST", body });
export const revokeMembership = (id: string) => api<{ ok: boolean }>(`/memberships/${id}/revoke`, { method: "POST" });
