import type { P } from "./model";
import type { Lang } from "./i18n";
import type { Profile } from "./profile";
// Sample cards. Stored values (kind, format, status, spoken, "не указано")
// stay canonical; only the free text follows the interface language.
export function demoCards(lang: Lang): P[] {
  const uk = lang === "uk";
  return [
    {
      id: "demo1",
      company: uk ? "Приклад · Продуктова команда" : "Sample · Product team",
      title: uk ? "Python-розробник" : "Python Developer",
      kind: "Вакансия",
      format: "Полностью remote",
      country: uk ? "Без обмежень" : "Worldwide",
      language: uk ? "Українська" : "English",
      spoken: "Нет",
      requirements: uk
        ? "Python, FastAPI, n8n, LLM, JSON. Автоматизація внутрішніх процесів."
        : "Python, FastAPI, n8n, LLM, JSON. Internal process automation.",
      salary: "не указано",
      status: "Подходит",
      next: uk
        ? "Уточнити бюджет і підготувати відгук"
        : "Clarify the budget and prepare an application",
      due: "",
      url: "",
    },
    {
      id: "demo2",
      company: uk ? "Приклад · Фриланс-проєкт" : "Sample · Freelance project",
      title: uk ? "RAG-пошук у базі знань" : "RAG search over a knowledge base",
      kind: "Проект",
      format: "Полностью remote",
      country: uk ? "Весь світ" : "Anywhere",
      language: uk ? "Українська" : "English",
      spoken: "Нет",
      requirements:
        "Python, FastAPI, RAG, Qdrant, BM25, rerank, evaluation, JSON",
      salary: "не указано",
      status: "Нужно подать заявку",
      next: uk
        ? "Уточнити обсяг бази й критерії приймання"
        : "Clarify the knowledge base size and acceptance criteria",
      url: "",
    },
    {
      id: "demo3",
      company: uk ? "Приклад · Дослідницька команда" : "Sample · Research team",
      title: "LLM Evaluation Specialist",
      kind: "Вакансия",
      format: "Полностью remote",
      country: uk ? "ЄС" : "EU",
      language: uk ? "Німецька" : "German",
      spoken: "Да",
      requirements: uk
        ? "Python, LLM evaluation, аналіз структурованих даних"
        : "Python, LLM evaluation, structured data analysis",
      salary: "не указано",
      status: "Нужно проверить",
      next: uk
        ? "Перевірити мову й географію найму"
        : "Check the language and hiring regions",
      url: "",
    },
  ];
}
// A made-up profile for the samples, used until the user fills in a real one.
export function demoProfile(lang: Lang): Profile {
  return {
    schema_version: 1,
    updated_at: "2026-01-01T00:00:00Z",
    headline: "Python Developer",
    target_roles: ["Python Developer"],
    summary: "",
    skills: [
      { name: "Python", level: "основний" },
      { name: "FastAPI", level: "робочий" },
      { name: "RAG", level: "робочий" },
      { name: "JSON", level: "робочий" },
    ],
    languages: [
      { name: lang === "uk" ? "Українська" : "English", level: "native" },
    ],
    location: { country: "Poland", country_code: "PL" },
    formats: ["remote"],
    levels: ["middle"],
  };
}
