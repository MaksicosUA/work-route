# Posting check: is this job still real?

**Status: stage 1 is specified and agreed on 29 December 2026. It is built in Work Route 1.7.0 and in agent-runner (`workroute.check_postings: true`). Stage 2, the employer check, is built in Work Route 1.8.0 and in agent-runner (`workroute.employer_model`: a profile of models.yaml).**

Saved postings go stale and some were never real. This check puts a label with reasons on a card and moves closed ones to an archive. It never deletes a card, never changes its status and never contacts an employer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/posting-check-dark.svg">
  <img alt="Stage 1, built: open the page of a saved card, make sure it is the right page, test it for being closed and for warning signs, keep and show the result. Stage 2, on request: the model picks the employer's own site, code compares the text of the job there, keeps only quoted complaints and decides." src="../assets/posting-check-light.svg">
</picture>

**What each stage says.** Stage 1 answers whether the posting is still open: a made-up job with a working page gets “Page is open”. Stage 2 looks for evidence that the employer and the job exist.

## What can be known, and what cannot

| Case | Can it be shown from public pages? | Stage |
|---|---|---|
| The posting is closed or expired | Yes: the page says so, or is gone | 1 |
| The text asks for things honest employers do not ask for (a fee, forwarding money or parcels) | The text can be quoted | 1 |
| The employer exists and lists this job on its own site | Often | 2 |
| A “ghost job”: a real employer with no intention to hire now | **No.** Only the employer knows. Signs can be listed, a verdict cannot be proven | 2, as signs only |

A trial on 39 saved postings showed why stage 1 comes first: 6 were already closed, 18 were open, 15 could not be checked (9 refusals, 2 forbidden by `robots.txt`, 3 links to a list of jobs instead of a job, 1 without a link). Every `closed` was confirmed by reading the page.

## What the rules rest on

| Source | What it says | How it is used here |
|---|---|---|
| Google Search Central, *Job posting structured data* [1] | A job that is no longer open must have `validThrough` in the past, or its page must answer 404 or 410, or its `JobPosting` data must be removed. Fake or non-existent jobs, postings that only collect applicant data and postings that ask applicants to pay are not allowed | The rules for `closed`; support for the fee rule |
| US Federal Trade Commission, *Job Scams* [2] | Honest employers never ask you to pay to get a job. A cheque with a request to send part of the money on is a scam. Reshipping goods is never a real job. Search for the company name with “scam”, “review” or “complaint”; no complaints is not proof of honesty | The rules for `doubtful`; the company search of stage 2 |
| H. Ng, *Why is it so hard to find a job now? Enter Ghost Jobs*, 2024 [3] | Defines a ghost job as an opening without an immediate or reasonably foreseeable vacancy. Up to 21 % of **interview reviews** on Glassdoor point to one, more often in larger firms and in skilled work such as software | Why the problem is worth checking; the definition |
| The same study, on listing age | A posting that stays up for more than 30 days or is posted all year round **cannot robustly be called a ghost job**: the firm may simply not find a good candidate | Age and reposting are shown as facts and never decide the verdict |
| C. Mathison, *Classification of ghost job listings*, honors thesis [4] | Scores 849 postings on signs such as listing duration and vague wording, then uses a language model on the text | Candidate signs for stage 2; read as an abstract only |

Limits of these sources. The 21 % is a share of interview reviews, not of postings; the reviews were labelled by a language model, without confirmed cases, and the author names biases in both directions. The FTC page describes fraud in the United States. Some of its signs do not carry over: contact through a messenger is normal in some countries, so it is not a sign here.

## Stage 1: the page check

No language model takes part. The same page always gives the same answer.

### Verdicts

| Verdict | Shown as | Meaning |
|---|---|---|
| `open` | Page is open | The page answered and nothing says it is closed. It does **not** mean the job is genuine |
| `closed` | Closed | At least one rule C1–C3 |
| `doubtful` | Doubts | The page is open and at least one rule D1–D3 |
| `unknown` | Could not check | No link, the site refused, a timeout, a login page, an unreadable page, or a page about something else, such as a list of jobs |

“Confirmed” is deliberately missing: one page cannot confirm an employer. That is stage 2. A site that refuses automatic requests gives `unknown`, never a doubt.

### Rules

| Code | Rule | Source |
|---|---|---|
| C1 | The posting page answers 404 or 410 | [1] |
| C2 | `validThrough` of the matching `JobPosting` is in the past | [1] |
| C3 | The visible text says the job is closed (a phrase list per language; scripts and hidden data do not count) | trial |
| D1 | The candidate must pay: a fee, training, equipment, a deposit | [1], [2] |
| D2 | The candidate forwards money, cheques or gift cards | [2] |
| D3 | The work is receiving and reshipping parcels | [2] |

C3 does not apply when the page carries `JobPosting` data with a `validThrough` in the future: the words may belong to another job on the page. A page without such data must name the job in its title or main heading, otherwise the verdict is `unknown`.

A phrase rule stores the sentence it matched, so the user can judge it. Negations (“no fee”, “we never ask for payment”) are part of the tests.

### Facts, shown without a verdict

- date of publication, its age in days (counted by the app) and `validThrough`;
- the date moved forward since the last check: the posting was renewed;
- the same company and title on another card: a possible repeat;
- the employer on the page differs from the card, or is hidden;
- no salary on the page. Most postings have none, so it says nothing about honesty.

### When it runs

1. **New cards:** within ten minutes after the search run that found them.
2. **Open cards:** once a day for the statuses before an application (`Новые`, `Подходит`, `Нужно проверить`, `Нужно подать заявку`), at most 40 cards at a time, the longest unchecked first. A page that refused or is about something else is asked again after a week, an archived card only on request.
3. **On request:** the **Check** button for one card or for the selected ones. The answer appears within seconds while the runner is on, because the model and its queue are not involved.

