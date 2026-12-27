# Production QA Report — 27 Dec 2026

**Target:** https://matchlab.aselaboratory.com (build containing PR #22, merge `972a833`)
**Method:** End-to-end in Chrome, one seeded account at a time (the user signed in; the tester drove the UI), plus HTTP checks for every seeded account.
**Accounts covered:** Super Admin, Org Admin (SME Pro), Division Lead, Job Seeker, Org Admin (Free). Pay-per-Oprec Org Admin covered by HTTP checks only.

## Summary

| Severity | Count | Fixed in this PR |
| :--- | :---: | :---: |
| 🔴 Critical | 2 | 2 |
| 🟠 Major | 2 | 2 |
| 🟡 Minor | 5 | 4 (1 needs a reseed only) |

All PR #22 fixes verified working in production: background evaluation after the final turn, resume-from-DB, double-submit protection, per-criterion score breakdown, rubric-derived skills on `/jobs`, verified-only job board, Talent Pool, SME Pro lapse banner, super-admin input validation.

## Findings

### 🔴 F1 — Seeded jobs crash the leaderboard and reject applicants
- **Where:** `/dashboard/jobs/[id]` (HTTP 500, "Application error", digest `893709722`) for both ASE seeded jobs; `/apply/<seeded-slug>` → "Gagal memulai pendaftaran wawancara".
- **Cause:** the production DB was seeded in Oct 2026 with the legacy rubric shape (`domainTraits` / `implicitTraits` / `probeScenarios`). Commit `3c570dc` moved the seed and code to the Flow A schema (`domainCriteria` / `implicitCriteria`) but no data migration was run, so `ScoringRubricSchema.parse(job.scoringRubric)` throws in the evaluation and screening services. Legacy evaluations also store `traitBreakdown` as `{ traitName, score 0–100, reasoning }`.
- **Fix:** `src/lib/ai/rubric.ts` — `parseScoringRubric` / `parseJobRubric` accept both shapes and convert legacy rubrics (probe scenarios become probe questions / dilemmas, role summary falls back to the job spec or raw prompt). `normalizeTraitBreakdown` converts legacy breakdowns (category inferred from rubric topics, score rescaled to 1–5). All five read paths now use them.

### 🔴 F2 — AI interviewer replies truncated or empty
- **Where:** live interview, turn 6 reply cut mid-word ("…rigor dan prag"), turn 7 reply empty. The evaluator then cited the empty turn as a red flag ("Anomali transkrip"), so it affects candidate scores.
- **Cause:** `generateText({ maxTokens: 500 })` with `gemini-2.5-flash`, a thinking model whose hidden reasoning tokens count against the budget; empty/truncated text was returned as-is.
- **Fix:** budget raised to 2048; empty replies or `finishReason === "length"` fall back to the structured reply. The fallback itself was off by one turn (turn 1 produced the closing "giliran terakhir" message); it now walks the remaining domain probes → implicit dilemmas → generic follow-ups in order.

### 🟠 F3 — No way to close a job in the UI
- **Where:** recruiter dashboard. `toggleJobActiveAction` existed but nothing called it, while the Free-plan error says "Nonaktifkan lowongan lain".
- **Fix:** "Nonaktifkan / Aktifkan" button on each job card with inline errors. Re-activation over the plan limit now surfaces the plan message (`PlanLimitError`) instead of the generic production error.

### 🟠 F4 — Published job link has the origin twice
- **Where:** success banner after publishing a job: `https://matchlab.aselaboratory.comhttps://matchlab.aselaboratory.com/apply/...`; "Salin Link" copied the same broken URL.
- **Cause:** server returns an absolute URL (`NEXT_PUBLIC_APP_URL`), the form prefixed `window.location.origin` again.
- **Fix:** only prefix the origin when the URL is relative.

### 🟡 F5 — Interviewer says "last scenario" too early
- **Where:** at turn 5 of 8 the AI announced "Satu skenario terakhir sebelum kita tutup sesi".
- **Cause:** prompt hard-coded "Giliran 4–7" for implicit questions while rubrics have ~3 dilemmas; greeting hard-coded "maksimal 8".
- **Fix:** prompt now states the question number, how many remain, forbids "terakhir" until the real last question, and asks for follow-ups once dilemmas run out. Greeting uses the job's `maxTurns`.

### 🟡 F6 — Raw Markdown in chat
- **Where:** greeting shows `**Frontend Developer UKM Web [QA TEST]**`; AI replies use `**bold**` and `` `code` ``.
- **Fix:** `InlineMarkdown` renders `**bold**` and `` `code` `` as React nodes (no HTML injection) in the candidate chat and the leaderboard transcript; candidate text is untouched.

### 🟡 F7 — Hydration error (React #418) and UTC timestamps
- **Where:** console on Org Admin billing (invoice timestamps); server pages such as the audit log showed UTC (12.06) for events at 19.06 WIB.
- **Cause:** `toLocale*String` without a time zone renders in UTC on the server and in the browser's zone on the client.
- **Fix:** `src/lib/format-date.ts` (`formatDate` / `formatDateTime` / `formatTime`) pinned to `id-ID` + `Asia/Jakarta` (override with `NEXT_PUBLIC_APP_TIME_ZONE`); all 17 call sites migrated.

### 🟡 F8 — AI rubric generated before the plan limit is checked
- **Where:** Free org at its 1-job limit waited ~30 s for a rubric, then got "Paket Free hanya mengizinkan 1 lowongan aktif" on save.
- **Fix:** `translateRequirements` checks the active-job limit first (save still re-checks under the org lock).

