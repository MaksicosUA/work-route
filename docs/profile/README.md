# User profile (`profile.json`)

One file describes the user for both Work Route and the agent runner (`agent-runner`): the role, target roles, skills with levels, languages, where the user works from, accepted work formats, levels and the salary floor. Nothing about the user is meant to be hardcoded in either program; this file is the single source.

- Contract: [profile.schema.json](profile.schema.json) (JSON Schema draft 2020-12, `urn:work-route:profile:1`)
- Example with made-up data: [profile.example.json](profile.example.json)

## Where it lives and who writes it

`~/.local/share/com.max.workroute/profile.json`, next to the Work Route database.

- **Work Route owns the file.** It creates it (from a CV or by hand), edits it and writes it as a whole: a temporary file in the same folder, then a rename, so a reader never sees half a file. The previous version stays as `profile.json.bak`. UTF-8, 2-space indent, final newline, at most 64 KiB.
- **The agent runner only reads it.** It takes the path from its `runner.yaml` (key `workroute.profile`) and never writes the file. When it parses a CV it returns a draft; the app shows the draft and saves it only after the user confirms.

## Version

`schema_version` is `1`. No unknown keys are allowed anywhere. A new field means version 2, a new schema and an update of both programs.

## Fields

| Key | Required | Meaning |
|---|---|---|
| `schema_version` | yes | `1` |
| `updated_at` | yes | RFC 3339 date-time with an offset, e.g. `2026-12-22T10:15:00+01:00` |
| `source` | no | Where the profile came from: `kind` (`cv_pdf`, `manual`, `vault_seed`), `file_name` (a bare file name), `parsed_at`, `model` |
| `headline` | yes | The role as the user presents it, 1–120 chars |
| `target_roles` | yes | 1–8 unique roles to search for |
| `summary` | yes | Short plain-text summary of experience, up to 1500 chars (may be empty) |
| `experience_years` | no | 0–60 in steps of 0.5, or null |
| `skills` | yes | Up to 100 items: `name`, `level`, optional `aliases` (up to 8 other spellings that the app looks for in posting text) |
| `languages` | yes | Up to 10 items: `name` and `level` (`native`, `C2` … `A1`) |
| `location` | yes | `country` (required), optional `country_code` (ISO 3166-1 alpha-2) and `city`: where the user works from |
| `formats` | yes | 1–3 of `remote`, `hybrid`, `office` |
| `levels` | yes | 1–5 of `intern`, `junior`, `middle`, `senior`, `lead` |
| `salary_floor` | no | `amount`, `currency` (ISO 4217, e.g. `USD`), `period` (`hour`, `month`, `year`), or null |

Skill names use the same characters as the skills table of the Vault profile note: no `[ ] { } < > | # \` or backticks, not only spaces. Duplicate skill names (case-insensitive) cannot be expressed in JSON Schema; both readers reject them. In Work Route the same checks are in `src-tauri/src/profile.rs`.

## Keys, not labels

Skill levels (`основний`, `робочий`, `базовий`), language levels, formats and levels are keys. The skill levels are the same words as in the Vault profile and in the runner, so existing data and checks keep working. The app shows translated labels (Ukrainian or English).

## No contacts

The file never holds a name, e-mail, phone, postal address, profile links or handles. JSON Schema cannot check that, so:

- the app refuses to save a profile with an e-mail address, a link or a phone number;
- the CV parser drops contacts before it returns a draft;
- the runner applies its personal-data check to every string when it reads the file and refuses a profile that contains contact data;
- the profile only goes to the local model as context, never into search queries.

## How it gets filled

Planned steps (see the agent runner's `docs/search-profiles-plan.md`, stage P):

1. **P2, done in 1.5.0.** The Work Route “My profile” screen shows and edits the file; the assessment takes skills, languages, country and formats from it. Without a file nothing about the user is assumed.
2. **P3, done in the runner (`5b70f3d`).** The `jobs` task can read the file: `context.profile_source: workroute` in the task, `workroute.profile` in `runner.yaml`.
3. **P4.** The runner parses a PDF CV with the local model in its single queue and returns a draft.
4. **P5.** “Upload CV (PDF)” in Work Route: draft, review screen with changed fields highlighted, save.

## Two copies

The schema and the example exist byte-identical in both repositories:

- `agent-runner`: `src/agent_runner/schemas/profile.schema.json` and `examples/profile.example.json`;
- `work-route`: `docs/profile/profile.schema.json` and `docs/profile/profile.example.json`.

The runner's test suite compares them when this repository sits next to it. Change both copies in the same step.
