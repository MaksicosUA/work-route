import { useState, useEffect, useRef, type PointerEvent } from "react";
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
  Archive,
  ShieldCheck,
  Building2,
} from "lucide-react";
import {
  assess,
  fieldKeys,
  statuses,
  movedTo,
  isDrag,
  edgeScroll,
  isDismissed,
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
  profileLabel,
  type Key,
  type Lang,
} from "./i18n";
import {
  countryLabel,
  emptyProfile,
  languageLabel,
  workingLanguages,
  type Profile,
} from "./profile";
import { demoCards, demoProfile } from "./demo";
import ProfileForm from "./ProfileForm";
import {
  beforeApplication,
  canCheck,
  checkOf,
  employerOf,
  factsOf,
  hasCompany,
  hostOf,
  isArchived,
  noChecks,
  outcomeKey,
  outcomeNoteKey,
  parseChecks,
  problemKey,
  proofKey,
  reasonKey,
  verdictKey,
  type Checks,
} from "./check";
const ALL = "all";
const ARCHIVE = "archive";
// After this time an unanswered request most likely means the runner is off.
const RUNNER_ANSWERS_MS = 60_000;
// The employer check uses the local model and may stand in its queue.
const EMPLOYER_ANSWERS_MS = 180_000;
type Drag = { p: P; x: number; y: number; over: string | null };
type Undo = { text: string; id: string; from: string };
export default function App() {
  const [rows, setRows] = useState<P[]>([]),
    [checks, setChecks] = useState<Checks>(noChecks),
    [demo, setDemo] = useState(false),
    [view, setView] = useState(ALL),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState(ALL),
    [selected, setSelected] = useState<string[]>([]),
    [edit, setEdit] = useState<P | null>(null),
    [detail, setDetail] = useState<P | null>(null),
    [compare, setCompare] = useState(false),
    [msg, setMsg] = useState(""),
    [drag, setDrag] = useState<Drag | null>(null),
    [undo, setUndo] = useState<Undo | null>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [profileOpen, setProfileOpen] = useState(false),
    [profile, setProfile] = useState<Profile | null>(null),
    [importPreview, setImportPreview] = useState<P[] | null>(null),
    [deleteId, setDeleteId] = useState<string | null>(null),
    [zoom, setZoom] = useState(() => parseZoom(localStorage.getItem("zoom"))),
    [prefs, setPrefs] = useState<Prefs>(() =>
      parsePrefs(localStorage.getItem("prefs")),
    ),
    [lang, setLang] = useState<Lang>(() =>
      parseLang(localStorage.getItem("lang"), navigator.language),
    );
  const t = (key: Key, vars?: Record<string, string | number>) =>
    translate(lang, key, vars);
  const lv = (value: string | undefined) => valueLabel(lang, value);
  const fileInput = useRef<HTMLInputElement>(null);
  // A drag outlives renders, and the list may be re-read in the middle of it.
  const latest = useRef(rows);
  latest.current = rows;
  const checksNow = useRef(checks);
  checksNow.current = checks;
  const endDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => endDrag.current?.(), []);
  // mode "auto" is the silent background refresh: no toast, errors stay quiet
  async function load(mode: "start" | "manual" | "auto" = "start") {
    try {
      const list = await invoke<P[]>("list_positions");
      setRows(list);
      await loadChecks();
      if (mode === "manual") setMsg(t("listRefreshed", { n: list.length }));
    } catch (e) {
      if (mode !== "auto") setMsg(t("dbError") + String(e));
    } finally {
      setLoading(false);
    }
  }
  async function loadChecks() {
    setChecks(parseChecks(await invoke("list_checks")));
  }
  async function requestChecks(cards: P[]) {
    const ids = cards.filter(canCheck).map((p) => p.id);
    if (!ids.length) return setMsg(t("checkNoLink"));
    try {
      await invoke("request_checks", { ids });
      await loadChecks();
      setMsg(t("checkSent", { n: ids.length }));
    } catch (e) {
      setMsg(t("checkError") + String(e));
    }
  }
  async function requestEmployerCheck(p: P) {
    try {
      await invoke("request_employer_checks", { ids: [p.id] });
      await loadChecks();
      setMsg(t("employerSent"));
    } catch (e) {
      setMsg(t("checkError") + String(e));
    }
  }
  async function returnCard(p: P) {
    try {
      await invoke("keep_position", { id: p.id });
      await loadChecks();
      setMsg(t("returned", { title: p.title }));
    } catch (e) {
      setMsg(t("saveError") + String(e));
    }
  }
  async function loadProfile() {
    try {
      setProfile(await invoke<Profile | null>("load_profile"));
    } catch (e) {
      setMsg(t("profileError") + String(e));
    }
  }
  async function saveProfile(next: Profile, nextPrefs: Prefs) {
    setBusy(true);
    try {
      await invoke("save_profile", { profile: next });
      setProfile(next);
      setPrefs(nextPrefs);
      setProfileOpen(false);
      setMsg(t("profileSaved"));
    } catch (e) {
      setMsg(t("profileSaveError") + String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
    loadProfile();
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
  // While a check is on its way, its result is looked up every few seconds.
  const waiting =
    Object.keys(checks.pending).length +
      Object.keys(checks.employerPending).length >
    0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => loadChecks().catch(() => undefined),
      3000,
    );
    return () => window.clearInterval(timer);
  }, [waiting]);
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
        setProfileOpen(false);
        setImportPreview(null);
        setDeleteId(null);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [busy]);
  const data = demo ? demoCards(lang) : rows;
  // The samples have a sample profile until there is a real one.
  const active = profile ?? (demo ? demoProfile(lang) : null);
  const review = (p: P) => assess(p, active, prefs, lang);
  const archived = (p: P) => !demo && isArchived(p, checks);
  const live = data.filter((p) => !archived(p));
  const open = live.filter((p) => !isDismissed(p));
  const shown = (
    view === ARCHIVE ? data.filter(archived) : view === ALL ? open : live
  ).filter(
    (p) =>
      (view === ALL || view === ARCHIVE || p.status === view) &&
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
      : active?.skills.length
        ? t("draftSkills", {
            list: active.skills
              .slice(0, 3)
              .map((x) => x.name)
              .join(", "),
          })
        : "") +
    (a.questions.slice(0, 3).join(" ") || t("draftNextStages"));
  async function moveTo(id: string, status: string, canUndo = true) {
    const now = latest.current.find((x) => x.id === id);
    const next = now && movedTo(now, status);
    if (!now || !next) return;
    setBusy(true);
    try {
      // Moving a card out of the archive by hand is a decision to keep it.
      const back =
        isArchived(now, checksNow.current) &&
        beforeApplication.includes(status);
      await invoke("save_position", { position: next });
      setRows((old) => old.map((x) => (x.id === id ? next : x)));
      if (back) {
        await invoke("keep_position", { id });
        await loadChecks();
      }
      const text = t("movedTo", { title: next.title, stage: lv(status) });
      setMsg(text);
      setUndo(canUndo ? { text, id, from: now.status } : null);
    } catch (e) {
      setMsg(t("saveError") + String(e));
    } finally {
      setBusy(false);
    }
  }
  // Pointer events instead of the drag and drop of the browser: a card can be
  // taken by its title too, which is a button.
  function startDrag(e: PointerEvent, p: P) {
    if (demo || busy || e.button !== 0 || e.pointerType === "touch") return;
    if ((e.target as Element).closest("input, select")) return;
    endDrag.current?.();
    const { clientX: x0, clientY: y0, pointerId } = e;
    let over: string | null = null;
    let active = false;
    let [x, y] = [x0, y0];
    // A stage below or above the visible part of the menu: the menu scrolls
    // while the card is held at its edge.
    const menu = document.querySelector("aside");
    const scroll = window.setInterval(() => {
      const box = menu?.getBoundingClientRect();
      if (!active || !menu || !box) return;
      menu.scrollTop += edgeScroll(x, y, box);
    }, 20);
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      if (!active) {
        if (!isDrag(m.clientX - x0, m.clientY - y0)) return;
        active = true;
        window.getSelection()?.removeAllRanges();
        document.body.classList.add("dragging");
      }
      [x, y] = [m.clientX, m.clientY];
      const stage = document
        .elementFromPoint(m.clientX, m.clientY)
        ?.closest("[data-stage]");
      over = stage?.getAttribute("data-stage") ?? null;
      setDrag({ p, x: m.clientX, y: m.clientY, over });
    };
    const end = () => {
      window.clearInterval(scroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
      document.removeEventListener("keydown", escape, true);
      document.body.classList.remove("dragging");
      endDrag.current = null;
      setDrag(null);
    };
    const up = (u: globalThis.PointerEvent) => {
      if (u.pointerId !== pointerId) return;
      const target = active ? over : null;
      if (active) {
        // The release over the same button would count as a click on it.
        const swallow = (c: MouseEvent) => {
          c.preventDefault();
          c.stopPropagation();
        };
        window.addEventListener("click", swallow, true);
        setTimeout(() => window.removeEventListener("click", swallow, true));
      }
      end();
      if (target) moveTo(p.id, target);
    };
    const escape = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !active) return;
      k.stopPropagation();
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", end);
    document.addEventListener("keydown", escape, true);
    endDrag.current = end;
  }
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
  const checkLabel = (p: P) => {
    if (demo) return null;
    const check = checkOf(p, checks);
    const employer = employerOf(p, checks);
    const asked = p.id in checks.pending;
    if (!check && !asked && !employer) return null;
    return (
      <div className="checkrow">
        {(asked || check) && (
          <span
            className={"checklabel " + (asked ? "pending" : check?.verdict)}
          >
            {asked ? t("checkPending") : check && t(verdictKey[check.verdict])}
          </span>
        )}
        {employer && (
          <span className={"checklabel " + employer.outcome}>
            {t(outcomeKey[employer.outcome])}
          </span>
        )}
        {archived(p) && (
          <button onClick={() => returnCard(p)}>{t("returnCard")}</button>
        )}
      </div>
    );
  };
  // One click sorts a card out; the message after it has an Undo button.
  const sortButtons = (p: P) => {
    if (demo) return null;
    const actions: [string, Key, Key][] = isDismissed(p)
      ? [["Новые", "sortBack", "sortBackHint"]]
      : beforeApplication.includes(p.status)
        ? [
            ["Не подходит", "sortUnfit", "sortUnfitHint"],
            ["Мусор", "sortJunk", "sortJunkHint"],
          ]
        : [];
    if (!actions.length) return null;
    return (
      <div className="sortrow">
        {actions.map(([status, label, hint]) => (
          <button
            key={status}
            title={t(hint)}
            disabled={busy}
            onClick={async () => {
              await moveTo(p.id, status);
              setDetail(null);
            }}
          >
            {t(label)}
          </button>
        ))}
      </div>
    );
  };
  const checkedAt = (value: string) => {
    const at = new Date(value);
    if (Number.isNaN(at.getTime())) return null;
    const d = at.toLocaleString(lang === "uk" ? "uk-UA" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    return <small>{t("checkedAt", { d })}</small>;
  };
  const employerDetails = (p: P) => {
    const employer = employerOf(p, checks);
    const asked = checks.employerPending[p.id];
    const note = employer && outcomeNoteKey[employer.outcome];
    return (
      <section className="checkbox" aria-label={t("employerTitle")}>
        <h3>{t("employerTitle")}</h3>
        {asked && (
          <p>
            {Date.now() - Date.parse(asked) > EMPLOYER_ANSWERS_MS
              ? t("employerWaiting")
              : t("employerPending")}
          </p>
        )}
        {employer ? (
          <>
            <p>
              <span className={"checklabel " + employer.outcome}>
                {t(outcomeKey[employer.outcome])}
              </span>{" "}
              {checkedAt(employer.at)}
            </p>
            {note && <p>{t(note)}</p>}
            {employer.proofs.map((x, i) => (
              <div className="proof" key={i}>
                <b>{t(proofKey(x.code))}</b>
                {x.quote && <blockquote>{x.quote}</blockquote>}
                {hostOf(x.url) && (
                  <button
                    className="textlink"
                    onClick={() => openSource(x.url)}
                  >
                    {t("openLink", { v: hostOf(x.url) })}
                  </button>
                )}
              </div>
            ))}
          </>
        ) : (
          !asked && (
            <p>{t(hasCompany(p) ? "employerNone" : "employerNeedsName")}</p>
          )
        )}
        <small className="hint">{t("employerNote")}</small>
        <div className="checkactions">
          <button
            className="secondary"
            disabled={!hasCompany(p) || !!asked}
            onClick={() => requestEmployerCheck(p)}
          >
            <Building2 size={16} /> {t("employerNow")}
          </button>
        </div>
      </section>
    );
  };
  const checkDetails = (p: P) => {
    const check = checkOf(p, checks);
    const asked = checks.pending[p.id];
    return (
      <section className="checkbox" aria-label={t("checkTitle")}>
        <h3>{t("checkTitle")}</h3>
        {asked && (
          <p>
            {Date.now() - Date.parse(asked) > RUNNER_ANSWERS_MS
              ? t("checkWaiting")
              : t("checkPending")}
          </p>
        )}
        {check ? (
          <>
            <p>
              <span className={"checklabel " + check.verdict}>
                {t(verdictKey[check.verdict])}
              </span>{" "}
              {checkedAt(check.at)}
            </p>
            {check.verdict === "unknown" && (
              <p>{t(problemKey(check.problem))}</p>
            )}
            {check.reasons.map((r, i) => (
              <div key={i}>
                <p>{t(reasonKey(r.code))}</p>
                {r.quote && <blockquote>{r.quote}</blockquote>}
              </div>
            ))}
            {factsOf(check).map((f) => (
              <p className="fact" key={f.key}>
                {t(f.key, f.vars)}
              </p>
            ))}
          </>
        ) : (
          !asked && <p>{t("checkNone")}</p>
        )}
        <small className="hint">{t("checkNote")}</small>
        <div className="checkactions">
          <button
            className="secondary"
            disabled={!canCheck(p) || !!asked}
            onClick={() => requestChecks([p])}
          >
            <ShieldCheck size={16} /> {t("checkNow")}
          </button>
          {archived(p) && (
            <button className="secondary" onClick={() => returnCard(p)}>
              <Archive size={16} /> {t("returnCard")}
            </button>
          )}
        </div>
      </section>
    );
  };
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
              data-stage={s === ALL ? undefined : s}
              className={
                (view === s ? "active" : "") +
                (drag && s !== ALL && s !== drag.p.status ? " target" : "") +
                (drag?.over === s && s !== drag.p.status ? " over" : "")
              }
              onClick={() => setView(s)}
            >
              <span className={"navicon c" + i}>
                {
                  ["▦", "○", "✓", "◈", "↗", "◷", "◇", "◉", "×", "▣", "⊘", "⊗"][
                    i
                  ]
                }
              </span>
              {s === ALL ? t("allPositions") : lv(s)}
              <em>
                {s === ALL
                  ? open.length
                  : live.filter((p) => p.status === s).length}
              </em>
            </button>
          ))}
          <button
            className={"archivenav" + (view === ARCHIVE ? " active" : "")}
            onClick={() => setView(ARCHIVE)}
          >
            <span className="navicon">
              <Archive size={15} />
            </span>
            {t("archive")}
            <em>{data.length - live.length}</em>
          </button>
        </nav>
        <div className="sidebottom">
          <button onClick={() => setProfileOpen(true)}>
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
          {active ? (
            <>
              <b>
                {active.formats.map((f) => profileLabel(lang, f)).join(" / ")}
              </b>
              <b>
                {workingLanguages(active, prefs.workLevel)
                  .map((l) => languageLabel(lang, l.name))
                  .join(" / ") || lv("")}
              </b>
              <b>{countryLabel(lang, active)}</b>
              <span className="muted">
                {[
                  active.headline,
                  ...active.skills.slice(0, 3).map((x) => x.name),
                ].join(" · ")}
              </span>
            </>
          ) : (
            <span className="muted">{t("noProfile")}</span>
          )}
          <button onClick={() => setProfileOpen(true)}>
            {profile ? t("profileLink") : t("fillProfile")}{" "}
            <ArrowUpRight size={14} />
          </button>
        </div>
        <section className="stats">
          {(
            [
              [
                t("statInWork"),
                open.filter(
                  (p) => !["Отказ", "Оплачиваемая работа"].includes(p.status),
                ).length,
                t("statInWorkSub"),
                <BriefcaseBusiness key="a" />,
              ],
              [
                t("statGood"),
                live.filter(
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
                {view === ALL
                  ? t("allPositions")
                  : view === ARCHIVE
                    ? t("archive")
                    : lv(view)}{" "}
                <span>{shown.length}</span>
              </h2>
              <p>
                {demo
                  ? t("demoNote")
                  : view === ARCHIVE
                    ? t("archiveNote")
                    : view === "Не подходит"
                      ? t("unfitNote")
                      : view === "Мусор"
                        ? t("junkNote")
                        : t("listNote")}
              </p>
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
              {!demo && (
                <button
                  onClick={() =>
                    requestChecks(rows.filter((p) => selected.includes(p.id)))
                  }
                >
                  <ShieldCheck size={14} /> {t("checkSelected")}
                </button>
              )}
            </div>
          )}
          <div className="cards">
            {shown.map((p) => {
              const a = review(p);
              return (
                <article
                  className={
                    "card" +
                    (demo ? "" : " movable") +
                    (drag?.p.id === p.id ? " lifted" : "")
                  }
                  key={p.id}
                  onPointerDown={(e) => startDrag(e, p)}
                >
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
                    <select
                      className={
                        "badge " +
                        (p.status === "Подходит"
                          ? "green"
                          : p.status === "Нужно проверить"
                            ? "amber"
                            : "")
                      }
                      aria-label={t("stageOf", { title: p.title })}
                      title={demo ? undefined : t("stageMenuHint")}
                      disabled={demo || busy}
                      value={p.status}
                      onChange={(e) => moveTo(p.id, e.target.value)}
                    >
                      {(statuses.includes(p.status)
                        ? statuses
                        : [p.status, ...statuses]
                      ).map((s) => (
                        <option key={s} value={s}>
                          {lv(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button className="cardtitle" onClick={() => setDetail(p)}>
                    {p.title}
                    <ArrowUpRight size={18} />
                  </button>
                  <div className="metarow">
                    <span>{lv(p.format)}</span>
                    <span>{lv(p.language)}</span>
                  </div>
                  {checkLabel(p)}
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
                  {sortButtons(p)}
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
              {view === ARCHIVE && !loading ? (
                <>
                  <h3>{t("archiveEmpty")}</h3>
                  <p>{t("archiveEmptyText")}</p>
                </>
              ) : (
                <>
                  <h3>{loading ? t("loading") : t("emptyTitle")}</h3>
                  <p>
                    {t("emptyText1")}
                    <br />
                    {t("emptyText2")}
                  </p>
                  <button className="primary" onClick={add}>
                    <Plus size={17} /> {t("firstPosition")}
                  </button>
                </>
              )}
            </div>
          )}
        </section>
        <footer>
          <span>{t("footer")}</span>
        </footer>
      </main>
      {drag && (
        <div
          className="dragghost"
          style={{ left: drag.x + 14, top: drag.y + 10 }}
        >
          <b>{drag.p.title}</b>
          <small>
            {drag.over && drag.over !== drag.p.status
              ? "→ " + lv(drag.over)
              : t("dropHint")}
          </small>
        </div>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
          {undo?.text === msg && (
            <button
              className="undo"
              disabled={busy}
              onClick={() => moveTo(undo.id, undo.from, false)}
            >
              {t("undoMove")}
            </button>
          )}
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
                    const a = review(edit);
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
          const a = review(detail);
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
                {sortButtons(detail)}
                {!demo && checkDetails(detail)}
                {!demo && employerDetails(detail)}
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
                                  ? review(p).score + "%"
                                  : k === "skills"
                                    ? review(p).matches.join(", ") || lv("")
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
                        .sort((a, b) => review(b).score - review(a).score)[0]
                        ?.title
                    }{" "}
                    {t("priorityText")}
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {profileOpen && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal wide">
            <div className="modalhead">
              <h2>{t("profileTitle")}</h2>
              <button
                aria-label={t("close")}
                onClick={() => setProfileOpen(false)}
              >
                <X />
              </button>
            </div>
            <ProfileForm
              initial={profile ?? emptyProfile()}
              prefs={prefs}
              lang={lang}
              busy={busy}
              onSave={saveProfile}
              onError={setMsg}
            />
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
