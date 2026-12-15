# Afterplay — Progress

The app was called Wizard's Chess before the rename stage of 2026-11-10; the archives in `docs/progress/` keep that name.

This is the short, always-read file. The full per-phase logs (plans, results, test counts, probes)
are archived verbatim in `docs/progress/`; open one only when the work needs that history.
Procedure for a new phase: add a short plan here first, and when the phase is done move its detailed
log to `docs/progress/phase-N.md` and keep only a summary here.

## Phase status

| Phase | Name | Status | Summary | Archive |
|-------|------|--------|---------|---------|
| 0 | Audit and scaffold | Done | Legacy audit, Vite + TS strict scaffold, GPL-3.0, dataset scripts and generated data (openings, puzzles, endgames) | [phase-0](progress/phase-0.md) |
| 1 | Core | Done | Rules adapter (chess.js, Chess960, perft), game tree, adversarial PGN parser/writer (`[%eval]`, `[%cal]`, `[%csl]`), IndexedDB v1→v3 migrations | [phase-1](progress/phase-1.md) |
| 2 | Engine | Done | Stockfish 17.1 WASM worker client (MT + ST), MultiPV 1–5, priority queue, LRU cache, human-like bot (400–2400), `go perft` cross-check | [phase-2](progress/phase-2.md) |
| 3 | 2D board and play mode | Done | Imperative SVG board, canvas particle pool, Web Audio synth, clocks, vs-bot play, premoves, drag cancel, bot strength scaling | [phase-3](progress/phase-3.md) |
| 4 | Analysis board | Done | Mate-aware eval bar, MultiPV lines + ghost preview, arrows, variation tree, FEN editor, ECO lookup | [phase-4](progress/phase-4.md) |
| 3–4 fixes | Handover baseline, bot worker, perf/e2e harness hardening (2026-10-16/17) | Done | Layout-shift fixes, drags survive updates, bot move selection in a worker, hardened `perf:drag`, process-safety, engine thread changes restart the worker | [phase-3-4-fixes](progress/phase-3-4-fixes.md) |
| 5 | Game review | Done | MultiPV 2 review pipeline on its own 1-thread engine, Lichess-matched formulas, 10 move classes, 8 motif detectors, explanations in a worker, review panel, perspective + summary | [phase-5](progress/phase-5.md) |
| 5b | Capture extension + Games list | Done | Chrome MV3 extension (Lichess, Chess.com), localhost bridge, Games list with background review queue, IndexedDB v4, live capture fixes, delivery outcomes; `npm run serve` redirects to one origin | [phase-5b](progress/phase-5b.md) |
| 6 | Puzzles & spaced repetition | Done | Personal mistake puzzles, bundled 20k Lichess puzzles, Glicko-2, FSRS, Today screen | [phase-6](progress/phase-6.md) |
| 6b | UX redesign | Done | Board feel + badges; app frame (Play / Train / Review / Games + Settings sheet); all six stages committed (last `23f5d47`) | [phase-6b](progress/phase-6b.md) |
| 7 | Repertoire, endgame & visualization | Done | White/Black repertoire trees (build, import, drill, review flag), 6 engine-verified endgame drills, coordinate/blindfold/guess-the-move; all feed Today with the puzzles | [phase-7](progress/phase-7.md) |
| 8 | Library, insights, settings, offline | Done | Own service worker (precache + COOP/COEP, update banner) and an offline e2e gate; played games kept, colour/opening/date/accuracy filters, delete, worker bulk import; Insights tab; live-region announcements and keyboard play on every board; Settings for usernames, analysis lines, review depth | [phase-8](progress/phase-8.md) |
| 9 | Performance pass & final audit | Done (closing gate on Juno, 2026-11-10) | Every budget measured (frame time, input latency, idle, startup, 50-game memory, review speed) and a 16-flow long-task audit; start-up split into tasks, lazy Review screen, Play bot-move task 16–27 → 7–9 ms; hints reach the review; full spec audit (all Done except two Partial and the optional Phase 10); Prettier enforced; measuring scripts guard against a locked screen; closing gate on Juno (unit 592, e2e 4 × 159, perf), results saved before they are shown, review tests hardened | [phase-9](progress/phase-9.md) |
| 11 | Hosting, iPhone, presets | In progress (stages 1–4, 6 and the Afterplay rename done; the first-run link fix and the empty default account passed their Juno gate on `5f3274e`, 2026-11-13) | Cloudflare Pages (classic) with `_headers`, preview-first deploy scripts, automatic updates; WebKit e2e projects, phone engine profile, persistent storage, Add to Home Screen guide; preset files and first-run links, profile, green board, Classic pieces | [phase-11](progress/phase-11.md) |
| HPC | Automated checks on Juno | Done (2026-11-10); replaced by the GitHub gate (2026-12-14) | `hpc/`: Apptainer + pinned Playwright image, jobs wc-unit / e2e / e2e-repeat / perf / calibrate / puzzles / summarize, per-job build, port and scratch folder, safe-delete helper, reports; `wc-calibrate` and `wc-puzzles` not yet run | [phase-9](progress/phase-9.md) |

## Current phase and next step

**Phase 11 is in progress (done: hosting and updates, iPhone support, presets and the first-run link, the rename, the history jobs of stage 4; stage 6, the in-app Chess.com sync; the first-run link fix and the empty default account, Juno gate passed on `5f3274e`, 2026-11-13; see the Phase 11 section below). Production gets one deploy at the end of Phase 11, after testing on the real iPhone (decided 2026-11-10); until then only previews are deployed.** Phases 0–9 are done. **Phase 9 was closed on 2026-11-10: its closing gate ran on Juno (Linux, headless)**: typecheck, lint, format check, build,
592/592 unit tests, 4 of 4 full e2e runs (159/159 each) and all four perf scripts passed on commit `cefe783` (details below and in
[phase-9](progress/phase-9.md)). **The Key measurements table at the bottom comes from earlier laptop runs; the Juno numbers are in the table
under it** (regression baselines for a headless Linux node, not a user's screen). Phase 10 (native engine mode) is optional and not started.

### Automated checks on Juno (2026-11-09 → 10)

**Replaced on 2026-12-14 by the GitHub gate** (`.github/workflows/gate.yml`, see the entry under the current phase); the Juno account ends 2026-12-18 and `hpc/` is kept for reference.

Unit, e2e and perf runs and batch studies run on the university's SLURM cluster (Juno), in the pinned Playwright container: `hpc/` (see
[hpc/README.md](../hpc/README.md)), rules in AGENTS.md, the full log (plan, setup attempts, every gate attempt with job IDs) in
[phase-9](progress/phase-9.md). Jobs: `wc-unit` (typecheck, lint, format, build, unit), `wc-e2e`, `wc-e2e-repeat`, `wc-perf`, `wc-calibrate`,
`wc-puzzles` (new `scripts/verify-puzzles.mjs`), `wc-summarize`; each has its own build, port and scratch folder and writes to
`results/<job-id>/` outside the repo. **`wc-calibrate` and `wc-puzzles` are built but have not been run yet.**
- **Closing gate, final (all on `cefe783`; each result's `meta.json` commit checked, `repo-changes.txt` empty):** wc-unit 505665 (592/592),
  wc-e2e-repeat 505669 (4 of 4 runs 159/159, 12 min each), wc-perf 505673 (all four scripts passed). The `phase5-review` sample-game long-task check
  never failed in any of the 20 Juno e2e runs: the earlier laptop failures were most likely the laptop.
- The gate took five rounds and found real things: tests that raced the start-up hooks and the asynchronous save of a drill's result; a **phone
  layout bug** (five key-moment chips need three rows, only two were reserved); a bug in my own save-before-show change (the endgame drill read
  `playing` while its result waited for the save; now a `saving` state); and three tests that assumed what a time-limited Quick review finds (a
  bot reply without a check, a Good move among the key moments, classes of a side). All fixed in the code or the test, no limit raised, nothing skipped.
- **Results are saved before they are shown** (a phone app closed as a result appears must have stored it): the endgame trainer and the coordinate,
  blindfold and guess drills wait for the save (at most 400 ms, `saveBeforeShow`); the puzzle trainer, played games (resign, draw, flag, rules) and
  the stored game's review request the save first (IndexedDB still commits asynchronously). Not tried on a real phone.
- `preact` removed (unused).

### Phase 8 follow-ups and the Phase 9 result, in short

1. **Bulk-import limit back to 50 ms.** The 75 ms task was the browser's first `AudioContext`, not the import (400 games:
   biggest page step ~20 ms; 3000 games also clean).
