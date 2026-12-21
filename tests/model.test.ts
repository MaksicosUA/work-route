import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, nextZoom, parseZoom, parsePrefs } from "../src/model.ts";
import { t, lv, parseLang, fieldName } from "../src/i18n.ts";
test("unknown conditions are sent for review", () => {
  const a = assess({ id: "1", title: "Python" });
  assert.equal(a.fit, "Нужно проверить");
  assert.ok(a.questions.includes("Чи можна працювати з моєї країни?"));
  assert.equal(a.score, 0);
});
test("spoken English is an explicit barrier despite strong technical match", () => {
  const a = assess({
    id: "2",
    title: "AI",
    requirements: "Python FastAPI RAG n8n LLM JSON evaluation",
    format: "Полностью remote",
    language: "Русский",
    country: "Без ограничений",
    spoken: "Да",
    salary: "1000 €",
  });
  assert.equal(a.fit, "Нужно проверить");
  assert.ok(a.barriers.includes("Обов’язкова розмовна англійська"));
});
test("suitable remote RU role can pass", () => {
  const a = assess({
    id: "3",
    title: "AI",
    requirements: "Python FastAPI",
    format: "Полностью remote",
    language: "Русский",
    country: "Весь мир",
    spoken: "Нет",
    salary: "1000 €",
  });
  assert.equal(a.fit, "Подходит");
  assert.equal(a.matches.length, 2);
});
test("hybrid and geography restrictions remain visible", () => {
  const a = assess({
    id: "4",
    title: "Python",
    requirements: "Python",
    format: "Гибрид",
    country: "США",
    language: "Английский",
    spoken: "Да",
  });
  assert.equal(a.fit, "Нужно проверить");
  assert.equal(a.barriers.length, 4);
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
test("Ukrainian language names from the agent runner are not a barrier", () => {
  for (const language of ["Українська", "Украинский", "Русский", "Ukrainian"]) {
    const a = assess({ id: "u", title: "Python", language });
    assert.ok(!a.barriers.some((b) => b.startsWith("Робоча мова")), language);
    assert.equal(a.score, 15, language);
  }
  const en = assess({ id: "e", title: "Python", language: "Англійська" });
  assert.ok(en.barriers.includes("Робоча мова: Англійська"));
});
test("spoken English setting removes the English barriers", () => {
  const card = {
    id: "en",
    title: "AI",
    language: "Англійська",
    spoken: "Да",
  };
  const off = assess(card);
  assert.ok(off.barriers.includes("Обов’язкова розмовна англійська"));
  assert.ok(off.barriers.includes("Робоча мова: Англійська"));
  const on = assess(card, { english: true });
  assert.deepEqual(on.barriers, []);
  assert.equal(on.score, 15);
  assert.ok(!on.missing.includes("spoken"));
  assert.ok(!on.questions.includes("Чи обов’язкова розмовна англійська?"));
  const german = assess({ ...card, language: "Deutsch" }, { english: true });
  assert.ok(german.barriers.includes("Робоча мова: Deutsch"));
});
test("saved settings default to no spoken English", () => {
  assert.deepEqual(parsePrefs(null), { english: false });
  assert.deepEqual(parsePrefs("not json"), { english: false });
  assert.deepEqual(parsePrefs('{"english":"yes"}'), { english: false });
  assert.deepEqual(parsePrefs('{"english":true}'), { english: true });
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
  const a = assess(card, { english: false }, "en");
  assert.equal(a.fit, "Нужно проверить");
  assert.ok(a.barriers.includes("Work format needs checking: Hybrid"));
  assert.ok(a.barriers.includes("Mandatory spoken English"));
  assert.ok(a.barriers.includes("Working language: Deutsch"));
  assert.ok(a.barriers.includes("Check availability from your country"));
  assert.ok(a.questions.includes("Clarify: Mandatory spoken English"));
  const m = assess(
    { id: "m", title: "AI", requirements: "Python LLM evaluation json" },
    { english: false },
    "en",
  );
  assert.deepEqual(m.matches, [
    "Python",
    "LLM pipelines",
    "Search quality evaluation",
    "Structured data",
  ]);
});
test("Ukrainian and English country names that allow remote work", () => {
  for (const country of ["Без обмежень", "Весь світ", "Worldwide", "Anywhere"])
    assert.ok(
      !assess({ id: "c", title: "Python", country }).barriers.length,
      country,
    );
});
test("labels of stored values and fields in both languages", () => {
  assert.equal(lv("uk", "Новые"), "Нові");
  assert.equal(lv("en", "Новые"), "New");
  assert.equal(lv("en", "не указано"), "not specified");
  assert.equal(lv("uk", undefined), "не вказано");
  assert.equal(lv("en", "Acme GmbH"), "Acme GmbH");
  assert.equal(fieldName("en", "spoken"), "Spoken English required");
  assert.equal(t("en", "selected", { n: 3 }), "Selected: 3");
  assert.equal(parseLang("en"), "en");
  assert.equal(parseLang(null), "uk");
  assert.equal(parseLang("ru"), "uk");
});
