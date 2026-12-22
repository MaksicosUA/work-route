// The user profile (profile.json). The contract is docs/profile/profile.schema.json.
// Everything the assessment knows about the user comes from here: the profession,
// skills, languages, place, work formats and levels. Nothing of it is in the code.
import type { Lang } from "./i18n";

export const skillLevels = ["основний", "робочий", "базовий"] as const;
export const languageLevels = [
  "native",
  "C2",
  "C1",
  "B2",
  "B1",
  "A2",
  "A1",
] as const;
export const formats = ["remote", "hybrid", "office"] as const;
export const seniorities = [
  "intern",
  "junior",
  "middle",
  "senior",
  "lead",
] as const;
export const periods = ["hour", "month", "year"] as const;
export type SkillLevel = (typeof skillLevels)[number];
export type LanguageLevel = (typeof languageLevels)[number];
export type Format = (typeof formats)[number];
export type Seniority = (typeof seniorities)[number];
export type Skill = { name: string; level: SkillLevel; aliases?: string[] };
export type SpokenLanguage = { name: string; level: LanguageLevel };
export type Profile = {
  schema_version: 1;
  updated_at: string;
  source?: {
    kind: "cv_pdf" | "manual" | "vault_seed";
    file_name?: string;
    parsed_at?: string;
    model?: string;
  };
  headline: string;
  target_roles: string[];
  summary: string;
  experience_years?: number | null;
  skills: Skill[];
  languages: SpokenLanguage[];
  location: { country: string; country_code?: string; city?: string | null };
  formats: Format[];
  levels: Seniority[];
  salary_floor?: {
    amount: number;
    currency: string;
    period: (typeof periods)[number];
  } | null;
};
export function emptyProfile(): Profile {
  return {
    schema_version: 1,
    updated_at: "",
    source: { kind: "manual" },
    headline: "",
    target_roles: [],
    summary: "",
    experience_years: null,
    skills: [],
    languages: [],
    location: { country: "" },
    formats: [],
    levels: [],
    salary_floor: null,
  };
}
// Trims the form values and drops empty rows before the profile is saved.
export function cleanProfile(p: Profile, now = new Date()): Profile {
  const list = (items: string[]) => [
    ...new Set(items.map((s) => s.trim()).filter(Boolean)),
  ];
  return {
    ...p,
    updated_at: now.toISOString(),
    source: p.source ?? { kind: "manual" },
    headline: p.headline.trim(),
    target_roles: list(p.target_roles),
    summary: p.summary.trim(),
    skills: p.skills
      .filter((s) => s.name.trim())
      .map((s) => {
        const aliases = list(s.aliases ?? []);
        return {
          name: s.name.trim(),
          level: s.level,
          ...(aliases.length ? { aliases } : {}),
        };
      }),
    languages: p.languages
      .filter((l) => l.name.trim())
      .map((l) => ({ name: l.name.trim(), level: l.level })),
    location: {
      country: p.location.country.trim(),
      ...(p.location.country_code
        ? { country_code: p.location.country_code }
        : {}),
      ...(p.location.city?.trim() ? { city: p.location.city.trim() } : {}),
    },
  };
}
// Required parts that are still empty. The rest is checked by the Rust side on save.
export type Gap =
  "headline" | "target_roles" | "country" | "formats" | "levels";
export function gaps(p: Profile): Gap[] {
  return [
    ...(p.headline.trim() ? [] : ["headline" as const]),
    ...(p.target_roles.some((r) => r.trim()) ? [] : ["target_roles" as const]),
    ...(p.location.country.trim() ? [] : ["country" as const]),
    ...(p.formats.length ? [] : ["formats" as const]),
    ...(p.levels.length ? [] : ["levels" as const]),
  ];
}

