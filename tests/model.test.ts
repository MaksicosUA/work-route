import { test } from "node:test";
import assert from "node:assert/strict";
import { assess } from "../src/model.ts";
test("unknown conditions are sent for review", () => {
  const a = assess({ id: "1", title: "Python" });
  assert.equal(a.fit, "Нужно проверить");
  assert.ok(a.questions.includes("Можно работать из моей страны?"));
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
  assert.ok(a.barriers.includes("Обязательный разговорный английский"));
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