2. **Navigation sweep:** no regression from Phase 8. The failure on 2026-10-26 was machine state (battery, then a locked
   session: with the display off a blank headless page runs at ~56 Hz). `perf:drag` passed every window in 4 of 4 full runs
   on a quiet machine; it now measures a blank page first and aborts (exit 4) if the display is not at 60 Hz.
3. **`endgame-data` stall:** not CPU slowness (80 s plugged in). The cause is now observed, not just suspected: a full e2e run
   started at 23:15 froze at ~23:21 (session idle and locked, on AC, with a system-required power request held) and resumed at
   10:08 the next morning, with even its own `timeout 2700` not firing. The whole process tree is frozen while the laptop sits
   idle and locked. A system-required request does not prevent it; a long run needs the display held on too (done for the final
   e2e run). The test also had real weak spots and now fails in seconds on a silent, dead or timed-out engine.
4. **Phase 9 budgets** (all in [phase-9](progress/phase-9.md)): frame time p95 16.71–16.97 ms; input latency 0.6–1.4 ms;
   idle 0 rAF; startup 95–490 ms (budget 1,500); 50 games: +0.2–0.3 MB (JIT code), DOM and listeners flat; review of an
   81-ply game 17.4–17.9 s (budget ~30); main-thread time 1.4–3.1 ms per frame (120 Hz has 8.3).
5. **Spec audit:** two **Partial**: *no task over 50 ms* (none in 16 flows; page load still has the browser's one-time audio
   start, 60–340 ms, and a cold first layout, 35–89 ms, neither movable off the main thread) and *120 fps on high-refresh
   screens* (no such display here; main-thread headroom measured). **Missing:** Phase 10 (optional). Everything else Done.

## Phase 11 — Hosting, iPhone support, presets (started 2026-11-10)

Deadline: working on the target iPhone by 2026-11-19 (11-20 is buffer). Seven stages, each ending with its checks, a commit and a
report. Personal data (the gift preset, its messages, downloaded games, the opponent shortlist) lives only in the git-ignored
`gift.local/` folder; nothing personal goes in the repo, this file or commit messages.

**Stage 1 (2026-11-10, done, in production):** Cloudflare Pages (classic) with `_headers`, preview-first deploy scripts
(`deploy:preview`, `deploy:production -- --checked <id>`), automatic updates when nothing is in progress, `check:hosted`.
Production `https://wizards-chess-4tu.pages.dev` = build `aeedca6f9bb6` (commit `8c453ad`). Juno gate on `36b5bed` passed (unit 599/599,
e2e 4 × 160/160, perf all four). Plan, results and job IDs: [phase-11](progress/phase-11.md).

