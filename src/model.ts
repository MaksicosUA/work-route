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
export const fields: Record<string, string> = {
  company: "Компания или заказчик",
  title: "Должность или задача",
  url: "Ссылка",
  published: "Дата публикации",
  kind: "Вакансия или проект",
  format: "Формат работы",
  country: "Страна / география",
  language: "Рабочий язык",
  spoken: "Обязательный разговорный английский",
  requirements: "Требования / текст объявления",
  salary: "Зарплата или бюджет",
  status: "Статус",
  next: "Следующий шаг",
  due: "Дата следующего шага",
  risks: "Риски",
  notes: "Заметки",
  verdict: "Ручная корректировка вывода",
};
const skills = [
  ["Python", /python|питон/i],
  ["FastAPI", /fastapi/i],
  ["RAG", /\brag\b|retrieval|qdrant/i],
  ["LLM-пайплайны", /llm|openai|языков.*модел/i],
  ["n8n", /n8n/i],
  ["Оценка качества поиска", /evaluat|hit@|оценк.*качеств|rerank|bm25/i],
  ["Структурированные данные", /json|pandas|структур|парсинг|scrap|etl/i],
] as const;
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
export function assess(p: P, prefs: Prefs = defaultPrefs) {
  const matches = skills
    .filter(([, r]) => r.test(p.requirements || ""))
    .map(([n]) => n);
  const barriers = [];
  if (
    p.format &&
    p.format !== "не указано" &&
    !/полностью remote/i.test(p.format)
  )
    barriers.push("Формат требует проверки: " + p.format);
  if (p.spoken === "Да" && !prefs.english)
    barriers.push("Обязательный разговорный английский");
  if (
    p.language &&
    !okLanguage(p.language, prefs) &&
    p.language !== "не указано"
  )
    barriers.push("Рабочий язык: " + p.language);
  if (
    p.country &&
    !/любой|без огранич|worldwide|весь мир/i.test(p.country) &&
    p.country !== "не указано"
  )
    barriers.push("Проверить доступность из своей страны");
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
    ...(!p.requirements ? ["Каковы задачи и обязательные требования?"] : []),
    ...missing.map(
      (k) =>
        ({
          format: "Работа полностью удалённая?",
          language: prefs.english
            ? "Какой рабочий язык?"
            : "Какой язык используется в работе?",
          salary: "Какой бюджет и порядок оплаты?",
          country: "Можно работать из моей страны?",
          spoken: "Обязателен ли разговорный английский?",
        })[k],
    ),
    ...barriers.map((b) => "Уточнить: " + b),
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
        ? "Уточнить условия у заказчика"
        : "Подготовить адресный отклик",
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
