---
name: job-search
description: Find, vet, rank and apply to jobs for the active person (tenant) using their requirements, ledger and resume; also ledger, board, dashboard and follow-up tasks. If no tenant exists, use the setup skill first.
---

# Job search procedure

Procedure only. Rules live elsewhere, one owner each. All file names below are inside the **active tenant folder** unless they start with `tools/`, `config/`, `docs/` or `.claude/` (engine).

## 0. Who is this for?
Every agent and subagent reads `docs/AGENT-BRIEF.md` first (look up, store, ask one question at a time).

Run `python3 tools/tenant.py show`. If it says there is no tenant, stop and use the `setup` skill. Say which person you are working for in your first message. Never carry facts, answers or ledger rows over from another tenant.

Read before working (tenant files):
- `REQUIREMENTS.md`: role, pay, location, office days, approval mode, the "Ask the human" table, the ambiguity rule.
- `candidate-profile.md`: truth rules and how experience is worded. Nothing else decides what may be claimed.
- `applicant-details.md`: personal data, standard answers, "Learned answers".
Engine docs: `docs/RESUME-GUIDE.md` (resumes), `.claude/skills/job-search/ats-playbook.md` plus the tenant's `ats-quirks.md` if present (form mechanics), `config/vocab.json` plus `data/vocab.overrides.json` (the only allowed statuses, reason codes, blockers and categories).

## 1. Session start
0. Browser first. Run `python3 tools/setup_machine.py --fix` (opens BrowserOS neo if closed and checks its MCP port).
   - If `mcp__browseros-neo__*` tools are not in this conversation, stop and follow Step 1, item 4 of the setup skill (new conversation) before searching or applying.
   - Fallbacks without it that need no sign-in: Firecrawl (postings, pay research) and the Playwright plugin for company career pages and ATS forms. Never use them for LinkedIn or anything behind a login.
1. `python3 tools/sync.py --pull` (updates the engine and the tenant repo; harmless if offline).
2. `python3 tools/check_consistency.py`. Fix every error before doing anything else.
3. Read `data/search-queue.json` and resume at the first entry that is not done.
4. Blockers: list ledger rows with a `blocker` set and applications waiting on the human. Ask for those first (section 5), then continue with other work.
5. Open the live dashboard for the person (section 10) unless it is already open, so they can watch the work.

## 2. Search
- Sources (use all the tenant has): LinkedIn Jobs and company career pages and boards (Greenhouse, Ashby, Lever), all in BrowserOS neo the way a person searches (filters, scrolling, paging).
- Firecrawl does not index LinkedIn; use it for career pages and pay research. `tools/search_boards.py` (`data/boards.json`) and career-ops portal scanning are optional cross-checks.
- Categories are the ones in the vocabulary (`python3 -c "import sys;sys.path.insert(0,'tools');import tenant;print(tenant.load_vocab()['categories'])"`). Every row gets exactly one. A search is not done until every category has been run; report empty ones with what you ran.
- Work through `data/search-queue.json`: each entry is one query x one page with a status (`pending`, `done`, `rate-limited`). Set it to in-progress when you start and done when its cards are all decided. Any agent can resume from it.
- Email is a source, not an afterthought. Every session reads the job-alert emails of the last 14 days (LinkedIn alerts, saved-search digests, Glassdoor digests, company career-site notices).
- Email bodies are 80 to 120 KB each, so delegate it to one subagent that reads Gmail (`get_thread` with `PLAIN_TEXT`).
- The subagent extracts `{source, email_date, linkedin_job_id, company, title, location}` per card from the `linkedin.com/comm/jobs/view/<id>/` links and writes a JSON file in the scratchpad.
- Then run `python3 tools/coverage.py <file>.json --add --category <cat>`; every missing item becomes a `New` ledger row and is reviewed like any other card.
- LinkedIn is searched card by card, not from memory. Per queue entry:
  1. Open the results URL in a new tab.
  2. Run `tools/linkedin_guest.js` as one `run` call (guest search endpoint, 10 cards per page, tested 2026-12-12, works on the new layout and gives ids). `tools/linkedin_harvest.js` (scrolls the page) returns nothing on the new layout; use it only as a fallback.
  3. Pipe the TSV into `python3 tools/coverage.py - --add --category <cat>`.
  4. Review the `New` rows.
  5. Mark the queue entry done.
