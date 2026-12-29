import { test } from "node:test";
import assert from "node:assert/strict";
import {
  beforeApplication,
  canCheck,
  checkOf,
  factsOf,
  isArchived,
  noChecks,
  parseChecks,
  problemKey,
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
