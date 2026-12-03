import type { AuthUser } from "../env";

export const CAPABILITIES = [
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
  "memberships.manage",
  "delegations.manage",
  "reports.view",
  "audit.view",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

export const ROLE_TEMPLATES = {
  league_admin: [
    "fixtures.manage",
    "appointments.propose",
    "appointments.validate",
    "appointments.publish",
    "assessments.view",
    "payments.prepare",
    "payments.approve",
    "discipline.intake",
    "memberships.manage",
    "reports.view",
    "audit.view",
  ],
  commission_director: [
    "appointments.propose",
    "appointments.validate",
    "appointments.publish",
    "assessments.view",
    "reports.view",
  ],
  appointment_officer: ["fixtures.manage", "appointments.propose", "reports.view"],
  appointment_validator: ["appointments.validate", "appointments.publish", "reports.view"],
  observer: ["assessments.view"],
  assessment_reviewer: ["assessments.view", "assessments.publish", "reports.view"],
  training_officer: ["reports.view"],
  match_tagger: [],
  finance_preparer: ["payments.prepare", "reports.view"],
  finance_approver: ["payments.approve", "reports.view"],
  discipline_officer: ["discipline.intake", "discipline.decide", "reports.view"],
  auditor: ["assessments.view", "reports.view", "audit.view"],
  federation_staff: [...CAPABILITIES],
} as const satisfies Record<string, readonly Capability[]>;

export type RoleTemplate = keyof typeof ROLE_TEMPLATES;

export function capabilitiesForTemplate(template: string, custom?: string[] | null): string[] {
  const base = ROLE_TEMPLATES[template as RoleTemplate] ?? [];
  if (!custom || custom.length === 0) return [...base];
  return Array.from(new Set([...base, ...custom]));
}

export function hasCapability(user: AuthUser, cap: Capability): boolean {
  if (user.role === "admin") return true;
  if (user.role === "federation" && !user.activeWorkspace) return true;
  if (user.activeWorkspace) {
    return user.activeWorkspace.capabilities.includes(cap);
  }
  return false;
}
