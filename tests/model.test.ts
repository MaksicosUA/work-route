import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assess,
  dismissed,
  edgeScroll,
  isDismissed,
  isDrag,
  movedTo,
  nextZoom,
  parseZoom,
  parsePrefs,
  statuses,
} from "../src/model.ts";
import { t, lv, parseLang, fieldName, profileLabel } from "../src/i18n.ts";
import {
  cleanProfile,
  countryCodes,
  emptyProfile,
  gaps,
  languageCodes,
  languageNames,
  mentions,
  regionCovers,
  type Profile,
} from "../src/profile.ts";
const example: Profile = JSON.parse(
  readFileSync("docs/profile/profile.example.json", "utf8"),
);
const dev: Profile = {
  ...example,
  skills: [
    { name: "Python", level: "основний", aliases: ["пітон"] },
    { name: "FastAPI", level: "робочий" },
    { name: "C++", level: "базовий" },
  ],
  languages: [
    { name: "Українська", level: "native" },
    { name: "English", level: "B1" },
  ],
  formats: ["remote"],
};
const nurse: Profile = {
  ...example,
  headline: "Nurse",
  target_roles: ["Nurse"],
  skills: [
    { name: "Patient care", level: "основний", aliases: ["догляд"] },
    { name: "First aid", level: "робочий" },
  ],
  languages: [{ name: "German", level: "C1" }],
  location: { country: "Germany", country_code: "DE" },
  formats: ["office", "hybrid"],
};
const good = {
  id: "g",
  title: "Dev",
  requirements: "Python, FastAPI",
  format: "Полностью remote",
  language: "Украинский",
  country: "Весь мир",
  spoken: "Нет",
  salary: "1000 €",
};
test("without a profile nothing about the user is assumed", () => {
  const a = assess({ ...good, format: "Офис", spoken: "Да" }, null);
  assert.deepEqual(a.matches, []);
  assert.deepEqual(a.barriers, []);
  assert.equal(a.score, 0);
  assert.equal(a.fit, "Нужно проверить");
  assert.equal(a.next, t("uk", "nextProfile"));
});
test("unknown conditions are sent for review", () => {
  const a = assess({ id: "1", title: "Python" }, dev);
  assert.equal(a.fit, "Нужно проверить");
  assert.equal(a.score, 0);
  assert.deepEqual(a.missing, [
    "format",
    "language",
    "salary",
    "country",
    "spoken",
  ]);
  assert.ok(a.questions.some((q) => q.includes("Польща")));
  assert.ok(a.questions.some((q) => q.includes("Українська")));
});
test("the same card is assessed by the profile, not by the code", () => {
  const forDev = assess(good, dev);
  assert.equal(forDev.fit, "Подходит");
  assert.deepEqual(forDev.matches, ["Python", "FastAPI"]);
  const forNurse = assess(good, nurse);
  assert.deepEqual(forNurse.matches, []);
  assert.equal(forNurse.barriers.length, 2);
  const clinic = {
    ...good,
    requirements: "Patient care, first aid",
    format: "Офис",
    language: "Німецька",
    country: "Germany",
  };
  assert.equal(assess(clinic, nurse).fit, "Подходит");
  assert.equal(assess(clinic, nurse).score, 100);
  assert.equal(assess(clinic, dev).barriers.length, 3);
});
test("the language level that is enough for work is a setting", () => {
  const card = { ...good, language: "Англійська", spoken: "Да" };
  const strict = assess(card, dev, { workLevel: "B2" });
  assert.ok(strict.barriers.includes("Обов’язкова розмовна англійська"));
  assert.ok(strict.barriers.includes("Робоча мова: Англійська"));
  const soft = assess(card, dev, { workLevel: "B1" });
  assert.deepEqual(soft.barriers, []);
  assert.equal(soft.fit, "Подходит");
  const missing = assess({ ...card, spoken: "" }, dev, { workLevel: "B1" });
  assert.ok(!missing.missing.includes("spoken"));
});
test("languages are recognised by Ukrainian, Russian, English and own names", () => {
  for (const name of [
    "Українська",
    "Украинский",
    "українською",
    "Ukrainian",
    "UA",
  ])
    assert.deepEqual(languageCodes(name), ["uk"], name);
  assert.deepEqual(languageCodes("Deutsch"), ["de"]);
  assert.deepEqual(languageCodes("en"), ["en"]);
  assert.deepEqual(languageCodes("Русский или английский"), ["ru", "en"]);
  assert.deepEqual(languageCodes("English is a must"), ["en"]);
  assert.ok(languageNames("en").includes("Portuguese"));
  assert.ok(languageNames("uk").includes("Польська"));
});
test("the hiring region is compared with the country of the profile", () => {
  for (const region of [
    "Польща",
    "Польша, Чехия",
    "Poland",
    "PL",
    "EU",
    "ЄС",
    "Europe",
  ])
    assert.ok(regionCovers(region, dev), region);
  for (const region of ["США", "Germany", "Україна"])
    assert.ok(!regionCovers(region, dev), region);
  const us = {
    ...dev,
    location: { country: "United States", country_code: "US" },
  };
  assert.ok(regionCovers("США", us));
  assert.ok(!regionCovers("ЕС", us));
  const custom = { ...dev, location: { country: "Atlantis" } };
  assert.ok(regionCovers("Atlantis only", custom));
  assert.equal(countryCodes.length, 249);
});
test("country names that allow remote work are not a barrier", () => {
  for (const country of ["Без обмежень", "Весь світ", "Worldwide", "Anywhere"])
    assert.deepEqual(
      assess({ id: "c", title: "Dev", country }, dev).barriers,
      [],
      country,
    );
});
test("skills are matched as whole words", () => {
  assert.ok(mentions("Python/Django", "python"));
  assert.ok(mentions("Потрібен Пітон.", "пітон"));
  assert.ok(mentions("Modern C++ and Node.js", "C++"));
  assert.ok(mentions("Patient   care", "patient care"));
  assert.ok(!mentions("JavaScript", "Java"));
  assert.ok(!mentions("C++ only", "C"));
  assert.ok(!mentions("Google", "Go"));
  assert.ok(!mentions("text", " "));
});
test("the form result is cleaned and checked for required fields", () => {
  assert.deepEqual(gaps(emptyProfile()), [
    "headline",
    "target_roles",
    "country",
    "formats",
    "levels",
  ]);
  const p = cleanProfile(
    {
      ...dev,
      headline: " Welder ",
      target_roles: ["Welder", "", " Welder "],
      skills: [
        { name: " MIG ", level: "основний", aliases: ["", " mig welding "] },
        { name: " ", level: "робочий", aliases: [] },
      ],
      languages: [{ name: "", level: "B2" }],
    },
    new Date("2026-12-22T10:00:00Z"),
  );
  assert.equal(p.headline, "Welder");
  assert.deepEqual(p.target_roles, ["Welder"]);
  assert.deepEqual(p.skills, [
    { name: "MIG", level: "основний", aliases: ["mig welding"] },
  ]);
  assert.deepEqual(p.languages, []);
  assert.equal(p.updated_at, "2026-12-22T10:00:00.000Z");
  assert.deepEqual(gaps(p), []);
});
test("zoom steps stay within bounds and reset to 100%", () => {
  assert.equal(nextZoom(1, 1), 1.1);
  assert.equal(nextZoom(1, -1), 0.9);
  assert.equal(nextZoom(0.9, -1), 0.9);
  assert.equal(nextZoom(2, 1), 2);
  assert.equal(nextZoom(1.5, 0), 1);
  assert.equal(nextZoom(1.33, 1), 1.1);
});
test("saved zoom is accepted only from the known steps", () => {
  assert.equal(parseZoom("1.25"), 1.25);
  assert.equal(parseZoom(null), 1);
  assert.equal(parseZoom("abc"), 1);
  assert.equal(parseZoom("5"), 1);
});
test("saved settings fall back to the default level", () => {
  assert.deepEqual(parsePrefs(null), { workLevel: "B2" });
  assert.deepEqual(parsePrefs("not json"), { workLevel: "B2" });
  assert.deepEqual(parsePrefs('{"english":true}'), { workLevel: "B2" });
  assert.deepEqual(parsePrefs('{"workLevel":"C1"}'), { workLevel: "C1" });
});
test("English interface translates rules but keeps stored values", () => {
  const card = {
    id: "x",
    title: "Python",
    format: "Гибрид",
    country: "США",
    language: "Deutsch",
    spoken: "Да",
  };
  const a = assess(card, dev, undefined, "en");
  assert.equal(a.fit, "Нужно проверить");
  assert.deepEqual(a.barriers, [
    "Work format needs checking: Hybrid",
    "Mandatory spoken English",
    "Working language: Deutsch",
    "Check availability for: Poland",
  ]);
  assert.ok(a.questions.includes("Clarify: Mandatory spoken English"));
});
test("labels of stored values and fields in both languages", () => {
  assert.equal(lv("uk", "Новые"), "Нові");
  assert.equal(lv("en", "Новые"), "New");
  assert.equal(lv("en", "не указано"), "not specified");
  assert.equal(lv("uk", undefined), "не вказано");
  assert.equal(lv("en", "Acme GmbH"), "Acme GmbH");
  assert.equal(fieldName("en", "spoken"), "Spoken English required");
  assert.equal(profileLabel("en", "основний"), "Core");
  assert.equal(profileLabel("uk", "junior"), "Junior");
  assert.equal(t("en", "selected", { n: 3 }), "Selected: 3");
});
test("the interface language is the saved one, then the system one", () => {
  assert.equal(parseLang("en", "uk-UA"), "en");
  assert.equal(parseLang("uk", "en-US"), "uk");
  assert.equal(parseLang(null, "uk-UA"), "uk");
  assert.equal(parseLang(null, "de-DE"), "en");
  assert.equal(parseLang(null), "en");
});
test("a card moves to another stage and keeps everything else", () => {
  const card = { id: "1", title: "Python", status: "Новые", notes: "x" };
  assert.deepEqual(movedTo(card, "Подходит"), { ...card, status: "Подходит" });
  assert.equal(card.status, "Новые");
  assert.equal(movedTo(card, "Новые"), null, "nothing to save");
  assert.equal(movedTo(card, "all"), null, "not a stage");
  const odd = { ...card, status: "старий етап" };
  assert.equal(movedTo(odd, statuses[0])?.status, "Новые");
});
test("a card that was sorted out is a stage of its own", () => {
  const card = { id: "1", title: "Python", status: "Новые" };
  assert.deepEqual(
    statuses.filter((s) => isDismissed({ ...card, status: s })),
    ["Не подходит", "Мусор"],
  );
  for (const status of dismissed) {
    const out = movedTo(card, status);
    assert.deepEqual(out, { ...card, status });
    assert.deepEqual(out && movedTo(out, "Новые"), card, "and back again");
    assert.notEqual(lv("en", status), status);
    assert.notEqual(lv("uk", status), status);
  }
});
test("a trembling hand is a click, not a drag", () => {
  assert.equal(isDrag(4, -4), false);
  assert.equal(isDrag(0, 7), true);
  assert.equal(isDrag(-6, 6), true);
});
test("the menu scrolls only while a card is at its edge", () => {
  const box = { left: 0, right: 250, top: 0, bottom: 600 };
  assert.equal(edgeScroll(100, 590, box), 8);
  assert.equal(edgeScroll(100, 10, box), -8);
  assert.equal(edgeScroll(100, 300, box), 0);
  assert.equal(edgeScroll(400, 590, box), 0);
});
