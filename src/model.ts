import { t, lv, type Key, type Lang } from "./i18n";
export type P = { id: string; [key: string]: string };
export const statuses = [
  "Новые",
  "Подходит",
  "Нужно проверить",
  "Нужно подать заявку",
  "Ожидаю ответ",
  "Тестовое",
  "Созвон",
  "Отказ",
  "Оплачиваемая работа",
];
// Card fields in form order; labels live in i18n.ts (fieldName).
export const fieldKeys = [
  "company",
  "title",
  "url",
  "published",
  "kind",
  "format",
  "country",
  "language",
  "spoken",
  "requirements",
  "salary",
  "status",
  "next",
  "due",
  "risks",
  "notes",
  "verdict",
];
const skills: [string, RegExp][] = [
  ["skillPython", /python|питон|пітон/i],
  ["skillFastapi", /fastapi/i],
  ["skillRag", /\brag\b|retrieval|qdrant/i],
  ["skillLlm", /llm|openai|языков.*модел|мовн.*модел/i],
  ["skillN8n", /n8n/i],
  ["skillEval", /evaluat|hit@|оценк.*качеств|оцінк.*якост|rerank|bm25/i],
  ["skillData", /json|pandas|структур|парсинг|scrap|etl/i],
];
// Skill names that are the same in every language.
const plainSkills: Record<string, string> = {
  skillPython: "Python",
  skillFastapi: "FastAPI",
  skillRag: "RAG",
  skillN8n: "n8n",
};
// Russian or Ukrainian, in Russian, Ukrainian or English spelling.
// The agent runner writes Ukrainian names ("Українська"), older cards use Russian ones.
const nativeLanguage =
  /рус|рос|укр|україн|\bru\b|\bua\b|\buk\b|russian|ukrainian/i;
const english = /англ|english|\ben\b/i;
// User settings that change the rules. Kept in localStorage, off by default.
export type Prefs = { english: boolean };
export const defaultPrefs: Prefs = { english: false };
export function parsePrefs(saved: string | null): Prefs {
  try {
    return { english: JSON.parse(saved ?? "{}")?.english === true };
  } catch {
    return defaultPrefs;
  }
}
const okLanguage = (lang: string, prefs: Prefs) =>
  nativeLanguage.test(lang) || (prefs.english && english.test(lang));
// Countries that do not limit work from the user's country (Russian, Ukrainian, English).
const openCountry =
  /любой|будь-як|без огранич|без обмеж|worldwide|anywhere|весь мир|весь світ/i;
export function assess(p: P, prefs: Prefs = defaultPrefs, lang: Lang = "uk") {
  const matches = skills
    .filter(([, r]) => r.test(p.requirements || ""))
    .map(([k]) => plainSkills[k] ?? t(lang, k as Key));
  const barriers = [];
  if (
    p.format &&
    p.format !== "не указано" &&
    !/полностью remote/i.test(p.format)
  )
    barriers.push(t(lang, "barrierFormat", { v: lv(lang, p.format) }));
  if (p.spoken === "Да" && !prefs.english)
    barriers.push(t(lang, "barrierSpoken"));
  if (
    p.language &&
    !okLanguage(p.language, prefs) &&
    p.language !== "не указано"
  )
    barriers.push(t(lang, "barrierLanguage", { v: p.language }));
  if (p.country && !openCountry.test(p.country) && p.country !== "не указано")
    barriers.push(t(lang, "barrierCountry"));
  const missing = [
    "format",
    "language",
    "salary",
    "country",
    ...(prefs.english ? [] : ["spoken"]),
  ].filter((k) => !p[k] || p[k] === "не указано");
  const score = Math.min(
    100,
    Math.round(
      (matches.length / 7) * 70 +
        (p.format === "Полностью remote" ? 15 : 0) +
        (okLanguage(p.language || "", prefs) ? 15 : 0),
    ),
  );
  const fit = barriers.length
    ? "Нужно проверить"
    : matches.length >= 2 && missing.length === 0
      ? "Подходит"
      : "Нужно проверить";
  const questions = [
    ...(!p.requirements ? [t(lang, "qTasks")] : []),
    ...missing.map((k) =>
      t(
        lang,
        (
          {
            format: "qFormat",
            language: prefs.english ? "qLanguageAny" : "qLanguageNative",
            salary: "qSalary",
            country: "qCountry",
            spoken: "qSpoken",
          } as Record<string, Key>
        )[k],
      ),
    ),
    ...barriers.map((b) => t(lang, "clarify", { v: b })),
  ];
  return {
    matches,
    barriers,
    missing,
    score,
    fit,
    questions,
    next:
      barriers.length || missing.length
        ? t(lang, "nextClarify")
        : t(lang, "nextApply"),
  };
}
export const zoomSteps = [0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export function parseZoom(saved: string | null): number {
  const z = Number(saved);
  return zoomSteps.includes(z) ? z : 1;
}
export function nextZoom(current: number, step: number): number {
  if (step === 0) return 1;
  const i = zoomSteps.indexOf(current);
  const from = i < 0 ? zoomSteps.indexOf(1) : i;
  return zoomSteps[Math.min(zoomSteps.length - 1, Math.max(0, from + step))];
}
