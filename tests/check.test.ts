import { test } from "node:test";
import assert from "node:assert/strict";
import {
  beforeApplication,
  canCheck,
  checkOf,
  employerOf,
  factsOf,
  hasCompany,
  hostOf,
  isArchived,
  noChecks,
  outcomeKey,
  outcomeNoteKey,
  parseChecks,
  problemKey,
  proofKey,
  reasonKey,
} from "../src/check.ts";
import { statuses } from "../src/model.ts";
import { t } from "../src/i18n.ts";
const url = "https://jobs.example.org/42";
const raw = (verdict: unknown, more: object = {}) => ({
  latest: {
    "1": {
      checked_at: "2026-12-29T10:00:00Z",
      result: {
        rules: 1,
        url,
        verdict,
        http: 200,
        problem: null,
        reasons: [],
        facts: {},
        ...more,
      },
    },
  },
  pending: {},
  kept: [] as string[],
});
const card = { id: "1", title: "Gardener", status: "Новые", url };
test("a closed card is archived only before an application", () => {
  const closed = parseChecks(raw("closed"));
  assert.deepEqual(beforeApplication, statuses.slice(0, 4));
  for (const status of statuses)
    assert.equal(
      isArchived({ ...card, status }, closed),
      beforeApplication.includes(status),
      status,
    );
  for (const verdict of ["open", "doubtful", "unknown"])
    assert.equal(isArchived(card, parseChecks(raw(verdict))), false);
  assert.equal(isArchived(card, noChecks), false);
});
test("a returned card stays out of the archive", () => {
  assert.equal(
    isArchived(card, parseChecks({ ...raw("closed"), kept: ["1"] })),
    false,
  );
  assert.equal(
    isArchived(card, parseChecks({ ...raw("closed"), kept: ["2"] })),
    true,
  );
});
test("a check of another link does not count", () => {
  const closed = parseChecks(raw("closed"));
  const moved = { ...card, url: "https://jobs.example.org/43" };
  assert.equal(checkOf(moved, closed), null);
  assert.equal(isArchived(moved, closed), false);
  assert.equal(
    checkOf({ id: "1", title: "x" }, parseChecks(raw("unknown", { url: "" })))
      ?.verdict,
    "unknown",
  );
});
test("broken data never breaks the list", () => {
  for (const bad of [
    null,
    5,
    "x",
    [],
    {},
    { latest: [], pending: 1, kept: "1" },
    { latest: { "1": null } },
    raw("great"),
    raw(undefined),
  ])
    assert.deepEqual(parseChecks(bad).latest, {});
  const odd = parseChecks(
    raw("closed", { reasons: [null, { code: 5 }], facts: "x", problem: 7 }),
  ).latest["1"];
  assert.deepEqual(odd.reasons, [
    { code: "", quote: "" },
    { code: "", quote: "" },
  ]);
  assert.deepEqual([odd.facts, odd.problem], [{}, ""]);
});
test("facts are counted at the time of reading", () => {
  const facts = {
    posted: "2026-12-15",
    valid_through: "2027-01-10",
    employer: "Other",
    employer_differs: true,
    repeated: true,
  };
  const check = parseChecks(raw("open", { facts })).latest["1"];
  const found = factsOf(check, new Date("2026-12-29T15:00:00Z"));
  assert.deepEqual(
    found.map((f) => f.key),
    ["factPosted", "factUntil", "factEmployer", "factRepeated"],
  );
  assert.equal(found[0].vars.n, 14);
  assert.deepEqual(
    factsOf(
      parseChecks(raw("open", { facts: { posted: "soon", employer: "X" } }))
        .latest["1"],
    ),
    [],
  );
});
test("every code has a text in both languages", () => {
  for (const lang of ["uk", "en"] as const) {
    const reasons = ["C1", "C2", "C3", "D1", "D2", "D3", "Z9"].map((c) =>
      t(lang, reasonKey(c)),
    );
    const problems = [
      "refused",
      "robots",
      "another_page",
      "no_link",
      "other",
    ].map((c) => t(lang, problemKey(c)));
    assert.equal(new Set([...reasons, ...problems]).size, 12);
  }
});
test("only web links can be checked", () => {
  assert.equal(canCheck(card), true);
  for (const bad of ["", "ftp://a", "javascript:alert(1)"])
    assert.equal(canCheck({ ...card, url: bad }), false);
});
const employer = (outcome: unknown, more: object = {}) => ({
  employers: {
    "1": {
      checked_at: "2026-12-30T10:00:00Z",
      result: {
        rules: 1,
        url,
        company: "Example",
        outcome,
        proofs: [
          { code: "site", url: "https://example.org/", quote: "Example" },
        ],
        ...more,
      },
    },
  },
  employer_pending: { "2": "2026-12-30T10:00:00Z" },
});
test("an employer result belongs to a company and a link", () => {
  const checks = parseChecks(employer("confirmed"));
  const mine = { ...card, company: "Example" };
  assert.equal(employerOf(mine, checks)?.outcome, "confirmed");
  assert.deepEqual(employerOf(mine, checks)?.proofs, [
    { code: "site", url: "https://example.org/", quote: "Example" },
  ]);
  assert.equal(employerOf({ ...mine, company: "Other" }, checks), null);
  assert.equal(
    employerOf({ ...mine, url: "https://jobs.example.org/43" }, checks),
    null,
  );
  assert.deepEqual(Object.keys(checks.employerPending), ["2"]);
  assert.deepEqual([checks.latest, checks.pending], [{}, {}]);
});
test("an employer result never archives a card", () => {
  for (const outcome of Object.keys(outcomeKey))
    assert.equal(
      isArchived(
        { ...card, company: "Example" },
        parseChecks(employer(outcome)),
      ),
      false,
    );
});
test("broken employer data is left out", () => {
  for (const outcome of ["great", undefined, "toString", 5])
    assert.deepEqual(parseChecks(employer(outcome)).employers, {});
  assert.deepEqual(
    parseChecks(employer("not_found", { proofs: "x", company: 5 })).employers[
      "1"
    ].proofs,
    [],
  );
});
test("every employer outcome and proof has a text of its own", () => {
  for (const lang of ["uk", "en"] as const) {
    const keys = [
      ...Object.values(outcomeKey),
      ...Object.values(outcomeNoteKey),
      ...["site", "job", "similar_job", "complaint"].map(proofKey),
    ];
    assert.equal(new Set(keys.map((k) => t(lang, k))).size, keys.length);
  }
});
test("only web links of a proof become links, a company needs a name", () => {
  assert.equal(hostOf("https://www.example.org/a"), "www.example.org");
  for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "x", ""])
    assert.equal(hostOf(bad), "");
  assert.equal(hasCompany({ ...card, company: "Example" }), true);
  for (const company of ["", " ", "не указано"])
    assert.equal(hasCompany({ ...card, company }), false);
  assert.equal(hasCompany(card), false);
});
