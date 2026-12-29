import type { P } from "./model";
import type { Key } from "./i18n";
// The posting check (docs/vacancy-check): the agent runner opens the page and
// writes the result; the app only shows it. Everything in a result except its
// codes is text from a foreign page, so it is only ever rendered as text.
export type Verdict = "open" | "closed" | "doubtful" | "unknown";
export type Check = {
  at: string;
  verdict: Verdict;
  url: string;
  problem: string;
  reasons: { code: string; quote: string }[];
  facts: Record<string, unknown>;
};
export type Checks = {
  latest: Record<string, Check>;
  pending: Record<string, string>;
  kept: string[];
  employers: Record<string, Employer>;
  employerPending: Record<string, string>;
};
export const noChecks: Checks = {
  latest: {},
  pending: {},
  kept: [],
  employers: {},
  employerPending: {},
};
// The second check: the local model looks for the employer, code keeps only
// what it could prove. `url` and `company` say what was checked.
export type Outcome =
  | "confirmed"
  | "similar_job"
  | "not_listed"
  | "list_unread"
  | "not_found"
  | "complaints"
  | "no_company"
  | "unavailable";
export type Employer = {
  at: string;
  outcome: Outcome;
  url: string;
  company: string;
  proofs: { code: string; url: string; quote: string }[];
};
const verdicts: Verdict[] = ["open", "closed", "doubtful", "unknown"];
const record = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
const text = (x: unknown) => (typeof x === "string" ? x : "");
// What cannot be read is left out: the card is then simply not checked.
export function parseChecks(raw: unknown): Checks {
  const { latest, pending, kept, employers, employer_pending } = record(raw);
  const checks: Record<string, Check> = {};
  for (const [id, row] of Object.entries(record(latest))) {
    const { checked_at, result } = record(row);
    const r = record(result);
    const verdict = r.verdict as Verdict;
    if (!verdicts.includes(verdict)) continue;
    checks[id] = {
      at: text(checked_at),
      verdict,
      url: text(r.url),
      problem: text(r.problem),
      reasons: (Array.isArray(r.reasons) ? r.reasons : [])
        .map(record)
        .map((x) => ({ code: text(x.code), quote: text(x.quote) })),
      facts: record(r.facts),
    };
  }
  const found: Record<string, Employer> = {};
  for (const [id, row] of Object.entries(record(employers))) {
    const { checked_at, result } = record(row);
    const r = record(result);
    const outcome = r.outcome as Outcome;
    if (!Object.keys(outcomeKey).includes(outcome)) continue;
    found[id] = {
      at: text(checked_at),
      outcome,
      url: text(r.url),
      company: text(r.company),
      proofs: (Array.isArray(r.proofs) ? r.proofs : [])
        .map(record)
        .map((x) => ({
          code: text(x.code),
          url: text(x.url),
          quote: text(x.quote),
        })),
    };
  }
  return {
    employers: found,
    employerPending: record(employer_pending) as Record<string, string>,
    latest: checks,
    pending: record(pending) as Record<string, string>,
    kept: Array.isArray(kept) ? kept.filter((x) => typeof x === "string") : [],
  };
}
// Statuses before an application: only these cards are checked every day and
// can be archived.
export const beforeApplication = [
  "Новые",
  "Подходит",
  "Нужно проверить",
  "Нужно подать заявку",
];
// The check of the link the card has now; a result for an older link is void.
export const checkOf = (p: P, c: Checks): Check | null => {
  const check = c.latest[p.id];
  return check && check.url === (p.url ?? "") ? check : null;
};
export const isArchived = (p: P, c: Checks) =>
  checkOf(p, c)?.verdict === "closed" &&
  beforeApplication.includes(p.status) &&
  !c.kept.includes(p.id);
export const canCheck = (p: P) => /^https?:\/\//.test(p.url || "");
const reasonKeys: Record<string, Key> = {
  C1: "reasonC1",
  C2: "reasonC2",
  C3: "reasonC3",
  D1: "reasonD1",
  D2: "reasonD2",
  D3: "reasonD3",
};
export const reasonKey = (code: string): Key =>
  reasonKeys[code] ?? "reasonOther";
const problemKeys: Record<string, Key> = {
  refused: "problemRefused",
  robots: "problemRobots",
  another_page: "problemAnotherPage",
  no_link: "problemNoLink",
};
export const problemKey = (problem: string): Key =>
  problemKeys[problem] ?? "problemOther";
export const verdictKey: Record<Verdict, Key> = {
  open: "verdictOpen",
  closed: "verdictClosed",
  doubtful: "verdictDoubtful",
  unknown: "verdictUnknown",
};
export type Fact = { key: Key; vars: Record<string, string | number> };
// Facts stand next to the verdict and never decide it.
export function factsOf(check: Check, now = new Date()): Fact[] {
  const f = check.facts;
  const facts: Fact[] = [];
  const posted = text(f.posted);
  if (/^\d{4}-\d\d-\d\d$/.test(posted)) {
    const days = Math.floor(
      (now.getTime() - Date.parse(posted + "T00:00:00Z")) / 86_400_000,
    );
    facts.push({
      key: "factPosted",
      vars: { d: posted, n: Math.max(0, days) },
    });
  }
  if (text(f.valid_through))
    facts.push({ key: "factUntil", vars: { d: text(f.valid_through) } });
  if (f.employer_differs === true)
    facts.push({ key: "factEmployer", vars: { v: text(f.employer) } });
  if (f.repeated === true) facts.push({ key: "factRepeated", vars: {} });
  if (f.renewed === true) facts.push({ key: "factRenewed", vars: {} });
  return facts;
}
// Label on the card and headline in the open card.
export const outcomeKey: Record<Outcome, Key> = {
  confirmed: "employerConfirmed",
  similar_job: "employerSimilar",
  not_listed: "employerNotListed",
  list_unread: "employerListUnread",
  not_found: "employerNotFound",
  complaints: "employerComplaints",
  no_company: "employerNoCompany",
  unavailable: "employerUnavailable",
};
// What a result does and does not mean, shown under the headline.
export const outcomeNoteKey: Partial<Record<Outcome, Key>> = {
  similar_job: "noteSimilar",
  not_listed: "noteNotListed",
  list_unread: "noteListUnread",
  not_found: "noteNotFound",
  complaints: "noteComplaints",
  unavailable: "noteUnavailable",
};
const proofKeys: Record<string, Key> = {
  site: "proofSite",
  job: "proofJob",
  similar_job: "proofSimilar",
  complaint: "proofComplaint",
};
export const proofKey = (code: string): Key => proofKeys[code] ?? "reasonOther";
// A result for another company or link is void, like in checkOf.
export const employerOf = (p: P, c: Checks): Employer | null => {
  const found = c.employers[p.id];
  return found &&
    found.url === (p.url ?? "") &&
    found.company === (p.company ?? "")
    ? found
    : null;
};
export const hasCompany = (p: P) =>
  !!p.company?.trim() && p.company !== "не указано";
// The host of a web link, or "" for anything that must not become a link.
export function hostOf(url: string): string {
  try {
    const { protocol, hostname } = new URL(url);
    return /^https?:$/.test(protocol) ? hostname : "";
  } catch {
    return "";
  }
}
