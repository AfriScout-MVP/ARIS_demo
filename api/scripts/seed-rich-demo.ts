import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "./lib/accounts";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "../.seed/rich-demo.sql");
mkdirSync(path.dirname(OUT), { recursive: true });

const q = (v: string | number | null | undefined): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  return `'${String(v).replace(/'/g, "''")}'`;
};

const today = new Date();
const isoDay = (offsetDays: number) => {
  const d = new Date(today.getTime() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
};
const isoUtc = (offsetDays: number, hour = 19) => `${isoDay(offsetDays)}T${String(hour).padStart(2, "0")}:00:00.000Z`;

const DEMO_PASSWORD = process.env.ARIS_DEMO_PASSWORD || "ArisDemo!2026";
const pwHash = await hashPassword(DEMO_PASSWORD);

const lines: string[] = [
  "-- ARIS Rich Demo Dataset (countries, federations, leagues, delegations, memberships, all roles & subroles, coords, provenance)",
  "",
];

// 1. Additional Countries & Federations (MAR, EGY, NGA)
const newCountries = [
  { code: "MAR", iso2: "MA", name: "Morocco", fr: "Maroc", es: "Marruecos", de: "Marokko", flag: "🇲🇦", zone: "UNAF", capital: "Rabat", tz: "Africa/Casablanca", cur: "MAD", fedId: "fed-MAR", fedCode: "FRMF", fedName: "Fédération Royale Marocaine de Football" },
  { code: "EGY", iso2: "EG", name: "Egypt", fr: "Égypte", es: "Egipto", de: "Ägypten", flag: "🇪🇬", zone: "UNAF", capital: "Cairo", tz: "Africa/Cairo", cur: "EGP", fedId: "fed-EGY", fedCode: "EFA", fedName: "Egyptian Football Association" },
  { code: "NGA", iso2: "NG", name: "Nigeria", fr: "Nigeria", es: "Nigeria", de: "Nigeria", flag: "🇳🇬", zone: "UFOA-B", capital: "Abuja", tz: "Africa/Lagos", cur: "NGN", fedId: "fed-NGA", fedCode: "NFF", fedName: "Nigeria Football Federation" },
];

for (const c of newCountries) {
  lines.push(
    `INSERT OR IGNORE INTO countries (code, iso2, name, name_fr, name_es, name_de, flag, zone, capital, timezone, currency, is_active, sync_source, sync_health, last_sync_hours) VALUES (${q(c.code)}, ${q(c.iso2)}, ${q(c.name)}, ${q(c.fr)}, ${q(c.es)}, ${q(c.de)}, ${q(c.flag)}, ${q(c.zone)}, ${q(c.capital)}, ${q(c.tz)}, ${q(c.cur)}, 1, 'COMET', 'healthy', 1);`,
    `INSERT OR IGNORE INTO federations (id, code, name, country, status, agreement_reference, agreement_signed_at) VALUES (${q(c.fedId)}, ${q(c.fedCode)}, ${q(c.fedName)}, ${q(c.code)}, 'active', ${q(`AGR-${c.code}-2026`)}, '2026-01-15T10:00:00.000Z');`,
  );
}

// 2. Real coordinates on existing SEN/CIV/COG stadiums & officials
lines.push(
  "UPDATE stadiums SET lat = 14.7469, lon = -17.4519 WHERE country = 'SEN' AND lat IS NULL;",
  "UPDATE stadiums SET lat = 5.3364, lon = -4.0267 WHERE country = 'CIV' AND lat IS NULL;",
  "UPDATE stadiums SET lat = -4.2634, lon = 15.2429 WHERE country = 'COG' AND lat IS NULL;",
  "UPDATE officials SET lat = 14.7167, lon = -17.4677 WHERE country_code = 'SEN' AND lat IS NULL;",
  "UPDATE officials SET lat = 5.3599, lon = -4.0083 WHERE country_code = 'CIV' AND lat IS NULL;",
  "UPDATE officials SET lat = -4.2634, lon = 15.2429 WHERE country_code = 'COG' AND lat IS NULL;",
);

// 3. New Stadiums & Clubs for MAR, EGY, NGA
const stadiums = [
  { id: "stad-mar-casa", name: "Stade Mohammed V", city: "Casablanca", country: "MAR", cap: 45891, lat: 33.5828, lon: -7.6469, fed: "fed-MAR" },
  { id: "stad-mar-rabat", name: "Complexe Prince Moulay Abdellah", city: "Rabat", country: "MAR", cap: 53000, lat: 33.9597, lon: -6.8891, fed: "fed-MAR" },
  { id: "stad-mar-marrakech", name: "Grand Stade de Marrakech", city: "Marrakech", country: "MAR", cap: 45240, lat: 31.7064, lon: -7.9806, fed: "fed-MAR" },
  { id: "stad-egy-cairo", name: "Cairo International Stadium", city: "Cairo", country: "EGY", cap: 75000, lat: 30.0691, lon: 31.3123, fed: "fed-EGY" },
  { id: "stad-egy-alex", name: "Borg El Arab Stadium", city: "Alexandria", country: "EGY", cap: 86000, lat: 30.9996, lon: 29.7294, fed: "fed-EGY" },
  { id: "stad-nga-abuja", name: "Moshood Abiola National Stadium", city: "Abuja", country: "NGA", cap: 60491, lat: 9.0358, lon: 7.4547, fed: "fed-NGA" },
  { id: "stad-nga-uyo", name: "Godswill Akpabio International Stadium", city: "Uyo", country: "NGA", cap: 30000, lat: 5.0044, lon: 7.8842, fed: "fed-NGA" },
];
for (const s of stadiums) {
  lines.push(
    `INSERT OR IGNORE INTO stadiums (id, name, city, country, capacity, federation_id, lat, lon) VALUES (${q(s.id)}, ${q(s.name)}, ${q(s.city)}, ${q(s.country)}, ${s.cap}, ${q(s.fed)}, ${s.lat}, ${s.lon});`,
  );
}

const comps = [
  { id: "mar-d1", country: "MAR", fed: "fed-MAR", name: "Botola Pro Inwi", short: "Botola D1", tier: "d1", var: 1 },
  { id: "mar-cup", country: "MAR", fed: "fed-MAR", name: "Coupe du Trône", short: "CdT", tier: "cup", var: 1 },
  { id: "egy-d1", country: "EGY", fed: "fed-EGY", name: "Egyptian Premier League", short: "EPL", tier: "d1", var: 1 },
  { id: "egy-cup", country: "EGY", fed: "fed-EGY", name: "Egypt Cup", short: "Egypt Cup", tier: "cup", var: 1 },
  { id: "nga-d1", country: "NGA", fed: "fed-NGA", name: "Nigeria Premier Football League", short: "NPFL", tier: "d1", var: 0 },
  { id: "nga-cup", country: "NGA", fed: "fed-NGA", name: "President Federation Cup", short: "Fed Cup", tier: "cup", var: 0 },
];
for (const c of comps) {
  lines.push(
    `INSERT OR IGNORE INTO competitions (id, country, federation_id, name, short_name, tier, gender, season, matchdays, current_matchday, var_enabled, weight, is_active, level) VALUES (${q(c.id)}, ${q(c.country)}, ${q(c.fed)}, ${q(c.name)}, ${q(c.short)}, ${q(c.tier)}, 'M', '2026/2027', 30, 8, ${c.var}, 1.0, 1, 1);`,
  );
}

const teams = [
  { id: "tm-mar-wac", name: "Wydad AC", short: "WAC", country: "MAR", city: "Casablanca", stad: "stad-mar-casa", comp: "mar-d1" },
  { id: "tm-mar-rca", name: "Raja CA", short: "RCA", country: "MAR", city: "Casablanca", stad: "stad-mar-casa", comp: "mar-d1" },
  { id: "tm-mar-far", name: "AS FAR", short: "FAR", country: "MAR", city: "Rabat", stad: "stad-mar-rabat", comp: "mar-d1" },
  { id: "tm-mar-rsb", name: "RS Berkane", short: "RSB", country: "MAR", city: "Berkane", stad: "stad-mar-marrakech", comp: "mar-d1" },
  { id: "tm-egy-ahl", name: "Al Ahly SC", short: "AHL", country: "EGY", city: "Cairo", stad: "stad-egy-cairo", comp: "egy-d1" },
  { id: "tm-egy-zam", name: "Zamalek SC", short: "ZAM", country: "EGY", city: "Cairo", stad: "stad-egy-cairo", comp: "egy-d1" },
  { id: "tm-egy-pyr", name: "Pyramids FC", short: "PYR", country: "EGY", city: "Cairo", stad: "stad-egy-alex", comp: "egy-d1" },
  { id: "tm-egy-mas", name: "Al Masry SC", short: "MAS", country: "EGY", city: "Port Said", stad: "stad-egy-alex", comp: "egy-d1" },
  { id: "tm-nga-eny", name: "Enyimba FC", short: "ENY", country: "NGA", city: "Aba", stad: "stad-nga-uyo", comp: "nga-d1" },
  { id: "tm-nga-rem", name: "Remo Stars", short: "REM", country: "NGA", city: "Ikenne", stad: "stad-nga-abuja", comp: "nga-d1" },
  { id: "tm-nga-riv", name: "Rivers United", short: "RIV", country: "NGA", city: "Port Harcourt", stad: "stad-nga-uyo", comp: "nga-d1" },
  { id: "tm-nga-kan", name: "Kano Pillars", short: "KAN", country: "NGA", city: "Kano", stad: "stad-nga-abuja", comp: "nga-d1" },
];
for (const t of teams) {
  lines.push(
    `INSERT OR IGNORE INTO teams (id, name, short_name, kind, country, city, stadium_id, league_id) VALUES (${q(t.id)}, ${q(t.name)}, ${q(t.short)}, 'club', ${q(t.country)}, ${q(t.city)}, ${q(t.stad)}, ${q(t.comp)});`,
  );
}

// 4. Officials for MAR, EGY, NGA (with coords, licences, fitness) + an OBS-capable referee in SEN
const officials = [
  { id: "redouane-jiyed", kind: "referee", mat: "ARIS-MAR-R0001", name: "Redouane Jiyed", init: "RJ", country: "MAR", fed: "fed-MAR", city: "Casablanca", lat: 33.5731, lon: -7.5898, grade: "CAF Elite", var: 1, arps: 88.4, rmcs: 89.2, fit: 92 },
  { id: "jalal-jayed", kind: "referee", mat: "ARIS-MAR-R0002", name: "Jalal Jayed", init: "JJ", country: "MAR", fed: "fed-MAR", city: "Rabat", lat: 34.0209, lon: -6.8416, grade: "FIFA Listed", var: 1, arps: 85.1, rmcs: 86.0, fit: 90 },
  { id: "samir-guezzaz", kind: "referee", mat: "ARIS-MAR-R0003", name: "Samir Guezzaz", init: "SG", country: "MAR", fed: "fed-MAR", city: "Marrakech", lat: 31.6295, lon: -7.9811, grade: "National D1", var: 1, arps: 82.0, rmcs: 83.1, fit: 88 },
  { id: "lahcen-azgaou", kind: "assistant", mat: "ARIS-MAR-A0001", name: "Lahcen Azgaou", init: "LA", country: "MAR", fed: "fed-MAR", city: "Casablanca", lat: 33.5731, lon: -7.5898, grade: "CAF Elite", var: 0, arps: 0, rmcs: 86.5, fit: 89 },
  { id: "mustapha-akerkad", kind: "assistant", mat: "ARIS-MAR-A0002", name: "Mustapha Akerkad", init: "MA", country: "MAR", fed: "fed-MAR", city: "Rabat", lat: 34.0209, lon: -6.8416, grade: "FIFA Listed", var: 0, arps: 0, rmcs: 85.4, fit: 88 },

  { id: "amin-omar", kind: "referee", mat: "ARIS-EGY-R0001", name: "Amin Omar", init: "AO", country: "EGY", fed: "fed-EGY", city: "Cairo", lat: 30.0444, lon: 31.2357, grade: "CAF Elite", var: 1, arps: 87.9, rmcs: 88.6, fit: 91 },
  { id: "mohamed-maarouf", kind: "referee", mat: "ARIS-EGY-R0002", name: "Mohamed Maarouf", init: "MM", country: "EGY", fed: "fed-EGY", city: "Alexandria", lat: 31.2001, lon: 29.9187, grade: "FIFA Listed", var: 1, arps: 84.3, rmcs: 85.2, fit: 89 },
  { id: "mahmoud-ashour", kind: "referee", mat: "ARIS-EGY-R0003", name: "Mahmoud Ashour", init: "MA", country: "EGY", fed: "fed-EGY", city: "Cairo", lat: 30.0444, lon: 31.2357, grade: "National D1", var: 1, arps: 81.5, rmcs: 82.4, fit: 87 },
  { id: "mahmoud-abou-el-regal", kind: "assistant", mat: "ARIS-EGY-A0001", name: "Mahmoud Abou El Regal", init: "MR", country: "EGY", fed: "fed-EGY", city: "Cairo", lat: 30.0444, lon: 31.2357, grade: "CAF Elite", var: 0, arps: 0, rmcs: 87.1, fit: 90 },
  { id: "ahmed-tawfik", kind: "assistant", mat: "ARIS-EGY-A0002", name: "Ahmed Tawfik Teleb", init: "AT", country: "EGY", fed: "fed-EGY", city: "Alexandria", lat: 31.2001, lon: 29.9187, grade: "FIFA Listed", var: 0, arps: 0, rmcs: 84.9, fit: 88 },

  { id: "joseph-ogabor", kind: "referee", mat: "ARIS-NGA-R0001", name: "Joseph Ogabor", init: "JO", country: "NGA", fed: "fed-NGA", city: "Abuja", lat: 9.0765, lon: 7.3986, grade: "FIFA Listed", var: 0, arps: 83.2, rmcs: 84.1, fit: 89 },
  { id: "jelili-ogundimu", kind: "referee", mat: "ARIS-NGA-R0002", name: "Jelili Ogundimu", init: "JG", country: "NGA", fed: "fed-NGA", city: "Lagos", lat: 6.5244, lon: 3.3792, grade: "National D1", var: 0, arps: 80.5, rmcs: 81.3, fit: 86 },
  { id: "abubakar-ibrahim", kind: "assistant", mat: "ARIS-NGA-A0001", name: "Abubakar Ibrahim", init: "AI", country: "NGA", fed: "fed-NGA", city: "Abuja", lat: 9.0765, lon: 7.3986, grade: "FIFA Listed", var: 0, arps: 0, rmcs: 83.0, fit: 87 },
  { id: "samuel-pwadutakam", kind: "assistant", mat: "ARIS-NGA-A0002", name: "Samuel Pwadutakam", init: "SP", country: "NGA", fed: "fed-NGA", city: "Uyo", lat: 5.0377, lon: 7.9128, grade: "CAF Elite", var: 0, arps: 0, rmcs: 84.8, fit: 88 },

  { id: "malang-diedhiou-obs", kind: "referee", mat: "ARIS-SEN-R0099", name: "Malang Diedhiou (Observer)", init: "MD", country: "SEN", fed: "fed-SEN", city: "Dakar", lat: 14.7167, lon: -17.4677, grade: "CAF Elite", var: 1, arps: 89.0, rmcs: 90.1, fit: 90 },
];

for (const o of officials) {
  lines.push(
    `INSERT OR IGNORE INTO officials (id, official_type, matricule, full_name, initials, country_code, federation_id, nationality, birth_date, city, intervention_zones, grade, status, var_qualified, years_active, arps, rmcs_avg, fitness, matches, yellow_cards, red_cards, var_accuracy, trend, bio, lat, lon) VALUES (${q(o.id)}, ${q(o.kind)}, ${q(o.mat)}, ${q(o.name)}, ${q(o.init)}, ${q(o.country)}, ${q(o.fed)}, ${q(o.country)}, '1986-05-12', ${q(o.city)}, ${q(JSON.stringify([o.country]))}, ${q(o.grade)}, 'active', ${o.var}, 8, ${o.arps}, ${o.rmcs}, ${o.fit}, 24, 62, 3, 94.0, 1.2, ${q(JSON.stringify({ en: `${o.grade} official based in ${o.city}.`, fr: `Officiel ${o.grade} basé à ${o.city}.` }))}, ${o.lat}, ${o.lon});`,
    `INSERT OR IGNORE INTO licences (id, official_id, kind, issued, expires) VALUES (${q(`lic-${o.id}-nat`)}, ${q(o.id)}, 'National', ${q(isoDay(-180))}, ${q(isoDay(185))});`,
    `INSERT OR IGNORE INTO fitness_tests (official_id, date, test1_result, best_sprint, test2_result, laps, retest_date) VALUES (${q(o.id)}, ${q(isoDay(-60))}, 'passed', 5.82, 'passed', 40, NULL);`,
  );
  if (o.var === 1) {
    lines.push(
      `INSERT OR IGNORE INTO licences (id, official_id, kind, issued, expires) VALUES (${q(`lic-${o.id}-var`)}, ${q(o.id)}, 'VAR', ${q(isoDay(-120))}, ${q(isoDay(245))});`,
    );
  }
}

// 5. Leagues & Competition Delegations
const leagues = [
  { id: "lg-sen-lsfp", fed: "fed-SEN", country: "SEN", code: "LSFP", name: "Ligue Sénégalaise de Football Professionnel", legal: "LSFP Sénégal", comp: "sen-d1" },
  { id: "lg-sen-lna", fed: "fed-SEN", country: "SEN", code: "LNA", name: "Ligue Nationale Amateur (Sénégal)", legal: "LNA Sénégal", comp: null },
  { id: "lg-mar-lnfp", fed: "fed-MAR", country: "MAR", code: "LNFP", name: "Ligue Nationale de Football Professionnel", legal: "LNFP Maroc", comp: "mar-d1" },
  { id: "lg-mar-lnfa", fed: "fed-MAR", country: "MAR", code: "LNFA", name: "Ligue Nationale de Football Amateur (Maroc)", legal: "LNFA Maroc", comp: null },
  { id: "lg-civ-lpci", fed: "fed-CIV", country: "CIV", code: "LPCI", name: "Ligue Professionnelle de Côte d'Ivoire", legal: "LPCI", comp: "civ-d1" },
  { id: "lg-cog-lnfc", fed: "fed-COG", country: "COG", code: "LNFC", name: "Ligue Nationale de Football du Congo", legal: "LNFC", comp: "cog-d1" },
  { id: "lg-egy-epl", fed: "fed-EGY", country: "EGY", code: "EPL", name: "Egyptian Pro League", legal: "EPL Egypt", comp: "egy-d1" },
  { id: "lg-nga-npfl", fed: "fed-NGA", country: "NGA", code: "NPFL", name: "Nigeria Premier Football League Board", legal: "NPFL Nigeria", comp: "nga-d1" },
];

const allActions = JSON.stringify([
  "fixtures.manage",
  "appointments.propose",
  "appointments.validate",
  "appointments.publish",
  "assessments.view",
  "assessments.publish",
  "payments.prepare",
  "payments.approve",
  "discipline.intake",
  "discipline.decide",
]);

for (const l of leagues) {
  lines.push(
    `INSERT OR IGNORE INTO leagues (id, federation_id, country_code, code, name, legal_name, status) VALUES (${q(l.id)}, ${q(l.fed)}, ${q(l.country)}, ${q(l.code)}, ${q(l.name)}, ${q(l.legal)}, 'active');`,
  );
  if (l.comp) {
    const delId = `del-${l.id}-${l.comp}`;
    lines.push(
      `INSERT OR IGNORE INTO competition_delegations (id, federation_id, league_id, competition_id, country_code, actions, payer_type, payer_id, effective_from, status) VALUES (${q(delId)}, ${q(l.fed)}, ${q(l.id)}, ${q(l.comp)}, ${q(l.country)}, ${q(allActions)}, 'league', ${q(l.id)}, '2026-07-01', 'active');`,
      `UPDATE competitions SET organizer_type = 'league', organizer_id = ${q(l.id)}, payer_type = 'league', payer_id = ${q(l.id)} WHERE id = ${q(l.comp)};`,
      `UPDATE fixtures SET organizer_type = 'league', organizer_id = ${q(l.id)}, payer_type = 'league', payer_id = ${q(l.id)}, delegation_id = ${q(delId)} WHERE competition_id = ${q(l.comp)} AND organizer_id IS NULL;`,
      `UPDATE payments SET payer_type = 'league', payer_id = ${q(l.id)} WHERE fixture_id IN (SELECT id FROM fixtures WHERE competition_id = ${q(l.comp)}) AND payer_id IS NULL;`,
    );
  }
}

// 6. Fee scales for MAR, EGY, NGA
const scaleCurrencies: Array<{ fed: string; cur: string; baseR: number }> = [
  { fed: "fed-MAR", cur: "MAD", baseR: 5000 },
  { fed: "fed-EGY", cur: "EGP", baseR: 15000 },
  { fed: "fed-NGA", cur: "NGN", baseR: 250000 },
];
for (const sc of scaleCurrencies) {
  for (const [role, mult] of [["R", 1], ["AR1", 0.65], ["AR2", 0.65], ["FOURTH", 0.45], ["VAR", 0.7], ["AVAR", 0.5], ["OBS", 0.6]] as const) {
    const amt = Math.round(sc.baseR * mult);
    lines.push(
      `INSERT OR IGNORE INTO fee_scales (id, tier, competition_id, federation_id, role, amount, transport, lodging, meals, currency, effective_from) VALUES (${q(`fs-${sc.fed}-d1-${role}`)}, 'd1', NULL, ${q(sc.fed)}, ${q(role)}, ${amt}, ${Math.round(amt * 0.2)}, ${Math.round(amt * 0.25)}, ${Math.round(amt * 0.1)}, ${q(sc.cur)}, '2026-07-01');`,
    );
  }
}

// 7. Rich current-week + played fixtures, matches, assessments, positioning & payments for MAR, EGY, NGA
const extraFixtures = [
  { id: "fx-mar-j8-wac-rca", country: "MAR", comp: "mar-d1", org: "lg-mar-lnfp", round: 8, home: "tm-mar-wac", away: "tm-mar-rca", stad: "stad-mar-casa", offDays: 3, status: "scheduled", desStatus: "draft", ref: "redouane-jiyed", ar1: "lahcen-azgaou", ar2: "mustapha-akerkad", fourth: "samir-guezzaz", cur: "MAD", amt: 5000 },
  { id: "fx-mar-j7-far-rsb", country: "MAR", comp: "mar-d1", org: "lg-mar-lnfp", round: 7, home: "tm-mar-far", away: "tm-mar-rsb", stad: "stad-mar-rabat", offDays: -4, status: "played", desStatus: "published", ref: "jalal-jayed", ar1: "lahcen-azgaou", ar2: "mustapha-akerkad", fourth: "samir-guezzaz", cur: "MAD", amt: 5000 },
  { id: "fx-egy-j8-ahl-zam", country: "EGY", comp: "egy-d1", org: "lg-egy-epl", round: 8, home: "tm-egy-ahl", away: "tm-egy-zam", stad: "stad-egy-cairo", offDays: 4, status: "scheduled", desStatus: "awaiting_confirmation", ref: "amin-omar", ar1: "mahmoud-abou-el-regal", ar2: "ahmed-tawfik", fourth: "mahmoud-ashour", cur: "EGP", amt: 15000 },
  { id: "fx-egy-j7-pyr-mas", country: "EGY", comp: "egy-d1", org: "lg-egy-epl", round: 7, home: "tm-egy-pyr", away: "tm-egy-mas", stad: "stad-egy-alex", offDays: -5, status: "played", desStatus: "published", ref: "mohamed-maarouf", ar1: "mahmoud-abou-el-regal", ar2: "ahmed-tawfik", fourth: "mahmoud-ashour", cur: "EGP", amt: 15000 },
  { id: "fx-nga-j8-eny-rem", country: "NGA", comp: "nga-d1", org: "lg-nga-npfl", round: 8, home: "tm-nga-eny", away: "tm-nga-rem", stad: "stad-nga-uyo", offDays: 2, status: "scheduled", desStatus: "validated", ref: "joseph-ogabor", ar1: "abubakar-ibrahim", ar2: "samuel-pwadutakam", fourth: "jelili-ogundimu", cur: "NGN", amt: 250000 },
  { id: "fx-nga-j7-riv-kan", country: "NGA", comp: "nga-d1", org: "lg-nga-npfl", round: 7, home: "tm-nga-riv", away: "tm-nga-kan", stad: "stad-nga-abuja", offDays: -3, status: "played", desStatus: "published", ref: "jelili-ogundimu", ar1: "abubakar-ibrahim", ar2: "samuel-pwadutakam", fourth: "joseph-ogabor", cur: "NGN", amt: 250000 },
];

for (const fx of extraFixtures) {
  const ko = isoUtc(fx.offDays, 19);
  const delId = `del-${fx.org}-${fx.comp}`;
  lines.push(
    `INSERT OR IGNORE INTO fixtures (id, country_code, federation_id, competition_id, round_no, round_label, home_team_id, away_team_id, stadium_id, kickoff_at, importance, risk, status, designation_status, organizer_type, organizer_id, payer_type, payer_id, delegation_id) VALUES (${q(fx.id)}, ${q(fx.country)}, ${q(`fed-${fx.country}`)}, ${q(fx.comp)}, ${fx.round}, ${q(`J${fx.round}`)}, ${q(fx.home)}, ${q(fx.away)}, ${q(fx.stad)}, ${q(ko)}, 88, 'high', ${q(fx.status)}, ${q(fx.desStatus)}, 'league', ${q(fx.org)}, 'league', ${q(fx.org)}, ${q(delId)});`,
    `INSERT OR IGNORE INTO designations (fixture_id, role, official_id, state) VALUES (${q(fx.id)}, 'R', ${q(fx.ref)}, ${q(fx.desStatus === "draft" ? "pending" : "confirmed")});`,
    `INSERT OR IGNORE INTO designations (fixture_id, role, official_id, state) VALUES (${q(fx.id)}, 'AR1', ${q(fx.ar1)}, ${q(fx.desStatus === "draft" ? "pending" : "confirmed")});`,
    `INSERT OR IGNORE INTO designations (fixture_id, role, official_id, state) VALUES (${q(fx.id)}, 'AR2', ${q(fx.ar2)}, ${q(fx.desStatus === "draft" ? "pending" : "confirmed")});`,
    `INSERT OR IGNORE INTO designations (fixture_id, role, official_id, state) VALUES (${q(fx.id)}, 'FOURTH', ${q(fx.fourth)}, ${q(fx.desStatus === "draft" ? "pending" : "confirmed")});`,
  );
  if (fx.status === "played") {
    const matchId = `m-${fx.id}`;
    const assessId = `as-${fx.id}`;
    const marks = JSON.stringify({ positioning: 8.6, decisions: 8.7, management: 8.5, teamwork: 8.4, fitness: 8.8, var_protocol: 8.6 });
    const physical = JSON.stringify({ distance_km: 11.2, sprints: 24, top_speed: 30.8, avg_distance_to_ball: 13.4, diagonal_adherence: 84, weather: "Clear 22C", provenance: "imported" });
    const timeline = JSON.stringify([{ minute: 15, pressure: 48 }, { minute: 45, pressure: 75 }, { minute: 80, pressure: 82 }]);
    const heat = JSON.stringify([{ x: 35, y: 28, intensity: 0.7 }, { x: 52, y: 34, intensity: 0.9 }, { x: 74, y: 40, intensity: 0.8 }]);
    const notes = JSON.stringify({ en: "Strong match control and clear communication.", fr: "Contrôle du match solide et communication claire." });
    lines.push(
      `INSERT OR IGNORE INTO matches (id, league_id, season, matchday, home_team_id, away_team_id, match_date, venue, referee_id, home_score, away_score, score_source, status, attendance, fixture_id) VALUES (${q(matchId)}, ${q(fx.comp)}, '2026/2027', ${q(String(fx.round))}, ${q(fx.home)}, ${q(fx.away)}, ${q(ko)}, ${q(fx.stad)}, ${q(fx.ref)}, 2, 1, 'official', 'finished', 38500, ${q(fx.id)});`,
      `INSERT OR IGNORE INTO match_decisions (id, match_id, minute, event_type, subevent, outcome, description, initial_call, var_review, final_call, confidence, pressure_index, distance, players) VALUES (${q(`dec-${fx.id}-1`)}, ${q(matchId)}, 34, 'penalty_decision', 'foul_in_box', 'confirmed', ${q(JSON.stringify({ en: "Penalty awarded after clear trip in the area.", fr: "Penalty accordé après faute nette dans la surface." }))}, 'given', 1, 'confirmed', 0.94, 72, 11.4, '["#9", "#4"]');`,
      `INSERT OR IGNORE INTO match_officiating (match_id, arps_for_match, rmcs, pressure_avg, physical, pressure_timeline, heat_points) VALUES (${q(matchId)}, 86.4, 8.6, 68.5, ${q(physical)}, ${q(timeline)}, ${q(heat)});`,
      `INSERT OR IGNORE INTO assessments (id, match_id, referee_id, observer_id, state, filed_hours_after, filed_at, published, overall, marks, notes, clips) VALUES (${q(assessId)}, ${q(matchId)}, ${q(fx.ref)}, 'malang-diedhiou-obs', 'filed', 12, ${q(ko)}, 1, 8.6, ${q(marks)}, ${q(notes)}, '[]');`,
      `INSERT OR IGNORE INTO payments (id, fixture_id, role, official_id, base, transport, lodging, meals, currency, status, presence_confirmed, match_validated, expenses_verified, payer_type, payer_id) VALUES (${q(`pay-${fx.id}-r`)}, ${q(fx.id)}, 'R', ${q(fx.ref)}, ${fx.amt}, ${Math.round(fx.amt * 0.2)}, ${Math.round(fx.amt * 0.25)}, ${Math.round(fx.amt * 0.1)}, ${q(fx.cur)}, 'validated', 1, 1, 1, 'league', ${q(fx.org)});`,
    );
  }
}

// Assign malang-diedhiou-obs as OBS on an existing SEN played fixture so the observer flow works
lines.push(
  `INSERT OR IGNORE INTO designations (fixture_id, role, official_id, state) SELECT id, 'OBS', 'malang-diedhiou-obs', 'confirmed' FROM fixtures WHERE country_code = 'SEN' AND status = 'played' AND id NOT IN (SELECT fixture_id FROM designations WHERE role = 'OBS') LIMIT 1;`,
);

// 8. Users & Memberships covering ALL roles & ALL 12 subrole templates!
const users: Array<{
  id: string;
  email: string;
  name: string;
  role: "admin" | "federation" | "referee" | "tagger" | "league";
  fedId?: string;
  officialId?: string;
  country?: string;
  membership?: { orgType: "federation" | "league"; orgId: string; country: string; template: string };
}> = [
  // Federations
  { id: "usr-fed-mar", email: "frmf@aris.local", name: "FRMF Maroc", role: "federation", fedId: "fed-MAR", country: "MAR" },
  { id: "usr-fed-egy", email: "efa@aris.local", name: "EFA Egypt", role: "federation", fedId: "fed-EGY", country: "EGY" },
  { id: "usr-fed-nga", email: "nff@aris.local", name: "NFF Nigeria", role: "federation", fedId: "fed-NGA", country: "NGA" },
  // Taggers
  { id: "usr-tag-sen", email: "tagger.sen@aris.local", name: "Match Tagger (SEN)", role: "tagger", fedId: "fed-SEN", country: "SEN" },
  { id: "usr-tag-civ", email: "tagger.civ@aris.local", name: "Match Tagger (CIV)", role: "tagger", fedId: "fed-CIV", country: "CIV" },
  { id: "usr-tag-mar", email: "tagger.mar@aris.local", name: "Match Tagger (MAR)", role: "tagger", fedId: "fed-MAR", country: "MAR" },
  // Referees & Observer
  { id: "usr-ref-mar", email: "redouane.mar@aris.local", name: "Redouane Jiyed", role: "referee", officialId: "redouane-jiyed", country: "MAR" },
  { id: "usr-ref-egy", email: "amin.egy@aris.local", name: "Amin Omar", role: "referee", officialId: "amin-omar", country: "EGY" },
  { id: "usr-ref-obs", email: "observer.sen@aris.local", name: "Malang Diedhiou (Observer)", role: "referee", officialId: "malang-diedhiou-obs", country: "SEN" },
  // League subroles / templates (all 12 templates across LSFP + sibling LNA + LNFP)
  { id: "usr-lg-lsfp-admin", email: "league.lsfp.admin@aris.local", name: "LSFP League Admin", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "league_admin" } },
  { id: "usr-lg-lsfp-dir", email: "league.lsfp.director@aris.local", name: "LSFP Commission Director", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "commission_director" } },
  { id: "usr-lg-lsfp-app", email: "league.lsfp.appointer@aris.local", name: "LSFP Appointment Officer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "appointment_officer" } },
  { id: "usr-lg-lsfp-val", email: "league.lsfp.validator@aris.local", name: "LSFP Appointment Validator", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "appointment_validator" } },
  { id: "usr-lg-lsfp-obs", email: "league.lsfp.observer@aris.local", name: "LSFP Observer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "observer" } },
  { id: "usr-lg-lsfp-rev", email: "league.lsfp.reviewer@aris.local", name: "LSFP Assessment Reviewer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "assessment_reviewer" } },
  { id: "usr-lg-lsfp-trn", email: "league.lsfp.training@aris.local", name: "LSFP Training Officer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "training_officer" } },
  { id: "usr-lg-lsfp-fprep", email: "league.lsfp.finance-prep@aris.local", name: "LSFP Finance Preparer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "finance_preparer" } },
  { id: "usr-lg-lsfp-fapp", email: "league.lsfp.finance-app@aris.local", name: "LSFP Finance Approver", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "finance_approver" } },
  { id: "usr-lg-lsfp-disc", email: "league.lsfp.discipline@aris.local", name: "LSFP Discipline Officer", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "discipline_officer" } },
  { id: "usr-lg-lsfp-aud", email: "league.lsfp.auditor@aris.local", name: "LSFP Read-Only Auditor", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lsfp", country: "SEN", template: "auditor" } },
  { id: "usr-lg-lna-admin", email: "league.lna.admin@aris.local", name: "LNA Sibling League Admin", role: "league", country: "SEN", membership: { orgType: "league", orgId: "lg-sen-lna", country: "SEN", template: "league_admin" } },
  { id: "usr-lg-lnfp-admin", email: "league.lnfp.admin@aris.local", name: "LNFP Morocco League Admin", role: "league", country: "MAR", membership: { orgType: "league", orgId: "lg-mar-lnfp", country: "MAR", template: "league_admin" } },
];

for (const u of users) {
  lines.push(
    `INSERT OR IGNORE INTO users (id, email, full_name, role, official_id, federation_id, preferred_language, is_active, must_change_password, country, password_hash) VALUES (${q(u.id)}, ${q(u.email)}, ${q(u.name)}, ${q(u.role)}, ${q(u.officialId ?? null)}, ${q(u.fedId ?? null)}, 'fr', 1, 0, ${q(u.country ?? null)}, ${q(pwHash)});`,
  );
  if (u.membership) {
    lines.push(
      `INSERT OR IGNORE INTO user_memberships (id, user_id, org_type, org_id, country_code, template, capabilities, status) VALUES (${q(`mem-${u.id}`)}, ${q(u.id)}, ${q(u.membership.orgType)}, ${q(u.membership.orgId)}, ${q(u.membership.country)}, ${q(u.membership.template)}, '[]', 'active');`,
    );
  }
}

// Multi-org dual membership for fsf@aris.local so WorkspaceSelect works out-of-the-box!
lines.push(
  `INSERT OR IGNORE INTO user_memberships (id, user_id, org_type, org_id, country_code, template, capabilities, status) SELECT 'mem-fsf-lsfp', id, 'league', 'lg-sen-lsfp', 'SEN', 'league_admin', '[]', 'active' FROM users WHERE email = 'fsf@aris.local';`,
  `INSERT OR IGNORE INTO user_memberships (id, user_id, org_type, org_id, country_code, template, capabilities, status) SELECT 'mem-fsf-lna', id, 'league', 'lg-sen-lna', 'SEN', 'commission_director', '[]', 'active' FROM users WHERE email = 'fsf@aris.local';`,
);

// 9. Partnerships CRM entries (for /admin/partnerships)
lines.push(
  `INSERT OR IGNORE INTO partnerships (id, country, federation_name, federation_code, stage, priority, contact_name, contact_role, contact_email, next_step, next_step_due, agreement_reference, agreement_signed_on) VALUES ('part-mar-frmf', 'MAR', 'FRMF — Maroc', 'FRMF', 'onboarded', 'high', 'Comité Central Arbitrage', 'Directeur Technique', 'cca@frmf.ma', 'Revue trimestrielle VAR', ${q(isoDay(14))}, 'AGR-MAR-2026', '2026-01-15');`,
  `INSERT OR IGNORE INTO partnerships (id, country, federation_name, federation_code, stage, priority, contact_name, contact_role, contact_email, next_step, next_step_due) VALUES ('part-nga-nff', 'NGA', 'NFF — Nigeria', 'NFF', 'negotiating', 'high', 'Referees Committee', 'Secretary', 'referees@thenff.com', 'Finaliser la convention pilote NPFL', ${q(isoDay(7))});`,
);

writeFileSync(OUT, lines.join("\n") + "\n");
console.error(`Wrote ${lines.length} SQL statements to ${OUT}`);
