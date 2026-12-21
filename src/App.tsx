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
  fields,
  statuses,
  parseZoom,
  nextZoom,
  parsePrefs,
  type P,
  type Prefs,
} from "./model";
const demos: P[] = [
  {
    id: "demo1",
    company: "Пример · AI-продукт",
    title: "AI Automation Engineer",
    kind: "Вакансия",
    format: "Полностью remote",
    country: "Без ограничений",
    language: "Русский",
    spoken: "Нет",
    requirements:
      "Python, FastAPI, n8n, LLM, JSON. Автоматизация внутренних процессов.",
    salary: "не указано",
    status: "Подходит",
    next: "Уточнить бюджет и подготовить отклик",
    due: "",
    url: "",
  },
  {
    id: "demo2",
    company: "Пример · Фриланс-проект",
    title: "RAG-поиск по базе знаний",
    kind: "Проект",
    format: "Полностью remote",
    country: "Весь мир",
    language: "Украинский",
    spoken: "Нет",
    requirements:
      "Python, FastAPI, RAG, Qdrant, BM25, rerank, evaluation, JSON",
    salary: "не указано",
    status: "Нужно подать заявку",
    next: "Уточнить объём базы и критерии приёмки",
    url: "",
  },
  {
    id: "demo3",
    company: "Пример · Исследовательская команда",
    title: "LLM Evaluation Specialist",
    kind: "Вакансия",
    format: "Полностью remote",
    country: "ЕС",
    language: "Английский",
    spoken: "Да",
    requirements: "Python, LLM evaluation, анализ структурированных данных",
    salary: "не указано",
    status: "Нужно проверить",
    next: "Проверить язык и географию найма",
    url: "",
  },
];
export default function App() {
  const [rows, setRows] = useState<P[]>([]),
    [demo, setDemo] = useState(false),
    [view, setView] = useState("Все позиции"),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState("Все форматы"),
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
    );
  const fileInput = useRef<HTMLInputElement>(null);
  // mode "auto" is the silent background refresh: no toast, errors stay quiet
  async function load(mode: "start" | "manual" | "auto" = "start") {
    try {
      const list = await invoke<P[]>("list_positions");
      setRows(list);
      if (mode === "manual")
        setMsg("Список обновлён: карточек — " + list.length);
    } catch (e) {
      if (mode !== "auto") setMsg("Не удалось открыть базу: " + String(e));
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
    localStorage.setItem("zoom", String(zoom));
    try {
      getCurrentWebview()
        .setZoom(zoom)
        .catch((e) => setMsg("Не удалось изменить масштаб: " + String(e)));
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
  const data = demo ? demos : rows;
  const shown = data.filter(
    (p) =>
      (view === "Все позиции" || p.status === view) &&
      (!query ||
        (p.title + " " + p.company + " " + p.requirements)
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (kind === "Все форматы" || p.kind === kind),
  );
  async function save(p: P) {
    setBusy(true);
    try {
      await invoke("save_position", { position: p });
      setRows((old) => [...old.filter((x) => x.id !== p.id), p]);
      setEdit(null);
      setDetail(null);
      setDemo(false);
      setSelected([]);
      setMsg("Карточка сохранена на компьютере");
    } catch (e) {
      setMsg("Не удалось сохранить: " + String(e));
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
      setMsg("Карточка удалена");
    } catch (e) {
      setMsg("Удаление не удалось: " + String(e));
    } finally {
      setBusy(false);
    }
  }
  async function readImport(file: File) {
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("Файл больше 10 МБ");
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
        throw Error("Ожидается JSON-экспорт карточек из Рабочего маршрута");
      setImportPreview(input);
    } catch (e) {
      setMsg("Импорт не выполнен: " + String(e));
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
      setMsg("Добавлено карточек: " + added + ". Совпадающие ID пропущены.");
    } catch (e) {
      setMsg("Импорт не выполнен: " + String(e));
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
      setMsg("Резервная копия сохранена: " + path);
    } catch (e) {
      setMsg("Экспорт не выполнен: " + String(e));
    }
  }
  async function openSource(url: string) {
    try {
      await invoke("open_source", { url });
    } catch (e) {
      setMsg("Не удалось открыть ссылку: " + String(e));
    }
  }
  return (
    <div className="shell">
      <aside>
        <a className="brand" href="/">
          <span className="logo">
            <Layers3 size={23} />
          </span>
          рабочий маршрут<span className="branddot">↗</span>
        </a>
        <div className="workspace">
          <span className="avatar">Р</span>
          <div>
            <b>Рабочее пространство</b>
            <small>Личный поиск работы</small>
          </div>
          <span className="online" />
        </div>
        <div className="navtitle">МОЙ КОНВЕЙЕР</div>
        <nav>
          {["Все позиции", ...statuses].map((s, i) => (
            <button
              key={s}
              className={view === s ? "active" : ""}
              onClick={() => setView(s)}
            >
              <span className={"navicon c" + i}>
                {["▦", "○", "✓", "◈", "↗", "◷", "◇", "◉", "×", "▣"][i]}
              </span>
              {s}
              <em>
                {s === "Все позиции"
                  ? data.length
                  : data.filter((p) => p.status === s).length}
              </em>
            </button>
          ))}
        </nav>
        <div className="sidebottom">
          <button onClick={() => setProfile(true)}>
            <Settings2 size={17} /> Мой профиль и критерии
          </button>
          <div className="zoomctl" title="Ctrl + / Ctrl − / Ctrl 0">
            Масштаб
            <button
              aria-label="Уменьшить масштаб"
              onClick={() => setZoom((z) => nextZoom(z, -1))}
            >
              −
            </button>
            <button aria-label="Сбросить масштаб" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button
              aria-label="Увеличить масштаб"
              onClick={() => setZoom((z) => nextZoom(z, 1))}
            >
              +
            </button>
          </div>
          <div className="localinfo">
            <span className="online" /> Работает без подписки{" "}
            <small>SQLite · данные на компьютере</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div className="breadcrumb">
            Рабочее пространство <ChevronRight size={14} /> Поиск работы
          </div>
          <div className="headeractions">
            <button
              className="quiet"
              title="Перечитать карточки из базы"
              onClick={() => load("manual")}
            >
              <RefreshCw size={16} /> Обновить
            </button>
            <button
              className="quiet"
              onClick={() => fileInput.current?.click()}
            >
              Импорт JSON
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
              <Download size={16} /> Резервная копия
            </button>
          </div>
        </header>
        <section className="heading">
          <div>
            <div className="eyebrow">ФОКУС НА СЛЕДУЮЩЕМ ШАГЕ</div>
            <h1>
              Твоя следующая работа<span>.</span>
            </h1>
            <p>
              От первой ссылки до оплачиваемого проекта — всё в одном маршруте.
            </p>
          </div>
          <button className="primary" onClick={add}>
            <Plus size={18} /> Добавить позицию
          </button>
        </section>
        <div className="criteria">
          <span>
            <span className="online" /> Твои ориентиры
          </span>
          <b>Полностью remote</b>
          <b>{prefs.english ? "Рабочий язык · EN" : "Рабочий язык"}</b>
          <b>{prefs.english ? "Созвоны EN — ок" : "Созвоны — уточнять"}</b>
          <span className="muted">Python · AI · автоматизация</span>
          <button onClick={() => setProfile(true)}>
            Профиль <ArrowUpRight size={14} />
          </button>
        </div>
        <section className="stats">
          {[
            [
              "В работе",
              data.filter(
                (p) => !["Отказ", "Оплачиваемая работа"].includes(p.status),
              ).length,
              "Все возможности в одном месте",
              <BriefcaseBusiness key="a" />,
            ],
            [
              "Хорошее совпадение",
              data.filter(
                (p) =>
                  p.status === "Подходит" || p.status === "Нужно подать заявку",
              ).length,
              "Есть повод сделать следующий шаг",
              <Sparkles key="b" />,
            ],
            [
              "Ожидаю ответ",
              data.filter((p) => p.status === "Ожидаю ответ").length,
              "Поддерживай контакт",
              <Clock3 key="c" />,
            ],
            [
              "Оплачиваемая работа",
              data.filter((p) => p.status === "Оплачиваемая работа").length,
              "Результат твоего маршрута",
              <Check key="d" />,
            ],
          ].map(([label, n, sub, icon], i) => (
            <div className={"stat stat" + i} key={String(label)}>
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
            <b>Как работает отбор</b>
            <span>Ты контролируешь каждый этап</span>
          </div>
          {[
            "Сбор",
            "Фильтрация",
            "Совпадение",
            "Сравнение",
            "Рекомендация",
            "Следующий шаг",
          ].map((s, i) => (
            <button
              key={s}
              onClick={() => {
                if (i === 0) add();
                else if (i === 3) {
                  setCompare(true);
                } else
                  setMsg(
                    "Открой карточку: раздел «Разбор позиции» содержит фильтрацию, совпадения, рекомендацию и следующий шаг.",
                  );
              }}
            >
              <em>{String(i + 1).padStart(2, "0")}</em>
              {s}
              {i < 5 && <ChevronRight size={13} />}
            </button>
          ))}
        </section>
        <section className="listarea">
          <div className="listheading">
            <div>
              <h2>
                {view} <span>{shown.length}</span>
              </h2>
              <p>
                {demo
                  ? "Учебные примеры — это не действующие предложения"
                  : "Возможности, которые ты выбираешь осознанно"}
              </p>
            </div>
            <button
              className={demo ? "demobutton on" : "demobutton"}
              onClick={() => {
                setDemo(!demo);
                setSelected([]);
              }}
            >
              {demo ? "Выйти из примеров" : "Показать примеры"}
            </button>
          </div>
          <div className="toolbar">
            <label className="search">
              <Search size={17} />
              <input
                aria-label="Поиск позиций"
                placeholder="Поиск по компании, роли или навыку"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="Тип позиции"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              {["Все форматы", "Вакансия", "Проект"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="secondary" onClick={() => setCompare(true)}>
              <GitCompareArrows size={17} /> Сравнить{" "}
              {selected.length > 0 && <b>{selected.length}</b>}
            </button>
          </div>
          {selected.length > 0 && (
            <div className="selection">
              Выбрано: {selected.length}{" "}
              <button onClick={() => setSelected([])}>Снять выбор</button>
            </div>
          )}
          <div className="cards">
            {shown.map((p) => {
              const a = assess(p, prefs);
              return (
                <article className="card" key={p.id}>
                  <div className="cardtop">
                    <input
                      aria-label={"Сравнить " + p.title}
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
                      {p.company || "не указано"}
                      <small>{p.kind || "не указано"}</small>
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
                      {p.status}
                    </span>
                  </div>
                  <button className="cardtitle" onClick={() => setDetail(p)}>
                    {p.title}
                    <ArrowUpRight size={18} />
                  </button>
                  <div className="metarow">
                    <span>{p.format || "не указано"}</span>
                    <span>{p.language || "не указано"}</span>
                  </div>
                  <div className="salary">{p.salary || "не указано"}</div>
                  <div className="match">
                    <span>Совпадение навыков и условий</span>
                    <b>{a.score}%</b>
                    <div>
                      <i style={{ width: a.score + "%" }} />
                    </div>
                  </div>
                  <div className="tags">
                    {a.matches.length ? (
                      a.matches.slice(0, 4).map((s) => <span key={s}>{s}</span>)
                    ) : (
                      <span>Нужны требования для оценки</span>
                    )}
                  </div>
                  <div className="cardnext">
                    <span className="nexticon">
                      <ArrowRight size={17} />
                    </span>
                    <div>
                      <small>СЛЕДУЮЩИЙ ШАГ {p.due && " · " + p.due}</small>
                      <p>{p.next || a.next}</p>
                    </div>
                  </div>
                  <div className="cardfooter">
                    <span>{p.published || "не указано"}</span>
                    <button onClick={() => setDetail(p)}>
                      Разобрать позицию <ChevronRight size={14} />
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
              <h3>
                {loading
                  ? "Загружаем твой маршрут…"
                  : "Здесь начинается следующий шаг"}
              </h3>
              <p>
                Добавь ссылку и описание вакансии или создай карточку вручную.
                <br />
                Приложение поможет сопоставить требования с твоим опытом.
              </p>
              <button className="primary" onClick={add}>
                <Plus size={17} /> Первая позиция
              </button>
            </div>
          )}
        </section>
        <footer>
          <span>Меньше хаоса. Больше осмысленных шагов.</span>
        </footer>
      </main>
      {msg && (
        <div role="status" className="toast">
          {msg}
          <button aria-label="Закрыть уведомление" onClick={() => setMsg("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {edit && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal wide">
            <div className="modalhead">
              <div>
                <small>СБОР → ОТБОР → СЛЕДУЮЩИЙ ШАГ</small>
                <h2>
                  {rows.some((p) => p.id === edit.id)
                    ? "Редактировать позицию"
                    : "Новая возможность"}
                </h2>
              </div>
              <button aria-label="Закрыть" onClick={() => setEdit(null)}>
                <X />
              </button>
            </div>
            <p className="hint">
              Вставь ссылку и текст объявления. Разбор работает по ключевым
              словам и указанным условиям; содержимое ссылки автоматически не
              загружается.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(edit);
              }}
            >
              <div className="formgrid">
                {Object.entries(fields).map(([k, label]) => (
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
                    {label}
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
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    ) : ["requirements", "risks", "notes", "verdict"].includes(
                        k,
                      ) ? (
                      <textarea
                        rows={k === "requirements" ? 5 : 2}
                        value={edit[k] || ""}
                        placeholder="не указано"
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
                        placeholder={k === "url" ? "https://…" : "не указано"}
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
                    const a = assess(edit, prefs);
                    setEdit({
                      ...edit,
                      status: a.fit,
                      next: edit.next || a.next,
                    });
                    setMsg(
                      "Рекомендация рассчитана по указанным полям. Статус можно изменить вручную.",
                    );
                  }}
                >
                  <Sparkles size={17} /> Применить первичный отбор
                </button>
                <button disabled={busy} className="primary">
                  {busy ? "Сохраняем…" : "Сохранить карточку"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {detail &&
        (() => {
          const a = assess(detail, prefs);
          return (
            <div className="overlay">
              <section role="dialog" aria-modal="true" className="modal">
                <div className="modalhead">
                  <div>
                    <small>{detail.company || "не указано"}</small>
                    <h2>{detail.title}</h2>
                  </div>
                  <button aria-label="Закрыть" onClick={() => setDetail(null)}>
                    <X />
                  </button>
                </div>
                <div className="analysisbanner">
                  <Sparkles />
                  <div>
                    <b>{detail.verdict || a.fit}</b>
                    <p>
                      {a.matches.length
                        ? "В твоём опыте есть совпадения: " +
                          a.matches.join(", ") +
                          "."
                        : "В описании недостаточно подтверждённых совпадений."}{" "}
                      {a.barriers.length
                        ? "Условия требуют уточнения."
                        : "Подтверди условия и обязательные требования."}
                    </p>
                  </div>
                </div>
                <small className="hint">
                  Оценка по правилам и ключевым словам, не AI-проверка. Процент
                  — ориентир, а не вероятность найма.
                </small>
                <h3>Почему подходит</h3>
                <p>
                  {a.matches.length
                    ? a.matches.join(" · ")
                    : "Совпадения не найдены — добавь текст объявления."}
                </p>
                <h3>Барьеры и риски</h3>
                <p>
                  {[
                    ...a.barriers,
                    ...(a.missing.length ? ["Часть условий не указана"] : []),
                    detail.risks,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Явных барьеров в заполненных полях нет."}
                </p>
                <h3>Вопросы заказчику</h3>
                <ul>
                  {[
                    ...a.questions,
                    "Каковы критерии приёмки и сроки оплаты?",
                  ].map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
                <div className="nextbox">
                  <small>РЕКОМЕНДУЕМЫЙ СЛЕДУЮЩИЙ ШАГ</small>
                  <p>{detail.next || a.next}</p>
                </div>
                <h3>Черновик первого сообщения</h3>
                <textarea
                  className="draft"
                  readOnly
                  value={
                    "Здравствуйте! Интересует " +
                    detail.title +
                    ". " +
                    (a.matches.length
                      ? "У меня есть практический опыт: " +
                        a.matches.join(", ") +
                        ". "
                      : "Работаю с Python, FastAPI и LLM-пайплайнами. ") +
                    (a.questions.slice(0, 3).join(" ") ||
                      "Подскажите, каковы ближайшие этапы отбора?")
                  }
                />
                <button
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        "Здравствуйте! Интересует " +
                          detail.title +
                          ". " +
                          (a.matches.length
                            ? "У меня есть практический опыт: " +
                              a.matches.join(", ") +
                              ". "
                            : "Работаю с Python, FastAPI и LLM-пайплайнами. ") +
                          (a.questions.slice(0, 3).join(" ") ||
                            "Подскажите, каковы ближайшие этапы отбора?"),
                      );
                      setMsg("Сообщение скопировано");
                    } catch {
                      setMsg("Выдели и скопируй текст вручную");
                    }
                  }}
                >
                  Скопировать сообщение
                </button>
                <h3>Данные позиции</h3>
                <dl>
                  {Object.entries(fields)
                    .filter(([k]) => !["verdict"].includes(k))
                    .map(([k, label]) => (
                      <div key={k}>
                        <dt>{label}</dt>
                        <dd>
                          {k === "url" &&
                          /^https?:\/\//.test(detail[k] || "") ? (
                            <button
                              className="textlink"
                              onClick={() => openSource(detail[k])}
                            >
                              Открыть источник ↗
                            </button>
                          ) : (
                            detail[k] || "не указано"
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
                    Редактировать {demo ? "и сохранить себе" : ""}
                  </button>
                  {!demo && (
                    <button
                      className="danger"
                      onClick={() => setDeleteId(detail.id)}
                    >
                      <Trash2 size={16} /> Удалить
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
                <small>ВЫБОР СЛЕДУЮЩЕГО ШАГА</small>
                <h2>Сравнение вариантов</h2>
              </div>
              <button aria-label="Закрыть" onClick={() => setCompare(false)}>
                <X />
              </button>
            </div>
            {selected.length < 2 ? (
              <p>
                Отметь галочками минимум две карточки, чтобы сравнить условия и
                совпадения.
              </p>
            ) : (
              <>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Критерий</th>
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
                            {fields[k] ||
                              (k === "score" ? "Совпадение" : "Навыки")}
                          </th>
                          {data
                            .filter((p) => selected.includes(p.id))
                            .map((p) => (
                              <td key={p.id}>
                                {k === "score"
                                  ? assess(p, prefs).score + "%"
                                  : k === "skills"
                                    ? assess(p, prefs).matches.join(", ") ||
                                      "не указано"
                                    : p[k] || "не указано"}
                              </td>
                            ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="nextbox">
                  <b>Приоритет для изучения</b>
                  <p>
                    {
                      [...data]
                        .filter((p) => selected.includes(p.id))
                        .sort(
                          (a, b) =>
                            assess(b, prefs).score - assess(a, prefs).score,
                        )[0]?.title
                    }{" "}
                    — больше всего совпадений по заполненным данным. Сначала
                    проверь барьеры, оплату и доступность из своей страны.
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
              <h2>Твой профиль отбора</h2>
              <button aria-label="Закрыть" onClick={() => setProfile(false)}>
                <X />
              </button>
            </div>
            <p>Работа из своей страны</p>
            <div className="nextbox">
              <b>Предпочтения</b>
              <p>
                Полностью удалённая работа.{" "}
                {prefs.english
                  ? "Английский рабочий язык и созвоны на английском подходят."
                  : "Рабочий язык и созвоны — по условиям карточки."}
              </p>
              <label className="prefcheck">
                <input
                  type="checkbox"
                  checked={prefs.english}
                  onChange={(e) =>
                    setPrefs({ ...prefs, english: e.target.checked })
                  }
                />
                Владею разговорным английским: английский рабочий язык и созвоны
                на английском не считаются барьером
              </label>
            </div>
            <h3>Практический опыт</h3>
            <p>
              Python, FastAPI, RAG, Qdrant, LLM-пайплайны, n8n, оценка качества
              поиска, hit@1 / hit@5, регрессионные проверки, классификация и
              структурирование данных.
            </p>
            <h3>Целевые направления</h3>
            <p>
              Python Developer
            </p>
            <p className="hint">
              Неизвестные условия всегда требуют проверки. Ты можешь менять
              статус и вывод в каждой карточке.
            </p>
          </section>
        </div>
      )}
      {importPreview && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal">
            <div className="modalhead">
              <h2>Перенести карточки</h2>
              <button
                aria-label="Закрыть"
                disabled={busy}
                onClick={() => setImportPreview(null)}
              >
                <X />
              </button>
            </div>
            <p>
              В файле {importPreview.length} карточек. Записи с существующим ID
              будут пропущены. Текущие данные сохранятся.
            </p>
            <p className="hint">
              Подходит экспорт JSON из сайта и резервная копия настольного
              приложения.
            </p>
            <div className="actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setImportPreview(null)}
              >
                Отмена
              </button>
              <button className="primary" disabled={busy} onClick={importData}>
                {busy ? "Переносим…" : "Добавить карточки"}
              </button>
            </div>
          </section>
        </div>
      )}
      {deleteId && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="modal">
            <h2>Удалить карточку?</h2>
            <p>Удаление можно восстановить из ранее сохранённой JSON-копии.</p>
            <div className="actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setDeleteId(null)}
              >
                Отмена
              </button>
              <button className="danger" disabled={busy} onClick={remove}>
                Удалить
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
