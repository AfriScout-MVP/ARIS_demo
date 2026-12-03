import { describe, expect, it } from "vitest";
import { api, login } from "../helpers/app";
import { addCompetition, addFederationSeat, addOfficial, addStadium, addTeam, addUser } from "../helpers/factories";

describe("leagues, delegations, memberships, and sibling-league isolation", () => {
  it("isolates two leagues in the same country and enforces foreign-country 404s", async () => {
    await addFederationSeat("MAR", "mar@fed.ma");
    await addFederationSeat("SEN", "sen@fed.sn");
    await addCompetition("comp-mar-d1", "MAR");
    await addCompetition("comp-sen-d1", "SEN");

    const mar = await login("mar@fed.ma");
    const sen = await login("sen@fed.sn");

    // 1. MAR federation creates League A and League B
    const l1 = await api("POST", "/api/v1/leagues", {
      session: mar,
      body: { code: "LFP-A", name: "Botola Pro" },
    });
    expect(l1.status).toBe(201);
    const leagueA = l1.json.league as { id: string };

    const l2 = await api("POST", "/api/v1/leagues", {
      session: mar,
      body: { code: "LFP-B", name: "Botola D2" },
    });
    expect(l2.status).toBe(201);
    const leagueB = l2.json.league as { id: string };

    // Foreign country (SEN) cannot see or patch MAR's leagues (404)
    const senPatch = await api("PATCH", `/api/v1/leagues/${leagueA.id}`, {
      session: sen,
      body: { name: "Hijacked" },
    });
    expect(senPatch.status).toBe(404);

    // 2. Delegate comp-mar-d1 to League A
    const delRes = await api("POST", "/api/v1/delegations", {
      session: mar,
      body: {
        leagueId: leagueA.id,
        competitionId: "comp-mar-d1",
        actions: ["fixtures.manage", "appointments.propose", "payments.prepare"],
        payerType: "league",
        effectiveFrom: "2026-07-01",
      },
    });
    expect(delRes.status).toBe(201);
    const delegation = delRes.json.delegation as { id: string };

    // Cross-country delegation is rejected
    const crossDel = await api("POST", "/api/v1/delegations", {
      session: mar,
      body: {
        leagueId: leagueA.id,
        competitionId: "comp-sen-d1",
        actions: ["fixtures.manage"],
        effectiveFrom: "2026-07-01",
      },
    });
    expect(crossDel.status).toBe(404);

    // 3. Create league users for League A and League B
    const uA = await api("POST", "/api/v1/users", {
      session: mar,
      body: {
        email: "ops@league-a.ma",
        name: "League A Admin",
        role: "league",
        leagueId: leagueA.id,
        template: "league_admin",
        password: "Password!2026",
      },
    });
    expect(uA.status).toBe(201);

    const uB = await api("POST", "/api/v1/users", {
      session: mar,
      body: {
        email: "ops@league-b.ma",
        name: "League B Admin",
        role: "league",
        leagueId: leagueB.id,
        template: "league_admin",
        password: "Password!2026",
      },
    });
    expect(uB.status).toBe(201);

    // Change initial passwords so they can access /api/v1/*
    const tokAInit = await login("ops@league-a.ma", "Password!2026");
    await api("POST", "/api/v1/auth/change-password", {
      session: tokAInit,
      body: { currentPassword: "Password!2026", newPassword: "Password!2027" },
    });
    const tokA = await login("ops@league-a.ma", "Password!2027");

    const tokBInit = await login("ops@league-b.ma", "Password!2026");
    await api("POST", "/api/v1/auth/change-password", {
      session: tokBInit,
      body: { currentPassword: "Password!2026", newPassword: "Password!2027" },
    });
    const tokB = await login("ops@league-b.ma", "Password!2027");

    // League A sees only League A and its delegation; League B sees only League B and 0 delegations
    const listA = await api("GET", "/api/v1/leagues", { session: tokA });
    expect(listA.json.leagues.map((l: { id: string }) => l.id)).toEqual([leagueA.id]);

    const delA = await api("GET", "/api/v1/delegations", { session: tokA });
    expect(delA.json.delegations.map((d: { id: string }) => d.id)).toEqual([delegation.id]);

    const delB = await api("GET", "/api/v1/delegations", { session: tokB });
    expect(delB.json.delegations).toHaveLength(0);

    // League A cannot grant federation_staff or access League B's memberships
    const extraUser = await addUser("member@league-a.ma", "admin");
    const esc = await api("POST", "/api/v1/memberships", {
      session: tokA,
      body: { userId: extraUser, orgType: "league", orgId: leagueA.id, template: "federation_staff" },
    });
    expect(esc.status).toBe(403);

    const crossMem = await api("POST", "/api/v1/memberships", {
      session: tokA,
      body: { userId: extraUser, orgType: "league", orgId: leagueB.id, template: "appointment_officer" },
    });
    expect(crossMem.status).toBe(404);

    // Revoke delegation
    const rev = await api("POST", `/api/v1/delegations/${delegation.id}/revoke`, { session: mar });
    expect(rev.status).toBe(200);
  });

  it("supports delegated fixture creation, official projection, data-quality, and outbox health", async () => {
    await addFederationSeat("MAR", "fed@mar.test");
    await addCompetition("comp-botola", "MAR");
    const homeId = await addTeam("Wydad AC", "MAR");
    const awayId = await addTeam("Raja CA", "MAR");
    const stadiumId = await addStadium("Stade Mohammed V", "Casablanca", "MAR");
    await addOfficial("ref-mar-1", "MAR", { kind: "referee" });
    await addOfficial("ar-mar-1", "MAR", { kind: "assistant" });
    await addOfficial("ar-mar-2", "MAR", { kind: "assistant" });
    await addOfficial("ref-mar-2", "MAR", { kind: "referee" });

    const fed = await login("fed@mar.test");

    // Outbox includes provider health without secrets
    const outbox = await api("GET", "/api/v1/notifications/outbox", { session: fed });
    expect(outbox.status).toBe(200);
    expect(typeof outbox.json.provider.emailConfigured).toBe("boolean");

    const l1 = await api("POST", "/api/v1/leagues", {
      session: fed,
      body: { code: "LNFP", name: "Ligue Nationale" },
    });
    const leagueA = l1.json.league as { id: string };

    const l2 = await api("POST", "/api/v1/leagues", {
      session: fed,
      body: { code: "LNFA", name: "Ligue Amateur" },
    });
    const leagueB = l2.json.league as { id: string };

    const delRes2 = await api("POST", "/api/v1/delegations", {
      session: fed,
      body: {
        leagueId: leagueA.id,
        competitionId: "comp-botola",
        actions: ["fixtures.manage", "appointments.propose", "appointments.validate", "appointments.publish"],
        payerType: "league",
        effectiveFrom: "2026-07-01",
      },
    });
    expect(delRes2.status).toBe(201);

    await api("POST", "/api/v1/users", {
      session: fed,
      body: { email: "a@lnfp.ma", name: "LNFP", role: "league", leagueId: leagueA.id, template: "league_admin", password: "Password!2026" },
    });
    const aInit = await login("a@lnfp.ma", "Password!2026");
    await api("POST", "/api/v1/auth/change-password", {
      session: aInit,
      body: { currentPassword: "Password!2026", newPassword: "Password!2027" },
    });
    const tokA = await login("a@lnfp.ma", "Password!2027");

    await api("POST", "/api/v1/users", {
      session: fed,
      body: { email: "b@lnfa.ma", name: "LNFA", role: "league", leagueId: leagueB.id, template: "league_admin", password: "Password!2026" },
    });
    const bInit = await login("b@lnfa.ma", "Password!2026");
    await api("POST", "/api/v1/auth/change-password", {
      session: bInit,
      body: { currentPassword: "Password!2026", newPassword: "Password!2027" },
    });
    const tokB = await login("b@lnfa.ma", "Password!2027");

    // League A creates fixture on delegated competition
    const fxRes = await api("POST", "/api/v1/fixtures", {
      session: tokA,
      body: {
        competitionId: "comp-botola",
        round: 1,
        homeTeamId: homeId,
        awayTeamId: awayId,
        stadiumId,
        date: "2026-09-15",
        time: "20:00",
      },
    });
    expect(fxRes.status).toBe(201);
    const fxId = fxRes.json.fixture.id as string;

    // Sibling League B cannot see League A's fixture (404)
    const fxB = await api("GET", `/api/v1/fixtures/${fxId}`, { session: tokB });
    expect(fxB.status).toBe(404);

    // League A reads official minimal projection (no private documents/conflicts)
    const offA = await api("GET", "/api/v1/officials/ref-mar-1", { session: tokA });
    expect(offA.status).toBe(200);
    expect(offA.json.documents).toEqual([]);
    expect(offA.json.conflicts).toEqual([]);

    // League A reads scoped data-quality report
    const dq = await api("GET", "/api/v1/reports/data-quality", { session: tokA });
    expect(dq.status).toBe(200);
    expect(dq.json.scope).toBe("league");
    expect(dq.json.officials.total).toBeGreaterThanOrEqual(4);
  });
});
