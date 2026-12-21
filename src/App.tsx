import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Plus,
  Search,
  ArrowUpRight,
  ArrowRight,
  SlidersHorizontal,
  BriefcaseBusiness,
  Layers3,
  Check,
  Clock3,
  X,
  GitCompareArrows,
  Download,
  Trash2,
  ChevronRight,
  Sparkles,
  Link as LinkIcon,
  Settings2,
  RefreshCw,
} from "lucide-react";
import {
  assess,
  fieldKeys,
  statuses,
  parseZoom,
  nextZoom,
  parsePrefs,
  type P,
  type Prefs,
} from "./model";
import {
  t as translate,
  lv as valueLabel,
  fieldName,
  langs,
  parseLang,
  type Key,
  type Lang,
} from "./i18n";
// Sample cards. Stored values (kind, format, status, spoken, "не указано")
// stay canonical; only the free text follows the interface language.
function demoCards(lang: Lang): P[] {
  const uk = lang === "uk";
  return [
    {
      id: "demo1",
      company: uk ? "Приклад · AI-продукт" : "Sample · AI product",
      title: "AI Automation Engineer",
      kind: "Вакансия",
      format: "Полностью remote",
      country: uk ? "Без обмежень" : "Worldwide",
      language: uk ? "Українська" : "Ukrainian",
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
      language: uk ? "Українська" : "Ukrainian",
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
      language: uk ? "Англійська" : "English",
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
const ALL = "all";
export default function App() {
  const [rows, setRows] = useState<P[]>([]),
    [demo, setDemo] = useState(false),
    [view, setView] = useState(ALL),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState(ALL),
    [selected, setSelected] = useState<string[]>([]),
    [edit, setEdit] = useState<P | null>(null),
    [detail, setDetail] = useState<P | null>(null),
    [compare, setCompare] = useState(false),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [profile, setProfile] = useState(false),
    [importPreview, setImportPreview] = useState<P[] | null>(null),
    [deleteId, setDeleteId] = useState<string | null>(null),
    [zoom, setZoom] = useState(() => parseZoom(localStorage.getItem("zoom"))),
    [prefs, setPrefs] = useState<Prefs>(() =>
      parsePrefs(localStorage.getItem("prefs")),
    ),
    [lang, setLang] = useState<Lang>(() =>
      parseLang(localStorage.getItem("lang")),
    );
  const t = (key: Key, vars?: Record<string, string | number>) =>
    translate(lang, key, vars);
  const lv = (value: string | undefined) => valueLabel(lang, value);
  const fileInput = useRef<HTMLInputElement>(null);
  // mode "auto" is the silent background refresh: no toast, errors stay quiet
  async function load(mode: "start" | "manual" | "auto" = "start") {
    try {
      const list = await invoke<P[]>("list_positions");
      setRows(list);
      if (mode === "manual") setMsg(t("listRefreshed", { n: list.length }));
    } catch (e) {
      if (mode !== "auto") setMsg(t("dbError") + String(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    // The agent runner adds cards straight into the database, so the list is
    // re-read every minute and whenever the window gets focus again.
    const refresh = () => load("auto");
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    localStorage.setItem("prefs", JSON.stringify(prefs));
  }, [prefs]);
  useEffect(() => {
    localStorage.setItem("lang", lang);
    document.documentElement.lang = lang;
    document.title = translate(lang, "appName");
  }, [lang]);
  useEffect(() => {
    localStorage.setItem("zoom", String(zoom));
    try {
      getCurrentWebview()
        .setZoom(zoom)
        .catch((e) => setMsg(t("zoomError") + String(e)));
    } catch {
      // outside Tauri (npm run dev in a browser) there is no webview API
    }
  }, [zoom]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.metaKey) return;
      const step =
        e.key === "+" || e.key === "="
          ? 1
          : e.key === "-"
            ? -1
            : e.key === "0"
              ? 0
              : null;
      if (step === null) return;
      e.preventDefault();
      setZoom((z) => nextZoom(z, step));
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        setEdit(null);
        setDetail(null);
        setCompare(false);
        setProfile(false);
        setImportPreview(null);
        setDeleteId(null);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [busy]);
  const data = demo ? demoCards(lang) : rows;
  const shown = data.filter(
    (p) =>
      (view === ALL || p.status === view) &&
      (!query ||
        (p.title + " " + p.company + " " + p.requirements)
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (kind === ALL || p.kind === kind),
  );
  const draft = (p: P, a: ReturnType<typeof assess>) =>
    t("draftHello", { title: p.title }) +
    (a.matches.length
      ? t("draftExperience", { list: a.matches.join(", ") })
      : t("draftDefault")) +
    (a.questions.slice(0, 3).join(" ") || t("draftNextStages"));
  async function save(p: P) {
    setBusy(true);
    try {
      await invoke("save_position", { position: p });
      setRows((old) => [...old.filter((x) => x.id !== p.id), p]);
      setEdit(null);
      setDetail(null);
      setDemo(false);
      setSelected([]);
      setMsg(t("saved"));
    } catch (e) {
      setMsg(t("saveError") + String(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!deleteId) return;
    setBusy(true);
    try {
      await invoke("delete_position", { id: deleteId });
      setRows((old) => old.filter((p) => p.id !== deleteId));
      setSelected((old) => old.filter((id) => id !== deleteId));
      setDeleteId(null);
      setDetail(null);
      setMsg(t("deleted"));
    } catch (e) {
      setMsg(t("deleteError") + String(e));
    } finally {
      setBusy(false);
    }
  }
  async function readImport(file: File) {
    try {
      if (file.size > 10 * 1024 * 1024) throw Error(t("fileTooBig"));
      const input: unknown = JSON.parse(await file.text());
      if (
        !Array.isArray(input) ||
        input.length > 10000 ||
        !input.every(
          (p) =>
            p &&
            typeof p === "object" &&
            typeof p.id === "string" &&
            typeof p.title === "string" &&
            p.title.trim() &&
            Object.values(p).every((v) => typeof v === "string"),
        )
      )
        throw Error(t("importFormat"));
      setImportPreview(input);
    } catch (e) {
      setMsg(t("importError") + String(e));
    }
  }
  async function importData() {
    if (!importPreview) return;
    setBusy(true);
    try {
      const added = await invoke<number>("import_positions", {
        json: JSON.stringify(importPreview),
      });
      await load();
      setDemo(false);
      setImportPreview(null);
      setMsg(t("importDone", { n: added }));
    } catch (e) {
      setMsg(t("importError") + String(e));
    } finally {
      setBusy(false);
    }
  }
  function add() {
    setEdit({
      id: crypto.randomUUID(),
      title: "",
      company: "",
      kind: "Вакансия",
      status: "Новые",
      format: "не указано",
      spoken: "не указано",
    });
  }
  async function exportData() {
    try {
      const path = await invoke<string>("export_backup");
      setMsg(t("backupSaved") + path);
    } catch (e) {
      setMsg(t("exportError") + String(e));
    }
  }
  async function openSource(url: string) {
    try {
      await invoke("open_source", { url });
    } catch (e) {
      setMsg(t("openError") + String(e));
    }
  }
  return (
    <div className="shell">
      <aside>
        <a className="brand" href="/">
          <span className="logo">
            <Layers3 size={23} />
          </span>
          {t("brand")}
          <span className="branddot">↗</span>
        </a>
        <div className="workspace">
          <span className="avatar">{lang === "uk" ? "Р" : "W"}</span>
          <div>
            <b>{t("workspace")}</b>
            <small>{t("workspaceSub")}</small>
          </div>
          <span className="online" />
        </div>
        <div className="navtitle">{t("navTitle")}</div>
        <nav>
          {[ALL, ...statuses].map((s, i) => (
            <button
              key={s}
              className={view === s ? "active" : ""}
              onClick={() => setView(s)}
            >
              <span className={"navicon c" + i}>
                {["▦", "○", "✓", "◈", "↗", "◷", "◇", "◉", "×", "▣"][i]}
              </span>
              {s === ALL ? t("allPositions") : lv(s)}
              <em>
                {s === ALL
                  ? data.length
                  : data.filter((p) => p.status === s).length}
              </em>
            </button>
          ))}
        </nav>
        <div className="sidebottom">
          <button onClick={() => setProfile(true)}>
            <Settings2 size={17} /> {t("profileButton")}
          </button>
          <div className="zoomctl" title="Ctrl + / Ctrl − / Ctrl 0">
            {t("zoom")}
            <button
              aria-label={t("zoomOut")}
              onClick={() => setZoom((z) => nextZoom(z, -1))}
            >
              −
            </button>
            <button aria-label={t("zoomReset")} onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button
              aria-label={t("zoomIn")}
              onClick={() => setZoom((z) => nextZoom(z, 1))}
            >
              +
            </button>
          </div>
          <div className="zoomctl langctl">
            {t("language")}
            {langs.map((l) => (
              <button
                key={l}
                className={lang === l ? "on" : ""}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {l === "uk" ? "UA" : "EN"}
              </button>
            ))}
          </div>
          <div className="localinfo">
            <span className="online" /> {t("localInfo")}{" "}
            <small>{t("localInfoSub")}</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div className="breadcrumb">
            {t("workspace")} <ChevronRight size={14} /> {t("breadcrumbJobs")}
          </div>
          <div className="headeractions">
            <button
              className="quiet"
              title={t("refreshTitle")}
              onClick={() => load("manual")}
            >
              <RefreshCw size={16} /> {t("refresh")}
            </button>
            <button
              className="quiet"
              onClick={() => fileInput.current?.click()}
            >
              {t("importJson")}
            </button>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readImport(file);
                e.target.value = "";
              }}
            />
            <button className="quiet" onClick={exportData}>
              <Download size={16} /> {t("backup")}
            </button>
          </div>
        </header>
        <section className="heading">
          <div>
            <div className="eyebrow">{t("eyebrow")}</div>
            <h1>
              {t("heroTitle")}
              <span>.</span>
            </h1>
            <p>{t("heroSub")}</p>
          </div>
          <button className="primary" onClick={add}>
            <Plus size={18} /> {t("addPosition")}
          </button>
        </section>
        <div className="criteria">
          <span>
            <span className="online" /> {t("criteria")}
          </span>
          <b>{t("fullyRemote")}</b>
          <b>{prefs.english ? "Рабочий язык · EN" : "Рабочий язык"}</b>
          <b>{prefs.english ? t("spokenOk") : t("spokenNo")}</b>
          <span className="muted">{t("focusSkills")}</span>
          <button onClick={() => setProfile(true)}>
            {t("profileLink")} <ArrowUpRight size={14} />
          </button>
        </div>
        <section className="stats">
          {(
            [
              [
                t("statInWork"),
                data.filter(
                  (p) => !["Отказ", "Оплачиваемая работа"].includes(p.status),
                ).length,
                t("statInWorkSub"),
                <BriefcaseBusiness key="a" />,
              ],
              [
                t("statGood"),
                data.filter(
                  (p) =>
                    p.status === "Подходит" ||
                    p.status === "Нужно подать заявку",
                ).length,
                t("statGoodSub"),
                <Sparkles key="b" />,
              ],
              [
                t("statWaiting"),
                data.filter((p) => p.status === "Ожидаю ответ").length,
                t("statWaitingSub"),
                <Clock3 key="c" />,
              ],
              [
                t("statPaid"),
                data.filter((p) => p.status === "Оплачиваемая работа").length,
                t("statPaidSub"),
                <Check key="d" />,
              ],
            ] as const
          ).map(([label, n, sub, icon], i) => (
            <div className={"stat stat" + i} key={i}>
              <div>
                {label}
                <span>{icon}</span>
              </div>
              <strong>{n}</strong>
              <small>{sub}</small>
            </div>
          ))}
        </section>
        <section className="pipeline">
          <div>
            <b>{t("pipelineTitle")}</b>
            <span>{t("pipelineSub")}</span>
          </div>
          {(
            [
              "stage0",
              "stage1",
              "stage2",
              "stage3",
              "stage4",
              "stage5",
            ] as Key[]
          ).map((s, i) => (
            <button
              key={s}
              onClick={() => {
                if (i === 0) add();
                else if (i === 3) {
                  setCompare(true);
                } else setMsg(t("stageHint"));
              }}
            >
              <em>{String(i + 1).padStart(2, "0")}</em>
              {t(s)}
              {i < 5 && <ChevronRight size={13} />}
            </button>
          ))}
        </section>
        <section className="listarea">
          <div className="listheading">
            <div>
              <h2>
                {view === ALL ? t("allPositions") : lv(view)}{" "}
                <span>{shown.length}</span>
              </h2>
              <p>{demo ? t("demoNote") : t("listNote")}</p>
            </div>
            <button
              className={demo ? "demobutton on" : "demobutton"}
              onClick={() => {
                setDemo(!demo);
                setSelected([]);
              }}
            >
              {demo ? t("demoExit") : t("demoShow")}
            </button>
          </div>
          <div className="toolbar">
            <label className="search">
              <Search size={17} />
              <input
                aria-label={t("searchLabel")}
                placeholder={t("searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label={t("kindLabel")}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              {[ALL, "Вакансия", "Проект"].map((x) => (
                <option key={x} value={x}>
                  {x === ALL ? t("allKinds") : lv(x)}
                </option>
              ))}
            </select>
            <button className="secondary" onClick={() => setCompare(true)}>
              <GitCompareArrows size={17} /> {t("compare")}{" "}
              {selected.length > 0 && <b>{selected.length}</b>}
            </button>
          </div>
          {selected.length > 0 && (
            <div className="selection">
              {t("selected", { n: selected.length })}{" "}
              <button onClick={() => setSelected([])}>
                {t("clearSelection")}
              </button>
            </div>
          )}
          <div className="cards">
            {shown.map((p) => {
              const a = assess(p, prefs, lang);
              return (
                <article className="card" key={p.id}>
                  <div className="cardtop">
                    <input
                      aria-label={t("compareItem", { title: p.title })}
                      type="checkbox"
                      checked={selected.includes(p.id)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, p.id]
                            : selected.filter((x) => x !== p.id),
                        )
                      }
                    />
                    <span className="companylogo">{p.company?.[0] || "↗"}</span>
                    <span className="company">
                      {lv(p.company)}
                      <small>{lv(p.kind)}</small>
                    </span>
                    <span
                      className={
                        "badge " +
                        (p.status === "Подходит"
                          ? "green"
                          : p.status === "Нужно проверить"
                            ? "amber"
                            : "")
                      }
                    >
                      {lv(p.status)}
                    </span>
                  </div>
                  <button className="cardtitle" onClick={() => setDetail(p)}>
                    {p.title}
                    <ArrowUpRight size={18} />
                  </button>
                  <div className="metarow">
                    <span>{lv(p.format)}</span>
                    <span>{lv(p.language)}</span>
                  </div>
                  <div className="salary">{lv(p.salary)}</div>
                  <div className="match">
                    <span>{t("matchLabel")}</span>
                    <b>{a.score}%</b>
                    <div>
                      <i style={{ width: a.score + "%" }} />
                    </div>
                  </div>
                  <div className="tags">
                    {a.matches.length ? (
                      a.matches.slice(0, 4).map((s) => <span key={s}>{s}</span>)
                    ) : (
                      <span>{t("needRequirements")}</span>
                    )}
                  </div>
                  <div className="cardnext">
                    <span className="nexticon">
                      <ArrowRight size={17} />
                    </span>
                    <div>
                      <small>
                        {t("nextStepCaps")} {p.due && " · " + p.due}
                      </small>
                      <p>{p.next || a.next}</p>
                    </div>
                  </div>
                  <div className="cardfooter">
                    <span>{lv(p.published)}</span>
                    <button onClick={() => setDetail(p)}>
                      {t("reviewPosition")} <ChevronRight size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {!shown.length && (
            <div className="empty">
              <span>
                <BriefcaseBusiness size={30} />
              </span>
              <h3>{loading ? t("loading") : t("emptyTitle")}</h3>
              <p>
                {t("emptyText1")}
                <br />
                {t("emptyText2")}
              </p>
              <button className="primary" onClick={add}>
                <Plus size={17} /> {t("firstPosition")}
              </button>
            </div>
          )}
        </section>
        <footer>
          <span>{t("footer")}</span>
        </footer>
      </main>
      {msg && (
        <div role="status" className="toast">
          {msg}
          <button aria-label={t("closeToast")} onClick={() => setMsg("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {edit && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal wide">
            <div className="modalhead">
              <div>
                <small>{t("editCaps")}</small>
                <h2>
                  {rows.some((p) => p.id === edit.id)
                    ? t("editTitle")
                    : t("newTitle")}
                </h2>
              </div>
              <button aria-label={t("close")} onClick={() => setEdit(null)}>
                <X />
              </button>
            </div>
            <p className="hint">{t("editHint")}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(edit);
              }}
            >
              <div className="formgrid">
                {fieldKeys.map((k) => (
                  <label
                    className={
                      [
                        "requirements",
                        "risks",
                        "notes",
                        "verdict",
                        "next",
                      ].includes(k)
                        ? "full"
                        : ""
                    }
                    key={k}
                  >
                    {fieldName(lang, k)}
                    {["status", "format", "kind", "spoken"].includes(k) ? (
                      <select
                        value={edit[k] || ""}
                        onChange={(e) =>
                          setEdit({ ...edit, [k]: e.target.value })
                        }
                      >
                        {(k === "status"
                          ? statuses
                          : k === "format"
                            ? [
                                "не указано",
                                "Полностью remote",
                                "Гибрид",
                                "Офис",
                              ]
                            : k === "kind"
                              ? ["Вакансия", "Проект"]
                              : ["не указано", "Нет", "Да"]
                        ).map((s) => (
                          <option key={s} value={s}>
                            {lv(s)}
                          </option>
                        ))}
                      </select>
                    ) : ["requirements", "risks", "notes", "verdict"].includes(
                        k,
                      ) ? (
                      <textarea
                        rows={k === "requirements" ? 5 : 2}
                        value={edit[k] || ""}
                        placeholder={lv("")}
                        onChange={(e) =>
                          setEdit({ ...edit, [k]: e.target.value })
                        }
                      />
                    ) : (
                      <input
                        required={k === "title"}
                        type={
                          ["due", "published"].includes(k)
                            ? "date"
                            : k === "url"
                              ? "url"
                              : "text"
                        }
                        value={edit[k] || ""}
                        placeholder={k === "url" ? "https://…" : lv("")}
                        onChange={(e) =>
                          setEdit({ ...edit, [k]: e.target.value })
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    const a = assess(edit, prefs, lang);
                    setEdit({
                      ...edit,
                      status: a.fit,
                      next: edit.next || a.next,
                    });
                    setMsg(t("applyFitDone"));
                  }}
                >
                  <Sparkles size={17} /> {t("applyFit")}
                </button>
                <button disabled={busy} className="primary">
                  {busy ? t("saving") : t("saveCard")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {detail &&
        (() => {
          const a = assess(detail, prefs, lang);
          return (
            <div className="overlay">
              <section role="dialog" aria-modal="true" className="modal">
                <div className="modalhead">
                  <div>
                    <small>{lv(detail.company)}</small>
                    <h2>{detail.title}</h2>
                  </div>
                  <button
                    aria-label={t("close")}
                    onClick={() => setDetail(null)}
                  >
                    <X />
                  </button>
                </div>
                <div className="analysisbanner">
                  <Sparkles />
                  <div>
                    <b>{detail.verdict || lv(a.fit)}</b>
                    <p>
                      {a.matches.length
                        ? t("matchesIn", { list: a.matches.join(", ") })
                        : t("noMatchesIn")}{" "}
                      {a.barriers.length
                        ? t("conditionsCheck")
                        : t("conditionsConfirm")}
                    </p>
                  </div>
                </div>
                <small className="hint">{t("ruleNote")}</small>
                <h3>{t("whyFits")}</h3>
                <p>
                  {a.matches.length ? a.matches.join(" · ") : t("noMatchesAdd")}
                </p>
                <h3>{t("barriersTitle")}</h3>
                <p>
                  {[
                    ...a.barriers,
                    ...(a.missing.length ? [t("someMissing")] : []),
                    detail.risks,
                  ]
                    .filter(Boolean)
                    .join(" · ") || t("noBarriers")}
                </p>
                <h3>{t("questionsTitle")}</h3>
                <ul>
                  {[...a.questions, t("qAcceptance")].map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
                <div className="nextbox">
                  <small>{t("recommendedNext")}</small>
                  <p>{detail.next || a.next}</p>
                </div>
                <h3>{t("draftTitle")}</h3>
                <textarea className="draft" readOnly value={draft(detail, a)} />
                <button
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(draft(detail, a));
                      setMsg(t("copied"));
                    } catch {
                      setMsg(t("copyManual"));
                    }
                  }}
                >
                  {t("copyMessage")}
                </button>
                <h3>{t("positionData")}</h3>
                <dl>
                  {fieldKeys
                    .filter((k) => !["verdict"].includes(k))
                    .map((k) => (
                      <div key={k}>
                        <dt>{fieldName(lang, k)}</dt>
                        <dd>
                          {k === "url" &&
                          /^https?:\/\//.test(detail[k] || "") ? (
                            <button
                              className="textlink"
                              onClick={() => openSource(detail[k])}
                            >
                              {t("openSource")}
                            </button>
                          ) : (
                            lv(detail[k])
                          )}
                        </dd>
                      </div>
                    ))}
                </dl>
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      setEdit({
                        ...detail,
                        id: demo ? crypto.randomUUID() : detail.id,
                      });
                      setDetail(null);
                    }}
                  >
                    {demo ? t("editAndSave") : t("editButton")}
                  </button>
                  {!demo && (
                    <button
                      className="danger"
                      onClick={() => setDeleteId(detail.id)}
                    >
                      <Trash2 size={16} /> {t("delete")}
                    </button>
                  )}
                </div>
              </section>
            </div>
          );
        })()}
      {compare && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal wide">
            <div className="modalhead">
              <div>
                <small>{t("compareCaps")}</small>
                <h2>{t("compareTitle")}</h2>
              </div>
              <button aria-label={t("close")} onClick={() => setCompare(false)}>
                <X />
              </button>
            </div>
            {selected.length < 2 ? (
              <p>{t("compareNeedTwo")}</p>
            ) : (
              <>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("criterion")}</th>
                        {data
                          .filter((p) => selected.includes(p.id))
                          .map((p) => (
                            <th key={p.id}>{p.title}</th>
                          ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        "company",
                        "format",
                        "country",
                        "language",
                        "spoken",
                        "salary",
                        "status",
                        "next",
                        "due",
                        "risks",
                        "score",
                        "skills",
                      ].map((k) => (
                        <tr key={k}>
                          <th>
                            {k === "score"
                              ? t("scoreRow")
                              : k === "skills"
                                ? t("skillsRow")
                                : fieldName(lang, k)}
                          </th>
                          {data
                            .filter((p) => selected.includes(p.id))
                            .map((p) => (
                              <td key={p.id}>
                                {k === "score"
                                  ? assess(p, prefs, lang).score + "%"
                                  : k === "skills"
                                    ? assess(p, prefs, lang).matches.join(
                                        ", ",
                                      ) || lv("")
                                    : lv(p[k])}
                              </td>
                            ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="nextbox">
                  <b>{t("priority")}</b>
                  <p>
                    {
                      [...data]
                        .filter((p) => selected.includes(p.id))
                        .sort(
                          (a, b) =>
                            assess(b, prefs, lang).score -
                            assess(a, prefs, lang).score,
                        )[0]?.title
                    }{" "}
                    {t("priorityText")}
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {profile && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal">
            <div className="modalhead">
              <h2>{t("profileTitle")}</h2>
              <button aria-label={t("close")} onClick={() => setProfile(false)}>
                <X />
              </button>
            </div>
            <p>{t("workFrom")}</p>
            <div className="nextbox">
              <b>{t("preferences")}</b>
              <p>
                {t("prefRemote")}{" "}
                {prefs.english ? t("prefEnglishOn") : t("prefEnglishOff")}
              </p>
              <label className="prefcheck">
                <input
                  type="checkbox"
                  checked={prefs.english}
                  onChange={(e) =>
                    setPrefs({ ...prefs, english: e.target.checked })
                  }
                />
                {t("prefEnglishCheck")}
              </label>
            </div>
            <h3>{t("experienceTitle")}</h3>
            <p>{t("experienceText")}</p>
            <h3>{t("targetsTitle")}</h3>
            <p>{t("targetsText")}</p>
            <p className="hint">{t("profileHint")}</p>
          </section>
        </div>
      )}
      {importPreview && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal">
            <div className="modalhead">
              <h2>{t("importTitle")}</h2>
              <button
                aria-label={t("close")}
                disabled={busy}
                onClick={() => setImportPreview(null)}
              >
                <X />
              </button>
            </div>
            <p>{t("importCount", { n: importPreview.length })}</p>
            <p className="hint">{t("importHint")}</p>
            <div className="actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setImportPreview(null)}
              >
                {t("cancel")}
              </button>
              <button className="primary" disabled={busy} onClick={importData}>
                {busy ? t("importing") : t("importAdd")}
              </button>
            </div>
          </section>
        </div>
      )}
      {deleteId && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal">
            <h2>{t("deleteTitle")}</h2>
            <p>{t("deleteText")}</p>
            <div className="actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setDeleteId(null)}
              >
                {t("cancel")}
              </button>
              <button className="danger" disabled={busy} onClick={remove}>
                {t("delete")}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
