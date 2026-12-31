import { t, lv, type Lang } from "./i18n";
import {
  countryLabel,
  languageLabel,
  languageLevels,
  matchedSkills,
  regionCovers,
  speaks,
  workingLanguages,
  type Format,
  type LanguageLevel,
  type Profile,
} from "./profile";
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
  "Не подходит",
  "Мусор",
];
// Sorted out by the user: a real job that does not suit, or something that is
// not a job at all. Such cards are kept, so that a search does not add them
// again, but they do not count as work in progress.
export const dismissed = ["Не подходит", "Мусор"];
export const isDismissed = (p: P) => dismissed.includes(p.status);
// The same card in another stage, or null when there is nothing to change.
export const movedTo = (p: P, status: string): P | null =>
  statuses.includes(status) && p.status !== status ? { ...p, status } : null;
// A press becomes a drag only after a few pixels, so a plain click stays one.
export const isDrag = (dx: number, dy: number) => Math.hypot(dx, dy) > 6;
// How far the menu scrolls per tick while a card is held near its upper or
// lower edge: 0 away from the edges and outside the menu.
export function edgeScroll(
  x: number,
  y: number,
  box: { left: number; right: number; top: number; bottom: number },
): number {
  if (x < box.left || x > box.right) return 0;
  const edge = Math.min(48, (box.bottom - box.top) / 4);
  if (y > box.bottom - edge) return 8;
  if (y < box.top + edge) return -8;
  return 0;
}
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
// App settings that change the rules; everything about the user is in the profile.
// workLevel: from which level a language is enough for work and calls.
export type Prefs = { workLevel: LanguageLevel };
export const defaultPrefs: Prefs = { workLevel: "B2" };
export function parsePrefs(saved: string | null): Prefs {
  try {
    const level = JSON.parse(saved ?? "{}")?.workLevel;
    return languageLevels.includes(level) ? { workLevel: level } : defaultPrefs;
  } catch {
    return defaultPrefs;
  }
}
// Stored card values of the work format and the matching profile keys.
export const formatKeys: Record<string, Format> = {
  "Полностью remote": "remote",
  Гибрид: "hybrid",
  Офис: "office",
};
const UNKNOWN = "не указано";
const known = (value: string | undefined) => !!value && value !== UNKNOWN;
// Regions that do not limit where the user works from (Russian, Ukrainian, English).
const openCountry =
  /любой|будь-як|без огранич|без обмеж|worldwide|anywhere|весь мир|весь світ/i;
// This many matching skills give the full skills part of the score
// (fewer if the profile has fewer).
const fullMatch = 7;
// Without a profile only the missing conditions are reported: nothing is assumed.
export function assess(
  p: P,
  profile: Profile | null,
  prefs: Prefs = defaultPrefs,
  lang: Lang = "uk",
) {
  const matches = profile ? matchedSkills(p.requirements || "", profile) : [];
  const barriers: string[] = [];
  const formatOk = !!profile && profile.formats.includes(formatKeys[p.format]);
  const languageOk =
    !!profile &&
    known(p.language) &&
    speaks(profile, prefs.workLevel, p.language);
  const english = !!profile && speaks(profile, prefs.workLevel, "English");
  if (profile) {
    if (known(p.format) && !formatOk)
      barriers.push(t(lang, "barrierFormat", { v: lv(lang, p.format) }));
    if (p.spoken === "Да" && !english) barriers.push(t(lang, "barrierSpoken"));
    if (known(p.language) && !languageOk)
      barriers.push(t(lang, "barrierLanguage", { v: p.language }));
    if (
      known(p.country) &&
      !openCountry.test(p.country) &&
      !regionCovers(p.country, profile)
    )
      barriers.push(
        t(lang, "barrierCountry", { v: countryLabel(lang, profile) }),
      );
  }
  const missing = [
    "format",
    "language",
    "salary",
    "country",
    ...(english ? [] : ["spoken"]),
  ].filter((k) => !known(p[k]));
  const needed = Math.min(fullMatch, profile?.skills.length ?? 0);
  const score = Math.round(
    (needed ? Math.min(1, matches.length / needed) * 70 : 0) +
      (formatOk ? 15 : 0) +
      (languageOk ? 15 : 0),
  );
  const fit =
    profile &&
    !barriers.length &&
    !missing.length &&
    matches.length >= Math.min(2, Math.max(1, needed))
      ? "Подходит"
      : "Нужно проверить";
  const spokenList = profile
    ? workingLanguages(profile, prefs.workLevel)
        .map((l) => languageLabel(lang, l.name))
        .join(", ")
    : "";
  const question: Record<string, () => string> = {
    format: () => t(lang, "qFormat"),
    language: () =>
      spokenList
        ? t(lang, "qLanguageList", { v: spokenList })
        : t(lang, "qLanguageAny"),
    salary: () => t(lang, "qSalary"),
    country: () =>
      profile
        ? t(lang, "qCountry", { v: countryLabel(lang, profile) })
        : t(lang, "qCountryAny"),
    spoken: () => t(lang, "qSpoken"),
  };
  const questions = [
    ...(!p.requirements ? [t(lang, "qTasks")] : []),
    ...missing.map((k) => question[k]()),
    ...barriers.map((b) => t(lang, "clarify", { v: b })),
  ];
  return {
    matches,
    barriers,
    missing,
    score,
    fit,
    questions,
    next: !profile
      ? t(lang, "nextProfile")
      : barriers.length || missing.length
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