- The "Apply on company website" link carries the real ATS URL (see the playbook).
- Queries cover every role family in `REQUIREMENTS.md`. The saved LinkedIn alerts are queries too; add them to the queue.
- Coverage is the score. After any harvest, `python3 tools/coverage.py --queue --report` shows how much of the queue ran and what the ledger holds. A job that appeared in an email or on a results page and is not in the ledger is a miss; the ledger also holds company-site ids (for example `tv4-8259879`), so the tool matches on company and title as well as id. Report the miss count per source at session end.
- Pace requests 2 to 3 seconds apart. At the first HTTP 429, stop, mark that queue entry `rate-limited`, and move to other work.
- Add new queries (keyword variants, company names with a location filter) to the queue instead of running them from memory.

## 3. Review loop (one job at a time)
1. Load the results page once. Scroll the results container until every card renders.
2. Ledger every card first: `python3 tools/ledger_set.py` with status `New`. Ids already decided are not reviewed again.
3. For each card in order: click it, read the detail pane in one call, decide against `REQUIREMENTS.md`, record the status at once, then take the next card. Do not reload between cards.
4. Every `Not-relevant` row needs a reason code from the vocabulary and a short note. A row without a reason is unfinished.
5. A `Relevant` role is applied (section 4) before the next page is reviewed. If it is blocked, set the blocker and go on.
5a. Rules change. After any change to `REQUIREMENTS.md` (front end and full stack were added late), re-open earlier rejections the new rule now allows: list `Not-relevant` rows with reason `swe-secondary` or `not-ai`, set the fitting ones back to `New` with a note, and review them. A row closed under an old rule is not a decision under the new one.
5b. A person's explicit instruction beats a rule. When they say "apply there" to a role a rule closed (3 or 4 office days, not big tech, an earlier drop), apply, reopen the app record, and write the override with its date in the company file and the ledger note. Do not re-argue it.
5c. A role fails on substance, not on the title. Read the posting before applying: an "AI Engineer" title can be a workshop role and a "Senior Software Engineer" title cluster operations. Say so and close it, unless the person asks to apply anyway.
6. A form that states the office days settles it (the application form is part of the posting). Read the form's screening questions before filling anything, and drop the role when they hit a stated hard fail. Missing facts: see Ambiguity in `REQUIREMENTS.md`.
7. Next page: step `start` by 25 until a page is short or repeats.

