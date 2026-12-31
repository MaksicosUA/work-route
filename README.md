# Work Route

A desktop app for a job and freelance project search in any profession. Tauri 2 + React + SQLite (rusqlite). Dark interface in Ukrainian or English, local data, no accounts or subscriptions. The internet is only needed to open a source link in your regular browser.

The app does not search the web itself. It is the interface and the card database. New job postings are added to the database by a search agent from a companion project, see [Works together with](#works-together-with).

## Features

- Card fields: source link, company, role, publication date, type, work format, country, working language, spoken English, requirements, salary or budget, status, next step and its date, risks, notes and a manual verdict override.
- Eleven status views, search, and a job/project filter.
- Sort a card out with one click: **Not for me** (a real job that does not suit) or **Junk** (not a job: a résumé, a list, an advert). It leaves “All positions” but stays in its own list, so a search does not add it again.
- Move a card to another status by dragging it to the list on the left, or with the status menu on the card. The message after a move has an **Undo** button.
- Rule-based assessment with an explanation: skills, barriers, unknown conditions, questions for the employer and the next step.
- **Is the posting still open?** The **Check** button asks the companion runner to open the page of a card. The card gets a label: page is open, closed, doubts, could not check. The open card shows the reasons with quotes from the page. Cards before an application are also checked once a day.
- **Is the employer real?** The **Check the company** button in an open card. The answer comes with proofs: the company's site, the same or a similar job on it, quoted complaints. It is evidence for you, not a verdict on the company.
- **Archive** for closed postings: they leave the lists by themselves, nothing is deleted, and a card can be returned.
- Comparison of selected cards and a priority based on the filled data.
- A draft first message with copy to clipboard. Nothing is ever sent to employers.
- A separate sample mode. A sample becomes a real record only after “Edit and save as mine”.
- JSON import and a JSON backup to the Downloads folder.
- Interface language: Ukrainian or English, switched with **UA | EN** at the bottom of the sidebar. The first start follows the system language.
- Interface zoom from 90 to 200 %: the “Zoom − 100% +” control at the bottom of the sidebar, or Ctrl + / Ctrl − / Ctrl 0.
- **My profile**: the profession, target roles, skills with other spellings, languages with levels, country, work formats, position levels and minimum pay. Nothing about the user is in the code: without a profile the app assumes nothing and offers to fill it in.
- The card list refreshes by itself: at start, after an import, every minute and when the window gets focus again. The **Refresh** button in the header re-reads the database at once.

Interface language, zoom and the language level that is enough for work are kept between launches.

### How the profile is used

| Profile part | Effect on the assessment |
|---|---|
| Skills and their other spellings | Looked for in the posting text as whole words. Matches give up to 70 points: all of them, or seven if the profile has more |
| Work formats | An accepted format gives 15 points, any other one is a barrier |
| Languages | A working language you know well enough gives 15 points, any other one is a barrier. “Well enough” is a setting on the same screen, B2 by default. Names are recognised in Ukrainian, Russian and English. The spoken English field of a card is checked against your English level |
| Country | A hiring region without your country is a barrier. “Worldwide” always fits, “EU” fits the member states |
| Roles, experience, position levels, minimum pay | Kept in the profile, not part of the percentage |

The search agent reads the same profile: roles, levels, languages, formats and pay of a search come from it.

The assessment is based on keywords, not on an LLM. It does not confirm qualifications or that a posting is genuine; whether the page is still open is a separate [posting check](docs/vacancy-check/README.md), done by rules as well. The app does not download linked pages: paste the description into the card and fill in the conditions yourself. Unknown fields are shown as “not specified”. The app uses no paid AI APIs.

## Works together with

Work Route is one part of a personal job search system. Each part lives in its own repository:

| Part | Repository | Role |
|---|---|---|
| Work Route | this one | Interface and database of job and project cards. Statuses, assessment and applications are managed here. |
| Agent Feeds | [`agent-runner`](https://github.com/MaksicosUA/agent-runner) | Engine for scheduled agent tasks. Searches the web through SeekRelay with a local language model, selects and formats the results. |
| Knowledge Vault + `knowledge-service` | `PK-AMS` | Markdown notes. The agent writes the technology radar and dictated ideas into it. |
| Scheduler (n8n) | separate server | Sends the runner a tick every 15 minutes. The runner decides which task is due and starts it. |

Both Work Route and the runner use one user profile file, `profile.json` (role, skills, languages, location, formats). Its contract is in [docs/profile/README.md](docs/profile/README.md).

### How cards get into the app

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/system-dark.svg">
  <img alt="Flow of one search run: n8n ticks the runner every 15 minutes, due tasks wait for the search service and the model and run one at a time, context comes from the user profile and the Vault, the local model calls web search in a loop within a budget, the answer is checked, new cards are deduplicated and inserted into the Work Route database, the page of each card is checked by rules, closed jobs go to the archive and you decide about the rest; contacts in the profile or an answer broken twice stop the run; tech-radar writes Vault notes instead." src="docs/assets/system-light.svg">
</picture>

The runner works on one task at a time, so the single local model is never shared. Inside a run the model and the search tools take turns until the model answers or the budget runs out; only checked, new cards reach the database, and the app picks them up within a minute.

### Is this job real?

Different questions with different answers:

| Question | Answered today? | How |
|---|---|---|
| Is the posting still open? | **Yes**, since 1.7.0 | Rules read the page: it is gone, its date has passed, or it says the job is closed. Closed jobs go to the archive |
| Does the text ask for a fee, forwarding money or reshipping parcels? | **Yes**, since 1.7.0 | The sentence is quoted and the card gets the label “Doubts” |
| Does the employer exist, and is the job on its own site? | **On request**, since 1.8.0 | The local model picks the site from search results; code opens it, compares the text of the job and keeps only what is really there |
| Does a real employer intend to hire now? | **No check can prove this** | Signs such as age and repeats are shown as facts |

“Page is open” therefore does not mean that the job is real. The rules, their sources and the data that is kept are described in [docs/vacancy-check](docs/vacancy-check/README.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/posting-check-dark.svg">
  <img alt="How a saved job posting is checked. Today, by rules: the page of a saved card is opened, it must be the right page, then it is tested for being closed and for warning signs; a refusing site or another page means could not check, a closed job goes to the archive, warning signs give doubts with a quote; the result is kept and shown, and you decide. On request: the local model picks the employer's own site from search results, code checks the name, compares the text of the job, keeps only quoted complaints and decides." src="docs/assets/posting-check-light.svg">
</picture>

1. The n8n server sends the runner a tick. The runner checks the task schedule; the `jobs` task runs on weekdays. If the computer was off at the scheduled time, the runner catches up on the first tick after it is back on.
2. The `jobs` task reads the user profile of the app and builds new search queries from it on every run. When the profile changes, the search changes too. Personal data never goes into search queries.
3. The agent searches job markets in priority order, opens some of the job pages within its budget and keeps the suitable ones (level, work format, pay, language).
4. The runner checks every card against this app's rules, with the same limits as `validate` in `src-tauri/src/db.rs`, and writes it straight into the app database:
   - `id` = `af-` + the first 32 hex digits of the SHA-256 of the job link, so the same job is never added twice;
   - rows are added with `INSERT OR IGNORE`, so cards you have already edited are never overwritten;
   - a new card gets the status “New”; the runner leaves “Next step”, “Next step date” and “Manual verdict override” empty, they are yours;
   - unknown conditions are stored as “not specified”, risks (for example a missing salary) go to “Risks”;
   - “Notes” hold why the job fits, matching and missing skills, the sources and a last line `Agent Feeds · date · run id`.
5. Within ten minutes the runner opens the page of every new card and marks it by rules (see [Is this job real?](#is-this-job-real)).
6. The open app picks up new cards and marks within a minute, or at once with **Refresh**.

The runner never changes the database schema and never updates or deletes cards. With `workroute.check_postings: true` in its `runner.yaml` it also answers the posting checks, and with `workroute.employer_model` the employer checks: it writes the tables `checks`, `posting_texts` and `employer_checks` and removes answered requests. The schema and all edits belong to the app. The runner takes the database path from its `runner.yaml` (key `workroute.db`).

#### Stored values are shared keys

Some card values are stored in their original Russian form: statuses (`Новые`, `Подходит`, …), type (`Вакансия`, `Проект`), format (`Полностью remote`, `Гибрид`, `Офис`), spoken English (`Да`, `Нет`) and `не указано` for unknown values. The app and the runner both use them as keys, and older cards already hold them. The interface shows them translated (see `src/i18n.ts`), but do not change the stored values: existing cards and runner cards would stop matching the statuses and filters.

### Other searches

- The **technology radar** (`tech-radar`) runs daily on the same runner but writes notes to the Vault (`04_research/agent-feeds/tech-radar/`), not to this app.
- New kinds of search are added as runner tasks. If the result is job or project cards, the task writes here the same way (`output.sink: workroute`). Other results go to the Vault.
- The runner runs one task at a time: there is a single model, so two tasks never run at once. Tasks due on the same tick wait in a queue.

## Installation

The package is built for Ubuntu 24.04 LTS, x86_64 / amd64. After a build (see [Building from source](#building-from-source)) it is in `src-tauri/target/release/bundle/deb/`. From the repository root run:

```bash
sudo apt install "./src-tauri/target/release/bundle/deb/Work Route_1.9.0_amd64.deb"
```

A new version installs over the old one; the database and settings are kept. Then find “Work Route” (“Робочий маршрут” in a Ukrainian desktop) in the application menu or run `work-route` in a terminal. Apt may download WebKitGTK system libraries. After installation the app works with cards offline.

## Where the data is

Database: `~/.local/share/com.max.workroute/work-route.sqlite3` (or `$XDG_DATA_HOME/com.max.workroute/` when that variable is set). The identifier `com.max.workroute` in `src-tauri/tauri.conf.json` defines this folder. Do not change it: the app would stop seeing the existing database while the runner kept writing to the old one.

The profile is `profile.json` in the same folder. The app writes it as a whole and keeps the previous version as `profile.json.bak`. Contacts are refused: no e-mail, phone or links.

SQLite runs in WAL mode, so do not copy only the main database file while the app is running. Use the **Backup** button, which saves a consistent JSON file to the Downloads folder, or copy the database with the SQLite backup API.

The same database keeps the results of posting and employer checks, the text of checked postings and a log of status changes. They stay on this computer and are not part of the JSON backup; deleting a card deletes them too.

A deleted card cannot be restored without a backup. `sudo apt remove work-route` does not remove the user database. Make backups regularly.

## Importing cards

1. Click **Import JSON** and choose a file: an export from the earlier Work Route website, an app backup, or cards in the runner format.
2. Confirm. Cards with an existing ID are skipped; current records are never overwritten.

The format is a JSON array of objects where every value is a string; `id` and `title` are required. The website and the app have separate databases and do not sync.

## Building from source

You need Node.js 22+, a current stable Rust (1.88 or newer) and the Ubuntu 24.04 development packages:

```bash
sudo apt install build-essential curl pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf file
./scripts/build-ubuntu.sh
```

Install Rust with the official instructions at https://rustup.rs/. The build script does not install system packages.

The steps one by one:

```bash
npm ci
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm run desktop:build
```

For development use `npm run tauri dev`. Plain `npm run dev` opens only the interface in a browser; the SQLite commands and zoom work only inside Tauri. Building the package needs the internet for dependencies; running the installed app does not.

Interface texts are in `src/i18n.ts`: one dictionary per language with the same keys, so a missing translation fails the TypeScript check.

The package is not signed with a repository key; it is a local install file. The checks of version 1.0.0 are described in [VERIFICATION.md](VERIFICATION.md).

## License

[MIT](LICENSE)