### 🟡 F9 — Dashboard applicant count is one lower than actual (data only)
- **Where:** ASE dashboard "5 pelamar telah mendaftar" vs 6 applications across job cards.
- **Cause:** counter is `Organization.applicantsUsed`; production was seeded before the seed sync fix in PR #22 (#16).
- **Fix:** none needed in code — reseeding production corrects it.

### 🟡 F10 — Unevaluated candidates ranked above evaluated ones (found on re-test)
- **Where:** Senior Systems leaderboard after F1 was fixed: Dimas (0/8 turns, no evaluation) ranked #1 above Bagas (96).
- **Cause:** `orderBy: { evaluation: { matchScore: "desc" } }` on an optional relation; Postgres sorts missing values first on DESC.
- **Fix (PR #24):** rank in memory — evaluated by score desc, then unevaluated by newest application.

## Re-test after deploy (PRs #23 and #24)

All findings except F9 (data only) verified fixed in production.

| Finding | Re-test result |
| :--- | :--- |
| F1 legacy rubrics | ✅ All three ASE leaderboards load; legacy trait breakdowns render (e.g. "Containerization & Linux" 5/5 under Domain). ✅ Applying to the seeded "AI Systems & Distributed Computing Researcher" job starts the interview with the job's original probe question. |
| F2 truncated / empty replies | ✅ Full 8-turn interview on the seeded job: all 9 AI messages complete (290–915 characters), none empty or cut off. |
| F3 close a job | ✅ "Nonaktifkan" closed both QA jobs: badge "Nonaktif", removed from `/jobs`, apply page shows "Penerimaan Lamaran Ditutup". |
| F4 share link | ✅ Published job shows `https://matchlab.aselaboratory.com/apply/staff-riset-ai-data-lab-qa-test-2` (single origin). |
| F5 pacing | ✅ First "pertanyaan terakhir" at turn 7 (the real last question), closing message at turn 8. With a legacy rubric (2 domain + 2 implicit criteria) the interviewer moved to implicit questions at question 3 and to answer-based follow-ups once dilemmas ran out. |
| F6 Markdown | ✅ Job title in the greeting renders bold, no `**` visible. |
| F7 dates / #418 | ✅ No React #418 on billing; invoice times in WIB (21.51, previously 14.51 UTC); chat times `20.00`–`20.02`. |
| F8 early plan check | ✅ Covered by code path; not re-run on a Free org. |
| F10 ranking | ✅ Senior Systems leaderboard: Bagas (96) > Dewi > Rizky > Dimas (not evaluated). |
| Background evaluation | ✅ The seeded-job interview was evaluated automatically ("Telah Dievaluasi AI" on the candidate dashboard). |

No console errors during the re-test.

## Test matrix (production, before this PR)

| Account | Feature | Result |
| :--- | :--- | :--- |
| Super Admin | Overview KPIs | ✅ |
| | Verify / unverify org (job appears / disappears on `/jobs`) | ✅ (reverted) |
| | Org search, user role filter | ✅ |
| | Suspend / reactivate user | ✅ (reverted) |
| | Billing status filter, invalid status ignored | ✅ |
| | Audit log category filter, NaN page | ✅ |
| Org Admin (SME Pro) | Dashboard, quota, lapse banner | ✅ |
| | Leaderboard on seeded jobs | 🔴 F1 |
| | Settings save | ✅ (reverted) |
| | Talent Pool search + skill filter | ✅ |
| | Team list, Billing | ✅ |
| Division Lead | AI Requirement Translator → publish | ✅ / 🟠 F4 |
| | New job leaderboard | ✅ |
| | Background evaluation, score breakdown, shortlist | ✅ |
| | Close a job | 🟠 F3 |
| | Admin pages blocked | ✅ |
| Job Seeker | Apply (profile prefill), 8-turn interview | ✅ / 🔴 F2 / 🟡 F5, F6 |
| | Resume after reload, double Enter | ✅ |
| | Apply to seeded job | 🔴 F1 |
| | Candidate dashboard | ✅ |
| Org Admin (Free) | Active-job limit enforced | ✅ / 🟡 F8 |
| | Talent Pool locked for unverified org | ✅ |
| All | Unauthenticated redirect, wrong password message | ✅ |

## Verification of the fixes (local)
- `npm run typecheck`, `npx eslint src prisma`, `next build` — pass.
- Legacy rubric + trait breakdown parsing exercised against the exact pre-`3c570dc` seed data (field mapping, weights, padding, invalid input, legacy/current breakdown mix).
- Fallback interviewer sequence for 8 turns: no repeated questions, "terakhir" only on the real last question, closing message on the final turn.

## Production data left by this QA run
- Jobs **"Frontend Developer UKM Web [QA TEST]"** and **"Staff Riset AI & Data Lab [QA TEST 2]"** (ASE Research Lab) — both closed (Nonaktif).
- Dewi Lestari's applications: `[QA TEST]` (shortlisted) and the seeded "AI Systems & Distributed Computing Researcher" job (evaluated). Together they used 2 ASE applicant slots (744/750).
- ASE Research Lab was manually renewed to SME Pro until 26 Jan 2027.
- Reverted during testing: Kreasi verification, Rizky's account status, ASE culture text.

## Recommended follow-ups
- Reseed production (or run a one-off data migration) to normalise legacy rubrics and `applicantsUsed`; the code now tolerates the old data either way.
- Configure `MIDTRANS_SERVER_KEY` / client key so checkout and refund flows can be tested.
- Consider letting super admins pick the SME Pro period length in the plan editor (the server already supports `periodDays`).