### Who does what

```
Work Route                         agent-runner
  Check button ──► check_requests ──► reads requests every few seconds
                                      opens the page, applies the rules
  label, reasons ◄──── checks ◄────── writes the result
```

- **Work Route** creates the tables and shows results. It still makes no network requests.
- **agent-runner** opens pages and writes results. It never touches the `positions` table for a check.
- Without the runner the app works as before; a request simply waits.

### Data

New tables, created by the app. The runner refuses to check if they are missing.

| Table | Columns | Written by |
|---|---|---|
| `check_requests` | `position_id` (key), `requested_at` | the app adds, the runner removes |
| `checks` | `id`, `position_id`, `first_at`, `checked_at`, `data` | the runner. The same result again only moves `checked_at`, so the rows are the history of changes |
| `posting_texts` | `position_id` + `url` (key), `saved_at`, `text` | the runner, once per link |
| `employer_requests` | `position_id` (key), `requested_at` | the app adds, the runner removes |
| `employer_checks` | `id`, `position_id`, `checked_at`, `data` | the runner; `data` names the company and the link that were checked, a result for others is not shown |
| `kept` | `position_id` (key) | the app, when the user returns a card from the archive |
| `status_log` | `id`, `position_id`, `previous`, `status`, `changed_at` | the app, on every status change |

Deleting a card in the app deletes its rows in all of them.

`data` of a check:

```json
{
  "rules": 1,
  "url": "https://jobs.example.org/42",
  "verdict": "closed",
  "http": 200,
  "reasons": [{"code": "C3", "quote": "This job is no longer active", "url": "https://jobs.example.org/42"}],
  "facts": {"posted": "2026-12-15", "valid_through": null, "employer": "Example Ltd"}
}
```

- A check belongs to a link: after the user changes the link, the old result is shown as outdated.
- The text of the posting (up to 20 KB, no markup) is stored once per link, from the first check that found the page open. Quotes have up to 200 characters.
- Page text is untrusted: it is shown as plain text and never as HTML.
- All of these tables stay in the local database. Nothing of them is sent anywhere.

### Opening pages safely and politely

- `http` and `https` only, public addresses only, checked again after every redirect (at most 3).
- 15 seconds and 3 MB per page; no cookies, no login, no scripts are run.
- An honest `User-Agent`; `robots.txt` is respected; a refusal (401, 403, 429) is accepted and not worked around.
- One request at a time per site with a pause of at least 2 seconds.
- Nothing about the user is sent.

### In the interface

- A small label on the card.
- **Archive:** a closed card leaves the lists of the statuses before an application and is shown in a list of its own. Its status, notes and checks stay as they were. **Return** brings it back and keeps it there. Cards after an application are never archived.
- In the open card: the verdict, the reasons with quotes and links, the facts, the time of the check.
- All texts in both interface languages. The words are neutral: “the page says the job is closed”, never “the company lies”.

### Accepted when

- every rule has tests on made-up pages, with a near miss for each (closed in a script only, `validThrough` of another job on the page, “no fee”);
- the closed postings of the trial are found again and no open one is called closed: every `closed` is checked by hand;
- a refused site gives `unknown`;
- private addresses are not opened, including through a redirect;
- cards and statuses are byte for byte the same before and after a check, also for archived cards;
- the app opens an older database and keeps every card.

## Stage 2: the employer check

Does the employer exist, and is this job on its own site? It runs only on request, for one card, because it uses the local model for about a minute. Requests wait in the database: for the search and the model to answer, and for a running task to finish.

| Step | Who | What |
|---|---|---|
| E1 | code | Three searches through SeekRelay from the company name and the job title. Nothing about the user goes into them |
| E2 | local model | Picks the employer's own site and pages with complaints from the numbered results, or nothing. It cannot add an address |
| E3 | code | Opens the site. Without the company's name in its address or titles it is dropped |
| E4 | code | Follows the career links of that site, also to a hiring system it links to, and compares the text of the job with the saved posting |
| E5 | local model, then code | Sentences about fraud, unpaid work or a fee are copied from pages that were opened. Code drops a quote that is not on the page or does not name the company nearby |

| Result | Meaning |
|---|---|
| `confirmed` | The same text (a quarter of its runs of four words or more) is on the employer's own site |
| `similar_job` | The employer looks for somebody with the same title, but the text differs |
| `not_listed` | The site has a list of jobs, this one is not in it |
| `list_unread` | The site is there, but its list of jobs is missing or needs scripts |
| `not_found` | No site of this employer was found. **Not an accusation:** small companies may have none |
| `complaints` | Quoted complaints were found |
| `unavailable` | The search did not work |

What it does not show: a site and a job on it can be made up as well, and an agency posts jobs of others under its own name. The result is evidence for the user, not a verdict about a company.

## Decisions

29 December 2026:

1. Checks run for new cards, once a day for cards before an application, and on request.
2. A closed card is archived automatically and never deleted.
3. Status changes are recorded from stage 1 on, in the local database only.
4. The text of a posting is kept from its first successful check, in the local database only: a closed page often no longer has it.

## Sources

1. Google Search Central, [Job posting structured data](https://developers.google.com/search/docs/appearance/structured-data/job-posting), read 29 December 2026.
2. US Federal Trade Commission, [Job Scams](https://consumer.ftc.gov/articles/job-scams), March 2023.
3. Hunter Ng, [Why is it so hard to find a job now? Enter Ghost Jobs](https://arxiv.org/abs/2410.21771), arXiv 2410.21771, 29 October 2024.
4. Caleb Mathison, [Classification of ghost job listings: A two step BERT approach](https://commons.emich.edu/honors/881), Eastern Michigan University.
