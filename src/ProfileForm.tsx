import { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  cleanProfile,
  countryCodes,
  countryName,
  formats,
  gaps,
  languageLevels,
  languageNames,
  periods,
  seniorities,
  skillLevels,
  type Gap,
  type LanguageLevel,
  type Profile,
  type SkillLevel,
} from "./profile";
import { profileLabel, t as translate, type Key, type Lang } from "./i18n";
import type { Prefs } from "./model";

const gapLabels: Record<Gap, Key> = {
  headline: "pfHeadline",
  target_roles: "pfRolesShort",
  country: "pfCountry",
  formats: "pfFormats",
  levels: "pfLevels",
};
type Props = {
  initial: Profile;
  prefs: Prefs;
  lang: Lang;
  busy: boolean;
  onSave: (profile: Profile, prefs: Prefs) => void;
  onError: (message: string) => void;
};
export default function ProfileForm(props: Props) {
  const { lang, busy } = props;
  const t = (key: Key, vars?: Record<string, string | number>) =>
    translate(lang, key, vars);
  const [form, setForm] = useState<Profile>(props.initial);
  const [workLevel, setWorkLevel] = useState(props.prefs.workLevel);
  // Lists are edited as text and split on save, so commas and new lines can be typed.
  const [roles, setRoles] = useState(props.initial.target_roles.join("\n"));
  const [aliases, setAliases] = useState(
    props.initial.skills.map((s) => (s.aliases ?? []).join(", ")),
  );
  const [pay, setPay] = useState({
    amount: props.initial.salary_floor?.amount.toString() ?? "",
    currency: props.initial.salary_floor?.currency ?? "",
    period: props.initial.salary_floor?.period ?? ("month" as const),
  });
  const set = (part: Partial<Profile>) => setForm({ ...form, ...part });
  const toggle = <T,>(list: T[], all: readonly T[], item: T) =>
    all.filter((x) => (x === item ? !list.includes(x) : list.includes(x)));
  const countries = countryCodes
    .map((code) => ({ code, name: countryName(lang, code) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  function submit() {
    const result = cleanProfile({
      ...form,
      target_roles: roles.split("\n"),
      skills: form.skills.map((s, i) => ({
        ...s,
        aliases: aliases[i].split(","),
      })),
      salary_floor: pay.amount
        ? {
            amount: Number(pay.amount),
            currency: pay.currency.trim().toUpperCase(),
            period: pay.period,
          }
        : null,
    });
    const empty = gaps(result);
    if (empty.length)
      props.onError(
        t("profileGaps", {
          list: empty.map((g) => t(gapLabels[g])).join(", "),
        }),
      );
    else props.onSave(result, { workLevel });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="hint">{t("profileIntro")}</p>
      <div className="formgrid">
        <label className="full">
          {t("pfHeadline")}
          <input
            maxLength={120}
            value={form.headline}
            onChange={(e) => set({ headline: e.target.value })}
          />
        </label>
        <label className="full">
          {t("pfRoles")}
          <textarea
            rows={3}
            value={roles}
            onChange={(e) => setRoles(e.target.value)}
          />
        </label>
        <label className="full">
          {t("pfSummary")}
          <textarea
            rows={3}
            maxLength={1500}
            value={form.summary}
            onChange={(e) => set({ summary: e.target.value })}
          />
        </label>
        <label>
          {t("pfCountry")}
          <select
            value={form.location.country_code ?? ""}
            onChange={(e) =>
              set({
                location: {
                  city: form.location.city,
                  country: e.target.value
                    ? countryName("en", e.target.value)
                    : "",
                  ...(e.target.value ? { country_code: e.target.value } : {}),
                },
              })
            }
          >
            <option value="">
              {form.location.country_code || !form.location.country
                ? t("pfCountryPick")
                : form.location.country}
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("pfCity")}
          <input
            maxLength={60}
            value={form.location.city ?? ""}
            onChange={(e) =>
              set({ location: { ...form.location, city: e.target.value } })
            }
          />
        </label>
      </div>
      <h3>{t("pfSkills")}</h3>
      <p className="hint">{t("pfSkillsHint")}</p>
      {form.skills.map((s, i) => (
        <div className="profilerow skillrow" key={i}>
          <input
            aria-label={t("pfSkillName")}
            placeholder={t("pfSkillName")}
            maxLength={60}
            value={s.name}
            onChange={(e) =>
              set({
                skills: form.skills.map((x, n) =>
                  n === i ? { ...x, name: e.target.value } : x,
                ),
              })
            }
          />
          <select
            aria-label={t("pfLevel")}
            value={s.level}
            onChange={(e) =>
              set({
                skills: form.skills.map((x, n) =>
                  n === i ? { ...x, level: e.target.value as SkillLevel } : x,
                ),
              })
            }
          >
            {skillLevels.map((l) => (
              <option key={l} value={l}>
                {profileLabel(lang, l)}
              </option>
            ))}
          </select>
          <input
            aria-label={t("pfAliases")}
            placeholder={t("pfAliases")}
            value={aliases[i]}
            onChange={(e) =>
              setAliases(aliases.map((x, n) => (n === i ? e.target.value : x)))
            }
          />
          <button
            type="button"
            className="rowremove"
            aria-label={t("pfRemove")}
            onClick={() => {
              set({ skills: form.skills.filter((_, n) => n !== i) });
              setAliases(aliases.filter((_, n) => n !== i));
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() => {
          set({ skills: [...form.skills, { name: "", level: "робочий" }] });
          setAliases([...aliases, ""]);
        }}
      >
        <Plus size={15} /> {t("pfAddSkill")}
      </button>
      <h3>{t("pfLanguages")}</h3>
      <datalist id="language-names">
        {languageNames(lang).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {form.languages.map((l, i) => (
        <div className="profilerow" key={i}>
          <input
            aria-label={t("pfLanguageName")}
            placeholder={t("pfLanguageName")}
            list="language-names"
            maxLength={40}
            value={l.name}
            onChange={(e) =>
              set({
                languages: form.languages.map((x, n) =>
                  n === i ? { ...x, name: e.target.value } : x,
                ),
              })
            }
          />
          <select
            aria-label={t("pfLevel")}
            value={l.level}
            onChange={(e) =>
              set({
                languages: form.languages.map((x, n) =>
                  n === i
                    ? { ...x, level: e.target.value as LanguageLevel }
                    : x,
                ),
              })
            }
          >
            {languageLevels.map((v) => (
              <option key={v} value={v}>
                {profileLabel(lang, v)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="rowremove"
            aria-label={t("pfRemove")}
            onClick={() =>
              set({ languages: form.languages.filter((_, n) => n !== i) })
            }
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() =>
          set({ languages: [...form.languages, { name: "", level: "B2" }] })
        }
      >
        <Plus size={15} /> {t("pfAddLanguage")}
      </button>
      <label className="prefcheck">
        {t("pfWorkLevel")}
        <select
          value={workLevel}
          onChange={(e) => setWorkLevel(e.target.value as LanguageLevel)}
        >
          {languageLevels.map((v) => (
            <option key={v} value={v}>
              {profileLabel(lang, v)}
            </option>
          ))}
        </select>
      </label>
      <h3>{t("pfFormats")}</h3>
      <div className="checkrow">
        {formats.map((f) => (
          <label key={f}>
            <input
              type="checkbox"
              checked={form.formats.includes(f)}
              onChange={() =>
                set({ formats: toggle(form.formats, formats, f) })
              }
            />
            {profileLabel(lang, f)}
          </label>
        ))}
      </div>
      <h3>{t("pfLevels")}</h3>
      <div className="checkrow">
        {seniorities.map((s) => (
          <label key={s}>
            <input
              type="checkbox"
              checked={form.levels.includes(s)}
              onChange={() =>
                set({ levels: toggle(form.levels, seniorities, s) })
              }
            />
            {profileLabel(lang, s)}
          </label>
        ))}
      </div>
      <div className="formgrid">
        <label>
          {t("pfYears")}
          <input
            type="number"
            min={0}
            max={60}
            step={0.5}
            value={form.experience_years ?? ""}
            onChange={(e) =>
              set({
                experience_years: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
          />
        </label>
      </div>
      <h3>{t("pfSalary")}</h3>
      <div className="profilerow">
        <input
          aria-label={t("pfAmount")}
          placeholder={t("pfAmount")}
          type="number"
          min={0}
          step="any"
          value={pay.amount}
          onChange={(e) => setPay({ ...pay, amount: e.target.value })}
        />
        <input
          aria-label={t("pfCurrency")}
          placeholder="EUR"
          pattern="[A-Za-z]{3}"
          maxLength={3}
          required={!!pay.amount}
          value={pay.currency}
          onChange={(e) => setPay({ ...pay, currency: e.target.value })}
        />
        <select
          aria-label={t("pfPeriod")}
          value={pay.period}
          onChange={(e) =>
            setPay({ ...pay, period: e.target.value as typeof pay.period })
          }
        >
          {periods.map((x) => (
            <option key={x} value={x}>
              {profileLabel(lang, x)}
            </option>
          ))}
        </select>
      </div>
      <p className="hint">{t("pfNotScored")}</p>
      <div className="actions">
        <span />
        <button className="primary" disabled={busy}>
          {busy ? t("saving") : t("saveProfile")}
        </button>
      </div>
    </form>
  );
}