// --- Languages and countries -------------------------------------------------
// Cards come with names in Ukrainian, Russian or English, whatever the interface
// language is, so names are resolved to ISO codes through the standard Intl data.
const nameLocales = ["uk", "ru", "en"];
const letters = [..."abcdefghijklmnopqrstuvwxyz"];
// Adjective endings differ by case ("українською"), so Cyrillic words lose them.
const stem = (word: string) =>
  /^[а-яіїєґё'’-]{5,}$/.test(word)
    ? word.replace(/(ого|ому|ими|ий|ый|ая|ой|ом|им|ую|ою|ій|ої|ом|а|у)$/, "")
    : word;
const shortNames: Record<string, string> = {
  ua: "uk",
  укр: "uk",
  рус: "ru",
  рос: "ru",
  eng: "en",
  англ: "en",
};
let languageIndex: Map<string, string> | undefined;
const languageCodeList: string[] = [];
function languages(): Map<string, string> {
  if (languageIndex) return languageIndex;
  languageIndex = new Map();
  const names = nameLocales.map(
    (l) => new Intl.DisplayNames([l], { type: "language", fallback: "none" }),
  );
  for (const a of letters)
    for (const b of letters) {
      const code = a + b;
      // deprecated codes (iw, in, …) are replaced by the current ones
      if (Intl.getCanonicalLocales(code)[0] !== code) continue;
      const found = names.map((n) => n.of(code)).filter(Boolean) as string[];
      if (!found.length) continue;
      languageCodeList.push(code);
      const own = new Intl.DisplayNames([code], {
        type: "language",
        fallback: "none",
      }).of(code);
      for (const name of own ? [...found, own] : found) {
        const key = stem(name.toLowerCase());
        if (!languageIndex.has(key)) languageIndex.set(key, code);
      }
    }
  return languageIndex;
}
// ISO 639-1 codes of the languages named in a text ("Українська або English").
export function languageCodes(text: string): string[] {
  const index = languages();
  const words = text.match(/[\p{L}'’-]+/gu) ?? [];
  const codes = words.map((word) => {
    const w = word.toLowerCase();
    if (shortNames[w]) return shortNames[w];
    // two letters are a code only in capitals ("EN") or when nothing else is there
    if (w.length === 2 && (word === word.toUpperCase() || words.length === 1))
      return languageCodeList.includes(w) ? w : undefined;
    return index.get(stem(w));
  });
  return [...new Set(codes.filter(Boolean) as string[])];
}
export function languageLabel(lang: Lang, name: string): string {
  const code = languageCodes(name)[0];
  const label =
    code &&
    new Intl.DisplayNames([lang], { type: "language", fallback: "none" }).of(
      code,
    );
  return label ? label[0].toUpperCase() + label.slice(1) : name;
}
export function languageNames(lang: Lang): string[] {
  languages();
  const names = new Intl.DisplayNames([lang], {
    type: "language",
    fallback: "none",
  });
  return [...new Set(languageCodeList.map((c) => names.of(c)))]
    .filter((n): n is string => !!n)
    .map((n) => n[0].toUpperCase() + n.slice(1))
    .sort((a, b) => a.localeCompare(b, lang));
}
// ISO 3166-1 alpha-2.
export const countryCodes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
const euCodes =
  "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(
    " ",
  );
const euNames = ["EU", "ЄС", "ЕС", "Європейський Союз", "Европейский союз"];
const euWord = /європ|европ|europe|євросоюз|евросоюз/i;
export function countryName(lang: Lang | "ru", code: string): string {
  return (
    new Intl.DisplayNames([lang], { type: "region", fallback: "none" }).of(
      code,
    ) ?? code
  );
}
export function countryLabel(lang: Lang, p: Profile): string {
  return p.location.country_code
    ? countryName(lang, p.location.country_code)
    : p.location.country;
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Whole-word search that works for Cyrillic and for names like C++, C# or Node.js.
export function mentions(text: string, name: string): boolean {
  const words = name.trim().split(/\s+/).filter(Boolean).map(escape);
  return (
    words.length > 0 &&
    new RegExp(
      `(?<![\\p{L}\\p{N}])${words.join("\\s+")}(?![\\p{L}\\p{N}+#])`,
      "iu",
    ).test(text)
  );
}
// Does the hiring region of a card include the country of the profile?
export function regionCovers(region: string, p: Profile): boolean {
  const code = p.location.country_code;
  const names = [p.location.country];
  if (code)
    for (const l of nameLocales)
      for (const style of ["long", "short"] as const) {
        const name = new Intl.DisplayNames([l], {
          type: "region",
          style,
          fallback: "none",
        }).of(code);
        if (name) names.push(name);
      }
  if (names.some((n) => mentions(region, n))) return true;
  if (!code) return false;
  if (new RegExp(`\\b${code}\\b`).test(region)) return true;
  return (
    euCodes.includes(code) &&
    (euNames.some((n) => mentions(region, n)) || euWord.test(region))
  );
}
// Skills of the profile found in the posting text, by name or by alias.
export function matchedSkills(text: string, p: Profile): string[] {
  return p.skills
    .filter((s) =>
      [s.name, ...(s.aliases ?? [])].some((n) => mentions(text, n)),
    )
    .map((s) => s.name);
}
// Languages the user knows well enough to work in.
export function workingLanguages(
  p: Profile,
  enough: LanguageLevel,
): SpokenLanguage[] {
  const limit = languageLevels.indexOf(enough);
  return p.languages.filter((l) => languageLevels.indexOf(l.level) <= limit);
}
export function speaks(
  p: Profile,
  enough: LanguageLevel,
  cardLanguage: string,
): boolean {
  const wanted = languageCodes(cardLanguage);
  return workingLanguages(p, enough).some(
    (l) =>
      mentions(cardLanguage, l.name) ||
      languageCodes(l.name).some((c) => wanted.includes(c)),
  );
}