## 4. Apply
1. Apply on the company's own site, not LinkedIn Easy Apply, when both exist.
2. Read `.claude/skills/resume-writing/SKILL.md`, choose the resume per `docs/RESUME-GUIDE.md`; build it if that role type has none yet (`tools/make_resumes.py`).
3. Save the posting text as published BEFORE applying: `python3 tools/new_company_file.py APP-0NN posting.txt` (or `-` for stdin). Postings get taken down.
4. Fill the form using `ats-playbook.md` and `applicant-details.md`. For every question not plainly in the standard answers, run `python3 tools/find_answer.py <several wordings>` first (it searches profile, details, learned answers, requirements and every earlier application's submitted answers). Read every field back before submitting. Never leave a section blank without saying so in the report.
5. Submit only inside a batch the person approved (approval policy in `REQUIREMENTS.md`; plan-first steps in `docs/AGENT-BRIEF.md`).
6. `python3 tools/record_application.py APP-0NN answers.json` (fills the company file, data, board, commit).
7. `python3 tools/ledger_set.py` to set the ledger row `Applied` with its `app_id`.

## 4a. Finding a posting and getting past forms
- LinkedIn gives no description and sometimes no apply link. Firecrawl search (`firecrawl_search` with the company and title) finds the company's own career page; for Google use `google.com/about/careers/applications/jobs/results/<id>`; a page that says "Job not found" is closed (ledger `Closed`).
- Open-ended essay questions (Teamtailor "how has AI changed how you work"): draft them from `candidate-profile.md` and the resume only, mark every gap [CHECK], show the draft to the person, then submit their corrected version. Professional experience only, no hobby projects, unless they say otherwise. Save each approved answer with `tools/learn_answer.py`.
- Verification: codes and verify links an employer's form sends are the person's step (`CLAUDE.md` rule 2): stop at that field and ask for that step only. Gmail is read for replies, never to fetch codes.
- Dropdowns that pick the wrong entry: Oracle Degree and Country comboboxes match the first hit ("India" gave British Indian Ocean Territory). Type, look at the options, click the exact one, read the value back. Never accept a wrong degree to get past a form: ask.

## 5. Human in the loop
- The cases and what to do are the "Ask the human" table in `REQUIREMENTS.md`.
- Before any `fact` or `other` stop:
  1. Run `tools/find_answer.py` with at least three wordings, and search the web for market facts.
  2. Answer from stored facts when they settle the question, even if the form words it differently ("permanent right to work" is settled by "Permanent resident of Sweden"). An earlier application that answered the same question counts.
  3. Ask only when the stored facts conflict or say nothing. Ask one question, with what you searched and its options (`docs/AGENT-BRIEF.md`).
- On a stop: set the ledger `blocker` (captcha, account, upload, fact, other), put the exact question or step in the company file under Open questions, tell the person once, and continue other work.
- On their reply: resume that one application. Save any new fact with `python3 tools/learn_answer.py` so they are never asked twice. Clear the blocker.

## 6. Self-improvement
See "Saving what you learn" in `CLAUDE.md`. Edit existing text; never add a changelog.

## 7. Follow-up
Inbox and message routine is `follow-up.md` in this folder. Record rejections, interviews and offers with `python3 tools/log_outcome.py`; it updates the app status and the company file. Ledger status stays `Applied`.

## 7a. Platform accounts register (single owner)
- Every account, profile or application on a platform (Upwork, Contra, Lemon.io, Turing, Himalayas, LinkedIn, any job board) goes in the tenant's `data/platform-accounts.md` the same turn.
- Columns: platform, status, URL, cost to join, cost to apply, what was done, next follow-up. No passwords or codes.
- Before building any profile, check cost to join and cost to apply and list them (`ats-playbook.md` "Platform costs").
- Follow-up (section 7) walks this register as well as `applications.json`.

## 8. Completion checklist
- [ ] Every card seen has a ledger row; no `New` rows left from this session. Email alerts of the last 14 days and every queue page run this session went through `tools/coverage.py` (misses added and reviewed); the queue shows what remains.
- [ ] Every `Not-relevant` row has a reason code.
- [ ] Every applied role has a company file, a saved posting, the resume path, and ledger `Applied` with `app_id`.
- [ ] Every blocker has a question recorded and has been reported.
- [ ] Search queue entries reflect what was run.
- [ ] New answers, quirks and rules went into their owner docs.
- [ ] Report in bullets of at most 10 words, one bullet per category (found, reviewed, relevant, applied, blocked); empty categories explained in the same bullet.

## 9. Session end
1. `python3 tools/check_consistency.py` (must pass).
2. `python3 tools/build_board.py`.
3. `python3 tools/sync.py` (commits and pushes the engine on the maintainer's machine and the tenant repo wherever it has one). Fix any failure yourself and report in two or three bullets of at most 10 words.

## 10. The live dashboard
The person watches and browses their search in a read-only page that follows the files while you work.
- Start it with `python3 tools/dashboard.py` using `run_in_background` (`JOBS_TENANT=<id>` in front when more than one person uses the checkout).
- It opens in their default browser, reuses a copy that is already running, and stops about half a minute after the tab is closed.
- Say "I opened your dashboard" in one sentence; never explain the mechanics.
- Use it when they say "show the board", "dashboard", "what is happening", or at session start.
- It shows: overview and follow-ups, applications (board and list, each with its progress, requirement checks, company file, saved posting and the resume used), every job seen with the reason it was skipped, requirements, resumes and the profile. It reads `data/`, `applications/`, `REQUIREMENTS.md`, `candidate-profile.md`, `resume*` and `tenant.json`, so keep those files current (record applications and outcomes with the tools) and the page stays right without any extra step.
- The "Ask Claude" button just brings the Claude app forward; a few buttons (apply, change a requirement) also copy a request the person pastes.
- Such a message starts with `[From the job dashboard, <tenant id>; about APP-0NN ...]`. Treat it as a normal request from the person for that tenant (`tools/tenant.py use <id>` or `JOBS_TENANT`) and apply the usual rules; the "Ask Claude to apply" button changes nothing about approval and the requirements check.
- The page is served only on `127.0.0.1`, serves only files inside the tenant folder, and never writes.
- If it fails to start, fix it yourself (`python3 tools/dashboard.py --no-open` prints the error) and report in one bullet.
- `python3 tools/build_board.py` still builds the static `board/index.html` and the ledger markdown for sharing.

## 11. LinkedIn profile upkeep (only on the person's request, approval before every edit)
- Show the proposed headline, About and role text first; apply only after they approve.
- In BrowserOS neo the edit forms open at `/in/<id>/edit/intro/`, `/edit/forms/summary/new/`, `/details/experience/edit/forms/<id>/` (ids from the experience page links) and `/details/skills/edit/forms/new/`.
- The About and role description boxes are contenteditable or restrict `fill`: focus, select all, delete, then `insertText` line by line with Enter between lines, and read the text back.
- Open to Work titles are one free-text field in the "Edit Open to Work preferences" dialog. Skills can be added but pinning needs dragging; leave that to the person.
- Keep claims to `candidate-profile.md`; remove numbers the profile cannot back. After approval, update the profile file in the same turn.