**Stage 2 (2026-11-10, done, preview only): iPhone support.** Commit `96da4fd`; Juno gate passed (unit 605/605); preview build
`f32cb599143d`. **Open:** a real iPhone has not been tried. Full block: [phase-11](progress/phase-11.md#stage-2-moved-2026-11-14).

**Stage 3 (2026-11-10, done, preview only): presets and the first-run link.** Commit `3022fd6`; Juno gate passed (unit 631 + 1 skipped);
preview build `ac2ddadcf5ce`. Personal presets live only in `gift.local/start/`; putting one on the host is the user's decision, not taken yet.
**Open:** the real-iPhone checks. Full block: [phase-11](progress/phase-11.md#stage-3-moved-2026-11-14).

**Rename stage (2026-11-10, done, preview only): the app is now "Afterplay".** Juno gate on `5f60eb8` passed; production still serves the old
build under the old name until the final deploy. Full block: [phase-11](progress/phase-11.md#rename-stage-moved-2026-11-14).

**Stage 4 (2026-11-11, done on Juno): a player's Chess.com history (download, report, restore file).** Commit `fdf6323`; jobs 508107, 508123,
508129. The numbers, report and shortlist are personal and live in `gift.local/history/`. Full block: [phase-11](progress/phase-11.md#stage-4-moved-2026-11-14).

**Stage 6 (2026-11-11, done; Juno gate passed 2026-11-12, preview only): "Sync my Chess.com games" in the app.** Gate on `16f9236`; preview
build `c05c931e365e`. The site's only runtime network request, made only on that button. Full block: [phase-11](progress/phase-11.md#stage-6-moved-2026-11-14).

**Link fix and no built-in account (2026-11-13, done; Juno gate passed on `5f3274e`).** The service worker answers a first-run link with that link's own page on every visit (`src/sw-links.ts`); `DEFAULT_USER_ACCOUNTS` is empty, so nobody is "me" until a username is saved. Full block: [phase-11](progress/phase-11.md#link-fix-and-no-built-in-account-moved-2026-12-13).

**Chess Story, build session 1 (2026-11-13).** `computeStoryStats` and `storyCards` (`src/story/stats.ts`, `text.ts`) and the added accounts in `library.ts`; no UI. Full block: [phase-11](progress/phase-11.md#chess-story-build-session-1-moved-2026-12-13).

**Chess Story, build sessions 2 and 3 (2026-11-13/14, not committed):** the history loader, Story tab, landing value (Session 2) and the shared sync runner, "Start import" / "Continue", add-another accounts, preset `story` text, AGENTS.md sentence and network test (Session 3). Unit 807 passed; `phase11-story.spec.ts` 21 of 21 on chromium and webkit-iphone. Plans, choices, deviations and checks: [phase-11](progress/phase-11.md#chess-story-build-sessions-2-and-3).

**Later Phase 11 entries (2026-11-13 to 2026-11-22): the gift round, the production deploy of 2026-11-19 and releases 2 to 7.** Each block is in [phase-11](progress/phase-11.md#blocks-moved-out-of-progressmd-verbatim-2026-12-13), in this order:
- [Juno gate for Chess Story sessions 2 and 3](progress/phase-11.md#juno-gate-for-chess-story-sessions-2-and-3-moved-2026-12-13) passed on `2f41ddc` (e2e chromium 201, webkit 175, webkit-iphone 177; unit 806; perf all four).
- [Engine review on Juno](progress/phase-11.md#engine-review-on-juno-moved-2026-12-13) (2026-11-14): depth-18 summaries of the 4,580 reviewable history games in 64 chunks (job 513726), merged into `restore-reviewed.json` (job 513905); the review code is frozen at `3c588c3`.
- [Story review cards, Insights quarters and the Games summary](progress/phase-11.md#story-review-cards-insights-quarters-and-the-games-summary-moved-2026-12-13) (2026-11-14/15, `c8b0efd` to `43d0730`): four review cards, accuracy and mistakes per quarter, the Games summary line; Juno gate on `43d0730` passed.
- [Wording pass, step 1 of the gift round](progress/phase-11.md#wording-pass-step-1-of-the-gift-round-moved-2026-12-13) (2026-11-15): friendlier text on every screen, `tapWord()`, one word "reviewed".
- [Story step 2, a richer Story](progress/phase-11.md#story-step-2-a-richer-story-moved-2026-12-13) (2026-11-15): 15 cards, `STATS_VERSION` 3 (endings, rating journey, streaks, time at the board, comebacks).
- [Story step 3, a wide-screen layout and text polish](progress/phase-11.md#story-step-3-a-wide-screen-layout-and-text-polish-moved-2026-12-13) (2026-11-15): two columns from 760 px, a 12-column grid from 900 px; phone cards unchanged.
- [Step 4 round 1, accuracy by game phase without the engine](progress/phase-11.md#step-4-round-1-accuracy-by-game-phase-without-the-engine-moved-2026-12-13) (2026-11-15): `phase-numbers.ts` and `restore-phased.json`; the 105 games ended by a mating move explained.
- [Step 4 round 2, the phase numbers in the app](progress/phase-11.md#step-4-round-2-the-phase-numbers-in-the-app-moved-2026-12-13) (2026-11-16): the Game phases card in the Story and Insights, `STATS_VERSION` 4.
- [Open a game](progress/phase-11.md#open-a-game-moved-2026-12-13) (2026-11-16): a game reviewed in advance shows its stored numbers and "Review this game"; on PowerShell deploy with `npm.cmd run deploy:…`.
- [Popups and the Games tabs](progress/phase-11.md#popups-and-the-games-tabs-moved-2026-12-13) (2026-11-16): the shared `popup.ts` (44 px close X, `fitPopup`) and the Games tabs kept visible on phones.
- [Popups, Games tabs, info popup, Story check and the import profile](progress/phase-11.md#popups-games-tabs-info-popup-story-check-and-the-import-profile-moved-2026-12-13) (2026-11-16, `016d2af` to `1dfb493`): committed; a 4,623-game first-run import takes about 150 s on Playwright WebKit (6.6 s chromium); open: the time on a real iPhone.
- [Story, the Brilliant and Great card and Open this game](progress/phase-11.md#story-the-brilliant-and-great-card-and-open-this-game-moved-2026-12-13) (2026-11-16): the highlight card, "Open this game" buttons, `STATS_VERSION` 5.
- [Key moments with Brilliant and Great moves, board page and game page](progress/phase-11.md#key-moments-with-brilliant-and-great-moves-board-page-and-game-page-moved-2026-12-13) (2026-11-16): `perspectiveKeyMoments`; Review has a board page and a game page.
- [Round A, speed names, one reviewed, live new-game preview](progress/phase-11.md#round-a-speed-names-one-reviewed-live-new-game-preview-moved-2026-12-13) (2026-11-17).
- [Mistake-puzzle script for the gift copy](progress/phase-11.md#mistake-puzzle-script-for-the-gift-copy-moved-2026-12-13) (2026-11-17): the offline search in `hpc/puzzles/` that writes `gift.local/history/puzzles.json`.
- [Round B, Review tab order, scrollbars, Review as gap, Too short to review](progress/phase-11.md#round-b-review-tab-order-scrollbars-review-as-gap-too-short-to-review-moved-2026-12-13) (2026-11-17).
- [Puzzles from my mistakes, app side](progress/phase-11.md#puzzles-from-my-mistakes-app-side-moved-2026-12-13) (2026-11-17, `52f73e6`, `d7827a2`): the personal Blunder puzzles, 50 at first then 20 a day; open: one same-origin 404 a day for links with no puzzles file.
- [Personal bots on the current release code](progress/phase-11.md#personal-bots-on-the-current-release-code-moved-2026-12-13) (2026-11-17): opening books for named bots (`bot-profile.ts`).
- [Fixes after the preview test](progress/phase-11.md#fixes-after-the-preview-test-moved-2026-12-13) (2026-11-18, `5bf7152` to `33de904`): stored game numbers, the played move in My mistakes, one scrollbar, an unrated note.
- [Train, step through the solution](progress/phase-11.md#train-step-through-the-solution-moved-2026-12-13) (2026-11-18, `bae36fa`).
- [Review, Show refutation plays the line out](progress/phase-11.md#review-show-refutation-plays-the-line-out-moved-2026-12-13) (2026-11-18, `029d204`, `LinePlayer`).
- [Final Juno gate on 999cd9f and the production deploy](progress/phase-11.md#final-juno-gate-on-999cd9f-and-the-production-deploy-moved-2026-12-13) (2026-11-19): build `3058dbfeccae` in production; Cloudflare Web Analytics switched off on the custom domain.
- [Drag accuracy, the drop lands on the square under the pointer](progress/phase-11.md#drag-accuracy-the-drop-lands-on-the-square-under-the-pointer-moved-2026-12-13) (2026-11-20, `781892b`): `dropTolerance` 0.2 → 0, `squareAtClientPoint`.
- [Release 2, drag fix](progress/phase-11.md#release-2-drag-fix-moved-2026-12-13) (2026-11-20): gate on `ecb8645`, build `72068824fc87`.
- [Release 3, Library dates and Time filter](progress/phase-11.md#release-3-library-dates-and-time-filter-moved-2026-12-13) (2026-11-20): gate on `d0f8ceb`, build `035a64735474`.
- [One Your Student bot whose rating and book follow the time class](progress/phase-11.md#one-your-student-bot-whose-rating-and-book-follow-the-time-class-moved-2026-12-13) (2026-11-21): bot classes, the bots-only update (`checkBotsUpdate`) and its main-thread cost (step 3b).
- [Release 5, Student bot with classes](progress/phase-11.md#release-5-student-bot-with-classes-moved-2026-12-13) (2026-11-21): gate 2 on `ee0ecf1`, build `baa01d4f77f7`.
- [Chip order by Time class, engine-line eval cache, two stale strings](progress/phase-11.md#chip-order-by-time-class-engine-line-eval-cache-two-stale-strings-moved-2026-12-13) (2026-11-21).
- [The New game summary line without the bot name](progress/phase-11.md#the-new-game-summary-line-without-the-bot-name-moved-2026-12-13) (2026-11-21, `857062c`).
- [Release 7, chip order, engine-line cache, shorter Student line](progress/phase-11.md#release-7-chip-order-engine-line-cache-shorter-student-line-moved-2026-12-13) (2026-11-22): gate 4 on `0b4dd0d`, build `f5ff30169e76`; there was no release 6.

**Phase 0 of the sync plan and its gates 5 to 9 (2026-11-22 to 2026-12-12).** Each block is in [sync-phase-0](progress/sync-phase-0.md), in this order:
- [Phase 0 of the sync plan, Restore keeps newer progress](progress/sync-phase-0.md#phase-0-of-the-sync-plan-restore-keeps-newer-progress-moved-2026-12-13) (2026-11-22): a restore merges, keeps newer progress and runs in a worker in one transaction.
- [Gate 5 of Phase 0 on 02344dd](progress/sync-phase-0.md#gate-5-of-phase-0-on-02344dd-moved-2026-12-13) (2026-11-23): the `perf:tasks` pick window failed; fix `893555e` (no Intl call on the page).
- [Gate 5, second pass](progress/sync-phase-0.md#gate-5-second-pass-moved-2026-12-13) (2026-11-24): perf diagnostics and the locale test.
- [Gate 6 on 02e4fc0](progress/sync-phase-0.md#gate-6-on-02e4fc0-moved-2026-12-13) (2026-11-24): the pick window failed in one of two perf runs; a non-gating trace pass.
- [Gate 7, why a re-read can land in the pick window](progress/sync-phase-0.md#gate-7-why-a-re-read-can-land-in-the-pick-window-moved-2026-12-13) (2026-11-25, laptop): the library re-read race; the harness waits for a quiet page.
- [Gate 8 plan, one shared read of the games per library change](progress/sync-phase-0.md#gate-8-plan-one-shared-read-of-the-games-per-library-change-moved-2026-12-13) (2026-12-11): `listShared()`.
- [Gate 8 on 480d436, failed](progress/sync-phase-0.md#gate-8-on-480d436-failed-moved-2026-12-13) (2026-12-12): `phase6b-settings.spec.ts:138` in all four chromium and webkit runs.
- [Gate 9 on 934dbfd](progress/sync-phase-0.md#gate-9-on-934dbfd-moved-2026-12-13) (2026-12-12): passed except the known flake `phase8-insights.spec.ts:375`; merged as `ecd5c27`; Juno ends 2026-12-18.

**Audit 2026-12-13, round 1: phone play fixes (done; released as release 8, 2026-12-15).** Five fixes for play on a phone: the eval pill shows "–" while Live evaluation is off (item 3), Resign asks first (item 5), a tap cancels premoves and a chip shows the queue (item 4), the phone layout fits the screen with Play always reachable (item 2), and the game in progress is saved and restored, paused (item 1). Gate 10 on `4e21830` failed on a test (`phase11-drag-accuracy.spec.ts:61`, fixed in `75d460e`); gate 11 on `75d460e` passed except the known flake `phase8-insights.spec.ts:375`.
- **Release 8:** build `d1923457b33f`, commit `97811ca`, deployment host `85219446`. **Rollback:** re-promote `d79df2ce` (release 7, build `f5ff30169e76`).
- **Release check from now on:** `check:hosted` also runs on `afterplay.fun` and `rohan.afterplay.fun`, not only on pages.dev (the zone's Browser Cache TTL had replaced `/sw.js`'s `no-cache`; now "Respect Existing Headers").
- Full entry (plan, item logs, decisions), gates 10 and 11 and release 8: [audit-round-1](progress/audit-round-1.md).

**The gate moves to GitHub Actions (plan approved 2026-12-14; built and pushed as `27a7834`, `83f8985`; trial 1 on `75d460e` failed on the runner's fonts; with the ubuntu jobs in the Playwright image (`a36ca91`), trial 2 reproduces gate 11: **the GitHub gate is trusted from 2026-12-15**).** Juno's account ends 2026-12-18. The repo is public, so GitHub's standard hosted runners are free (larger runners are never used). Full plan outside the repo: `~/.claude/plans/pasted-content-id-bfc4-plan-o-typed-seal-of-0069776f-e79c-47fa-89b8-cad27e2ac1bd.md`.
- **Workflow** `.github/workflows/gate.yml`. A gate is a `workflow_dispatch` run started on the owner's go, with inputs `commit` (default: HEAD of main) and `iphone_runner` (`both` by default, or `ubuntu`; since `a36ca91`, before that `macos` / `ubuntu` / `both`).
  - Jobs: `resolve` (full SHA, which must be on main; the Playwright version), `static-unit` (plain ubuntu-24.04 runner), `e2e-ubuntu` (chromium, webkit and webkit-iphone ×2 each, in `mcr.microsoft.com/playwright:v<pw>-noble` with `<pw>` from the tested commit, as on Juno), `e2e-macos` (webkit-iphone ×2 on `macos-26`, **advisory**: reported under "macOS (advisory)", never in the verdict; a privacy problem there still fails the run), `perf` (in the same image, report-only, never in the verdict), and `report` (combined summary, trust checks, verdict PASS / FAIL / INCOMPLETE).
  - A push to main runs static + unit only. Docs-only pushes are ignored. That run is not a gate.
  - The tested commit is checked out in `app/`; the gate's own tooling (`scripts/ci/`) comes from the workflow's ref, in `gate/`. Older commits (the trial on `75d460e`) are therefore tested unchanged, and `playwright.config.ts` is not edited: reporters are set on the command line.
  - Trust checks replace `meta.json` and `repo-changes.txt`: each job records the commit it tested and fails if `git status --porcelain` is not empty at the end.
- **Privacy:** read-only permissions, no secrets, and no `pull_request` triggers. `scripts/ci/privacy-guard.mjs` fails a job if a `gift.local` path, a restore file or a personal start link is present (checkout, `dist/`, artifacts). Artifacts are kept for 30 days.
- **Decisions (owner, 2026-12-14):**
  - Runner labels: `ubuntu-24.04` (noble, as Juno's image) and a pinned macOS image. Node 26 (Juno's container had v26.13.0).
  - A new report script, `scripts/ci/gate-report.mjs`, ports the parsers of `hpc/summarize.mjs`; `hpc/` is unchanged and kept for reference.
  - The trial runs with `iphone_runner=both`.
  - Known flakes: a known flake that fails in one run and passes in the other run of its project leaves the job red, and the verdict reads "only known flakes; owner's call". `retries` stays 0.
  - `perf:drag` runs as on Juno: a frame-floor abort is reported, not hidden.
  - AGENTS.md keeps the Juno rules word for word until the account is gone.
- **Deviation from the spec:** SPEC Phase 11's "the WebKit e2e suite passes on Juno" is met by the GitHub gate from now on (Juno ends 2026-12-18).
- **Files:**
  - New: `.github/workflows/gate.yml`; `scripts/ci/` (`step.sh`, `privacy-guard.mjs`, `gate-report.mjs`, `known-flakes.json`, `juno-perf-baseline.json`); `tests/unit/ci-gate.test.ts`; `.claude/skills/github-gate/SKILL.md`.
  - Changed: `AGENTS.md`, `.claude/skills/juno-gate/SKILL.md` (reference only), `README.md`, this file.
- **Risks:**
  - macOS WebKit differs from Linux WebKit (fonts, scrollbars, speed). A failure seen only on macOS counts as a finding until it is explained.
  - Shared runners make perf noisy, so perf is report-only.
  - The workflow cannot be run before it is on main.
- **Trial:** one run on `75d460e` (gate 11's commit). It is trusted when the totals match (chromium 502, webkit 476, webkit-iphone 476 per run; unit 1,550 + 2 skipped) and every failure is explained.
- **Push check, run 49464685364 on `83f8985` (2026-12-15): passed.** Static checks ok; unit 1,571 passed, 2 skipped (the two personal-data tests). Commit matched, repo unchanged, privacy guard ok (checkout, dist, artifacts), artifacts expire after 30 days.
- **Trial, run 49465056140 on `75d460e` with `iphone_runner=both` (2026-12-15, 54 min wall clock, 314 runner-minutes of which 74 on macOS): FAIL (new failures); not yet a trusted gate.**
  - **What matched gate 11:**
    - Every total: chromium 502, webkit 476, webkit-iphone 476 per run, on ubuntu and on macOS.
    - Unit 1,550 passed, 2 skipped.
    - Static checks ok.
    - Trust (commit `75d460e779` in all 10 jobs, repo unchanged) and the privacy guard in every job.
    - WebKit installed and ran on `macos-26` (image 20261207, arm64).
  - **Counts (passed / skipped / failed, test time):**

    | Job | Passed / skipped / failed | Test time |
    | --- | --- | --- |
    | chromium run 1 | 494 / 3 / 5 | 25 min |
    | chromium run 2 | 494 / 3 / 5 | 25 min |
    | webkit run 1 | 468 / 3 / 5 | 41 min |
    | webkit run 2 | 468 / 3 / 5 | 34 min |
    | webkit-iphone ubuntu run 1 | 469 / 2 / 5 | 52 min |
    | webkit-iphone ubuntu run 2 | 468 / 2 / 6 | 40 min |
    | webkit-iphone macOS run 1 | 470 / 2 / 4 | 33 min |
    | webkit-iphone macOS run 2 | 471 / 2 / 3 | 37 min |

  - **Ubuntu, in every run of every project (5 failures, the same numbers on Chromium and WebKit; all passed in all 6 runs of gate 11):**
    - `phase11-story-open.spec.ts:366` at 375x667 and 390x844: an "open this game" button is 52 px tall, limit 48, so its words wrap to two lines.
    - `phase11-story.spec.ts:977` at 1280 px: a sentence takes 4 lines, limit 3.
    - `phone-premove-cancel.spec.ts:169` at 390x844 and 375x667: −0.01 px left beside the chip with 1 queued, limit 8.
    - All of them measure how text wraps. The app's font is `system-ui, …, Roboto, sans-serif`, which fontconfig resolves from the machine's installed fonts. Juno ran in the pinned Playwright image (`mcr.microsoft.com/playwright:v1.64.1-noble`), with that image's fonts; the ubuntu-24.04 runner has its own, larger font set.
    - **Likely cause: different fonts, not the app.** This is not proven yet; running the ubuntu jobs inside the same image would test it.
  - **Ubuntu, once:** `phase6b-play.spec.ts:198` ("board and sound settings apply to every board"), a 60 s test timeout on webkit-iphone run 2. It is not on the known list (that entry is `:68`).
  - **macOS findings (webkit-iphone; §3: findings until explained).** The two ubuntu font failures above pass on macOS, where `system-ui` is SF Pro, as on an iPhone.
    - `phase11-story-open.spec.ts:366` at **375x667** in both runs (52 px, limit 48; 390x844 passes). With an iPhone's font, a Story "open this game" button may wrap on a 375 px screen. This is plausibly real on an iPhone SE-size screen; to check on a device or fix.
    - `phase11-drag-accuracy.spec.ts:166` (a resize or scroll during a drag re-measures the board) in both runs: expected 37, got −692 and 621. macOS only; not explained yet.
    - `phase8-a11y.spec.ts:92` (keyboard only) in both runs: 4 Tab stops, more than 12 expected. Likely cause: WebKit on macOS by default moves Tab only between form fields, not links and buttons (Safari's "Press Tab to highlight each item" is off). An iPhone has no Tab key unless a keyboard is attached. Likely a platform setting; not yet shown.
    - `phase11-overlays.spec.ts:397` at 844x390 in run 1 only: the formulas popup's close button moved 1 px while the content scrolled (limit 0.5). Intermittent; not explained yet.
  - **Perf (report-only; shared runner, 4 vCPU; Juno 581395 for orientation only):**

    | Script | Outcome | This run | Juno 581395 |
    | --- | --- | --- | --- |
    | `perf:drag` | ended with exit code 1 (its own budget) | blank page 16.7 ms; start-up 136 ms; analysis drag p99 33.33 ms with 4 dropped frames and 1 long task; main thread 1.5–4.2 ms per frame | p99 16.67, 0 dropped, 0.67–1.46 ms |
    | `perf:review` | completed | 17.2–18.3 s | 17.0–17.1 |
    | `perf:tasks` | completed | 0 tasks of 50 ms or more | 0 |
    | `perf:memory` | completed | 7.9 KB per game, +0.3 MB, listeners +0 | 7.1, +0.37, +0 |

  - **Tooling note:** the first background `gh run watch --exit-status` ended with exit 1 after about 19 min while the run was still going; a status loop (`gh run view --json status` every 2 min) replaced it.
  - **Owner's decision (2026-12-15):** run the ubuntu e2e jobs and perf in the pinned Playwright image; make macOS advisory; wait by polling `gh run view` in place of `gh run watch`. Done in `a36ca91` (workflow, report, unit test, skill, README); push check 49474114021 on `a36ca91` passed.
- **Trial 2, run 49474123052 on `75d460e` with `iphone_runner=both` (2026-12-15, 54 min wall clock, 302 runner-minutes of which 74 on macOS): PASS. The ubuntu jobs reproduce gate 11; the gate is trusted.**

  | Job (ubuntu-24.04, playwright:v1.64.1-noble, Node v26.13.0) | Trial 2: passed / skipped / failed, test time | Gate 11 (Juno) |
  | --- | --- | --- |
  | unit (plain runner, Node v26.13.1) | 1,550 / 2 / 0, 50 s | 1,550 / 2 / 0 |
  | chromium run 1 | 499 / 3 / 0, 27 min | 499 / 3 / 0 |
  | chromium run 2 | 499 / 3 / 0, 24 min | 499 / 3 / 0 |
  | webkit run 1 | 473 / 3 / 0, 32 min | 473 / 3 / 0 |
  | webkit run 2 | 473 / 3 / 0, 33 min | 473 / 3 / 0 |
  | webkit-iphone run 1 | 474 / 2 / 0, 39 min | 474 / 2 / 0 |
  | webkit-iphone run 2 | 474 / 2 / 0, 52 min | 473 / 2 / 1 (known flake `phase8-insights:375`) |

  - No failure in any gating job, so nothing to explain. The five text-wrapping failures of trial 1 are gone inside the image: **the cause was the runner's fonts** (trial 1 ran on the bare ubuntu-24.04 image), not the app. The one-off `phase6b-play.spec.ts:198` timeout of trial 1 did not recur.
  - Static checks ok. Trust: all 10 jobs tested `75d460e779`, repo unchanged. Privacy guard 0 problems in every job and phase (checkout, dist, artifacts).
  - **macOS (advisory), `macos-26` image 20261207, arm64, Node v26.15.0:** run 1 470 / 2 / 4 (35 min), run 2 468 / 2 / 6 (35 min); totals 476 as on ubuntu. All four trial-1 findings repeat:
    - `phase11-drag-accuracy.spec.ts:166` in both runs again (run 2: expected 37, got 329).
    - `phase11-story-open.spec.ts:366` at 375x667 in both runs again.
    - `phase8-a11y.spec.ts:92` in both runs again.
    - `phase11-overlays.spec.ts:397` more often than in trial 1: run 1 at 390x844, run 2 at 375x667 and 390x844 (trial 1: once, at 844x390).
    - New, run 2 only: `phase5b-games.spec.ts:203` (Analyze on Standard, then the saved review on open): 1 non-live engine analysis request on opening a game with a saved review, 0 expected (line 260).
  - **Perf (report-only; GitHub ubuntu-24.04 runner, 4 vCPU, in playwright:v1.64.1-noble; Juno 581395 for orientation only):** all four scripts completed with exit code 0 (in trial 1, on the bare runner, `perf:drag` exited 1).

    | Script | This run | Juno 581395 |
    | --- | --- | --- |
    | `perf:drag` | blank page 16.7 / 16.7 ms; start-up 145 ms; p99 16.67 ms in 3 of 4 windows, analysis drag p99 33.33 ms with 8 dropped frames and 0 long tasks; main thread 1.1–4.8 ms per frame | p99 16.67 in all 4, 0 dropped; start-up 241 ms; 1.1–1.4 ms |
    | `perf:review` | 17.2–18.4 s (depth 14.5–17.1) | 17.0–17.1 s (depth 17.1–17.8) |
    | `perf:tasks` | 0 tasks of 50 ms or more | 0 |
    | `perf:memory` | 2.1 KB per game, −0.01 MB heap, listeners +0 | 7.1 KB, +0.37 MB, +0 |

**Audit round 2 (not started): macOS WebKit findings from the GitHub gate trials.** Not fixed yet; in this order:
- (a) `phase11-drag-accuracy.spec.ts:166` on macOS WebKit, first: a resize or a scroll during a drag should re-measure the board; on macOS the piece lands far off (expected 37; got −692, 621, 329). Failed in both runs of both trials. The owner felt drag bugginess on a real iPhone.
- (b) `phase11-story-open.spec.ts:366`: a Story "open this game" button wraps to two lines (52 px, limit 48) at 375 px with SF Pro (both runs of both trials; 390 px passes). Plausibly real on an iPhone SE-size screen.
- (c) `phase8-a11y.spec.ts:92`: keyboard only, 4 Tab stops where more than 12 are expected (both runs of both trials). Suspected cause: macOS WebKit's default Tab setting (Tab moves only between form fields). To prove with a minimal page before any test change.
- (d) `phase11-overlays.spec.ts:397`: the formulas popup's close button moved 1 px while the content scrolled (limit 0.5); seen once in trial 1, three times in trial 2.
- Also seen (trial 2, once): `phase5b-games.spec.ts:203`, a non-live engine request on opening a game with a saved review. Intermittent; not on the owner's list yet.

## Open items from earlier phases

- **Library re-read: 3 full reads per library change, 8 call sites.** `library.list()` / `storage.listGames()` read all games for: the games list `refresh` (always subscribed, 50 ms debounce), Today `syncPersonal`, Today `countUnanalyzed`, the Insights view (`insights-view.ts`), Story (`story/view.ts`), the guess-the-move games list (`app.ts`), the history-puzzle file loader, and `exportBackupJson`. One change makes three of them at about 60 to 75 ms each at 1x (160 to 230 ms at 2x). Plan: coalesce them (one read per change shared by the screens that need it), then read in yielding batches, before sync phase 1 (which raises changes in bursts). **Step 1 done (gate 9, `934dbfd`):** the three change-driven reads share one read (`listShared()`); the yielding-batch read is still to do, since one read is still one task of about 40 to 80 ms at 1x.

- **Scenario-2 `perf:drag`** (analysis board, MultiPV 5, ghosts, navigation sweep) passed clean on Juno on the final code (p95 16.67 ms, 0 dropped).
  Not re-measured on the laptop: the laptop failures were machine state, and Juno numbers are baselines, not a screen.
- **First runs of `wc-calibrate` and `wc-puzzles`** (built, not yet run): the calibrate time limit (50 min per task) is an estimate; tighten it after the first run.
- **`preact`:** removed on 2026-11-09 (nothing imported it; package.json, lockfile, LICENSES and the tsconfig JSX options).
- **`PERF_ENGINE_THREADS` matrix** (4/3/2 threads × ghosts off) was never run; only worth running if scenario 2 fails on a
  quiet machine. Whether to drop analysis threads while a background review runs is also unmeasured
  ([phase-3-4-fixes](progress/phase-3-4-fixes.md)).
- **Review engine threads:** decided 1 thread (`REVIEW_ENGINE_THREADS` in `app.ts`); more threads bought no depth and cost
  live analysis speed ([phase-5](progress/phase-5.md)). Memory per engine is now known (+149 MB review, +294 MB live).
- **Bot level calibration** is approximate by design; no human data offline.

## Known issues

Known flaky e2e tests (a gate counts one of these as a flake when it passes in the other run of its project in the same gate; any other failure stops the gate). The list the GitHub gate's report uses is `scripts/ci/known-flakes.json`; keep both in step. There was no single list in the repo before release 5; this one gathers the ones named in the gate entries above and in the gate instructions.
- `phase8-insights.spec.ts:375` (desktop webkit and webkit-iphone); also 1 of 6 e2e runs in gate 3 and in gate 4 (webkit, the same `games-tab-library` `aria-selected` message); on webkit-iphone in December 2026, 1 of 32 runs on main and 5 of 34 on the re-read fix (see gate 9).
- `phase5-review.spec.ts:813` and `phase6b-play.spec.ts:68` (slow on webkit-iphone).
- `phase5-review.spec.ts:790` (desktop webkit): a one-off timeout (150 s) in gate 10 (job 581392, `4e21830`); passed in the other 5 runs of that gate, 3 of 3 alone on the laptop (45.8–48.5 s), and in both webkit runs of gate 11.
- `phase6.spec.ts:198`; `phase8-a11y.spec.ts:125`.
- `phase3-premoves.spec.ts:337` (webkit-iphone on the laptop, 2026-12-13): HEAD `2d74bf6` failed it 7 of 10 times, and item 4's code 14 of 17, in the same way: no flash squares in "the first frame after the bot's move". On this laptop headless WebKit runs rAF about every 700 ms (3 ticks in 1.4 s, measured), so the test sees the bot's move 440–480 ms after it, against a 450 ms flash. Not seen on Juno.
- `phase11-history-puzzles.spec.ts:194` (webkit-iphone): 1 failure in gate 1 (on `429fd66`), none in gate 2; 10 of 10 on a rerun.
- **Fixed (no longer a flake):** `phase5-review.spec.ts:323` (webkit): 1 failure in gate 2 (`engine-line-eval-1` stayed empty for 20 s); 10 of 10 on a rerun. It was a latent bug, not a test flake: `src/analysis/engine-lines-panel.ts` cleared a row's text when a line went away (`flush`) without resetting the cached `slot.evalText` and `slot.evalWhite`, so a re-sent line with the same score text was not written back, which left the text empty while the row kept its colour class (as in the failure). Fixed in `5ab4c0d` (release 7, test first: `phase4-engine-lines-cache.spec.ts`); passed in all six e2e runs of gate 4 and 10 of 10 in the gate 3 rerun. The single historical failure was never reproduced, so that it had this cause is likely, not proven. A failure there now stops a gate.

Phase 7 (details in [phase-7](progress/phase-7.md))
- `data/endgames.json` was wrong (K+Q v K 10 → 7, K+R v K 16 → 14, R+P v R was a draw: position replaced);
  `tests/unit/endgame-data.test.ts` now checks every position with the engine (~90 s) and mate counts also
  against an exact solver. Re-run it after any change to the positions.
- Follow-ups done ("Phase 7: exact endgame defender, practise anyway"): K+Q / K+R / K+P v K are now defended
  from exact tables (`endgame-tables.ts`, solved in a worker in ~1.4 s), so the opponent always prolongs the
  mate and "moves vs best" is honest; every other position (and Hint, and the Lucena / R+P v R / Philidor
  drills) still uses the engine at 200 ms. The repertoire drill has "Practise anyway" when nothing is due
  (every position asked, nothing graded). Details in [phase-7](progress/phase-7.md).
- The repertoire builder shows no PGN comments and has no clear-all (delete branch by branch). Blindfold lines
  over ~16 plies come only from the sample game and my games. Hint in a mate drill is still the engine's move
  (300 ms), not always the shortest mate, which is why a hinted drill is graded Hard at best.
- Fixed on the way: a reload right after tuning the board feel could bring back the older mirrored record
  (`Preferences.attach`); this made the 6b board-feel e2e test flaky (failed 2 of 3 alone).

Phase 8 (details in [phase-8](progress/phase-8.md))
- An update of the app waits until Reload on the banner (or until every tab is closed): by design, so a game is
  never reloaded. The update flow is covered with an edited copy of the build, not with two real builds.
- Keyboard mode on a board starts only after Tab (a click keeps the arrow keys for stepping through moves); a
  screen reader's own browse mode may handle arrows before the page sees them. Not tested with a real screen reader.
- Insights need reviewed games that are *mine* (usernames in Settings › Your games; games played here count). Phase
  boundaries are a simple rule (10 moves, 6 pieces). Deleting a game keeps puzzles already made from it.
- Offline: a rebuilt app on the same origin is served from the old cache until Reload; `localhost` and `127.0.0.1`
  have separate caches and libraries (as before). Installability could only be checked with Chrome's own CDP check.
- Unit tests on a laptop on battery are about 2–3× slower (full run 180 s instead of 90 s); `vitest.config.ts` now
  allows 30 s per test and 4 test processes, and the DTM oracle solves in slices so a test worker keeps reporting. One
  run of `endgame-data` alone took 45 min and failed 5 tests after the machine stalled; rerun it passed (160 s).

Phase 9 (details in [phase-9](progress/phase-9.md))
- **Resolved: `phase5-review` sample-game long-task assertion** (it had failed on the laptop at 98 ms and 57 ms, never alone) passed in all 20 full
  runs on Juno, so those failures were most likely the laptop; the limit was not changed.
- **Saving a result:** drills wait for their save (400 ms at most, then the result shows anyway and the save finishes in the background); puzzles, played
  games and stored-game reviews only request the save first. A real phone app-close mid-result was not tried.
- **A Quick review is time-limited, so the key moments and classes differ from run to run.** Tests must derive what they check from the review's own
  output (the three flakes of 2026-11-10 were tests that did not); a fixed node budget would need a new app code path.
- **Phone layout:** the key-moment chips reserve three rows (`7.3rem`) at 760 px and below; five long labels fit on three rows at 390 and 360 px.
- **Frame-time numbers are only valid with the display awake.** A locked session or a screen that is off makes headless Chrome
  lose vsync (blank page ~56 Hz); battery throttles too. `perf:drag` aborts (exit 4) on a slow blank page; `perf:review` prints the
  floor per run. A busy machine (a user's Chrome at ~22% CPU) also fails scenario 2 on any build.
- **Long runs freeze when the laptop is idle and locked** (see follow-up 3): keep the screen on and do not walk away mid-run, or
  hold the display awake while it runs. A frozen run looks like a hang and fails its own time limits on resume. (Moot for runs on Juno.)
- `perf:drag`, `perf:review` need ≥ 3 GB free memory (`perf:tasks` 2.5, `perf:memory` 2); with a user's Chrome open at 5+ GB the
  guards stop full runs. (On Juno: an exclusive node with 340+ GB free.)
- **No task over 50 ms** holds in 16 flows after page load. Page load has two browser-owned costs: the first `AudioContext` of a
  browser process (60–340 ms; built ~0.4 s after start-up in an idle moment, only with sound on; cannot be built off the main
  thread) and the renderer's first text layout in a cold process (35–89 ms, now in its own task). Both documented, neither fixable.
- The Games list shows 100 rows at most (then "Show more"), so a played game adds ~41 DOM nodes until then; `perf:memory` deletes
  each saved game so it measures leaks only. `importPgn` of the 33-move sample is 27–33 ms on the main thread (under the limit).
- `window.__wizardChess{Library,Puzzles,Drills}Ready` exist from module load; every other test hook (`__wizardChessPlay`, `…Analysis`,
  `…Review`) appears when the app mounts, one frame after load; tests wait for the board first. The Review screen is built lazily
  (first use or an idle moment), so its DOM does not exist until then.
- Hints: the comment `Hint used: …` goes on the move played after a hint; a hint asked for and then never followed by a move (game
  ends) leaves no comment.
- The review's long-task windows in tests start after the audio warm-up; `phase5-review` "Black-to-move" no longer asserts the sign
  of a runner-up line that is worth ~0.
- A temporary worktree's folder could not be deleted by `git worktree remove` right after use (Windows lock, my own shell was in
  it); deleted with `Remove-Item` once the shell had left it. Nothing outside the repo was touched.

Performance
- `importPgn` and the Games list: see above. `perf:drag` scenario 2 had failed under load before (2026-10-17/19/26); all of those
  were machine state (load, battery, a locked screen), as the A/B in phase-9 shows once more.
- The premove burst shows 1–3 dropped frames per ~70 (one is the harness's own click batch); p95 passes. The bot-move task is 7–9 ms
  (was 16–27).

Review and analysis
- Quick preset grades small drops loosely (Excellent/Good/Inaccuracy agree with depth 18 about half
  the time; see `docs/classification.md`). Standard/Deep for fine grading.
- App engine and Lichess disagree on some drops, so a few moves can be one band apart from
  Lichess; Lichess `MateAdvice` and the app's 5-move horizon differ on mates that only got longer.
- No Chess960 game in the review tests.
- Some explanation sentences are weak for their class (fallback in `explain.ts`). Status details
  are in a `title` tooltip, which touch screens don't show.
- The Games list's background reviews and a review started on the board share one review engine
  (interleaved, each slower).
- Mistake puzzles need a review saved with the game; a review of a game not in the list (e.g. the
  sample game) makes none. The engine check of an alternative move takes ~0.5–1 s.
- A promotion picker opened for a premove closes when the opponent moves; nothing is queued.

Capture extension and storage
- Unofficial methods can break silently when the sites change (Lichess `page-init-data`,
  `.result-wrap`; Chess.com callback endpoint, game-over and Share dialog selectors). The last two
  could not be recorded live (mocked pages). Failure ends in the notification → popup paste path.
- Unverified on the live sites: Chess.com play-page URL/requests during a game; Lichess session
  export for a logged-in user (verified with a simulated cookie only); whether Chess.com's page
  makes a request when a game ends.
- Lichess correspondence games in progress do not hold the sync cursor back; Chess.com sync reads at
  most 3 archive months per run (older: Import my history). Lichess streams a running game a few
  seconds late (3–60 s).
- Popup shows the 40 newest entries; delivered entries keep a ~150-byte index row (never pruned).
- `localhost` and `127.0.0.1` are separate libraries (IndexedDB is per origin); `npm run serve`
  now redirects `localhost` → `127.0.0.1`, but an already-installed copy on `localhost` keeps its data.

Test and tooling notes
- A stale `serve.mjs` holding port 4173 makes Playwright reuse the old server (seen once); stop it
  before a full e2e run.
- Long full-suite runs on a busy machine can hit per-test timeouts (the Phase 3 bot-worker test
  hit 120 s once, passed alone in 33 s).
- Agent mistake (2026-10-26): a temporary `git worktree` was given `node_modules` as a directory junction, and
  `git worktree remove --force` followed it and emptied the real `node_modules`. Restored with `npm ci` from the lockfile (same
  versions; nothing else touched). Rule since: temporary worktrees go inside the repo folder (module resolution finds the
  parent's `node_modules`), never with a junction to it.
- Playwright's `use.serviceWorkers: 'block'` also reaches `launchPersistentContext`, where it breaks the capture extension's own
  service worker (6 extension tests failed): `tests/e2e/helpers/extension.ts` sets `'allow'`.
- Agent mistake (2026-10-17): a process lookup by command-line text matched its own command and a
  `taskkill` may have hit an unrelated reused PID. Rule since: kill only own descendants, re-check
  PID + command line at kill time (AGENTS.md).

## Key measurements

**This first table is from earlier laptop runs** (headless Chrome, 60 Hz, AC power, display awake, blank page 16.7 ms), not from the closing gate.
Budgets: frame p95 ≤ 17.2 ms with 0 long tasks; the details, the runs and the older tables are in [phase-9](progress/phase-9.md).

| Budget | Result |
|---|---|
| Frame time, `perf:drag` (S1 drag · burst · S2 drag · S2 sweep p95) | 16.71–16.78 · 16.74–16.97 · 16.76–16.77 · 16.84–16.88 ms (4 full quiet runs; final commit: S1 only, S2 owed) |
| Input latency | 0.6–1.4 ms in the pointer handlers (+ the next frame) |
| Main thread per frame | 1.4–3.1 ms (S1 drag 1.4–2.6, burst 1.6–2.0, S2 3.1) against 8.3 ms at 120 Hz |
| Idle | 0 rAF in 500 ms |
| Startup to an interactive board | 95–490 ms (cache reload ≈ 95–136 ms quiet); budget 1,500 ms |
| 50 games (`perf:memory`) | +0.2–0.3 MB heap (5–7 KB per game, JIT code), DOM and listeners flat, workers 2 |
| Review, 81 plies, Quick, 1 thread (`perf:review`) | 17.4–17.9 s (budget ~30 s), 0 long tasks |
| Tasks over 50 ms (`perf:tasks`, 16 flows) | 0 after page load; page load: audio start 78–114 ms once, cold first layout 50–89 ms |
| Engine memory | live (4 threads, 128 MB hash) +294 MB; review (1 thread, 32 MB) +149 MB; single-threaded +153 MB |
| Bot-move + premove task | 7–9 ms (was 16–27) |
| Bundle | main 1,486.03 kB (Phase 8: 1,483.20); precache 30 files, ~20.9 MB |
| Earlier phases | engine 2.1–3.2 MN/s at depth 22–25; perft start depth 4 ≈ 737 ms; bot move selection (worker) 15.9 ms mean |

**Closing gate on Juno, 2026-11-10, commit `cefe783`** (headless Chromium 156 on Linux, exclusive node, no display: frames follow Chromium's own
60 Hz timer, blank page 16.7 ms; **regression baselines for the code, not what a user's screen shows**):

| Budget | Juno result |
|---|---|
| Frame time, `perf:drag` (S1 drag · burst · S2 drag · S2 sweep p95) | 16.67 · 16.67 · 16.67 · 16.67 ms, 0 dropped frames, 0 long tasks |
| Input latency / main thread per frame | 0.37 and 0.52 ms / 0.67–1.46 ms (120 Hz has 8.3) |
| Idle · start-up | 0 rAF in 500 ms · 248 ms |
| 50 games (`perf:memory`) | +0.2 MB heap (5.2 KB per game), listeners +0 |
| Review, 81 plies, Quick (`perf:review`) | 17.0–17.1 s at 1, 2 and 4 threads (a fixed time per position), 0 long tasks |
| Tasks over 50 ms (`perf:tasks`, 16 flows) | 0 |
| Tests | 592 unit (1½ min); e2e 159 per run, 4 of 4 runs passed (11.4–11.5 min each) |

Tests on the laptop before Phase 9 closed: 588 unit (51 files, 116 s); e2e 158.
