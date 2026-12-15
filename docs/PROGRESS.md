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
| HPC | Automated checks on Juno | Done (2026-11-10) | `hpc/`: Apptainer + pinned Playwright image, jobs wc-unit / e2e / e2e-repeat / perf / calibrate / puzzles / summarize, per-job build, port and scratch folder, safe-delete helper, reports; `wc-calibrate` and `wc-puzzles` not yet run | [phase-9](progress/phase-9.md) |

## Current phase and next step

**Phase 11 is in progress (done: hosting and updates, iPhone support, presets and the first-run link, the rename, the history jobs of stage 4; stage 6, the in-app Chess.com sync; the first-run link fix and the empty default account, Juno gate passed on `5f3274e`, 2026-11-13; see the Phase 11 section below). Production gets one deploy at the end of Phase 11, after testing on the real iPhone (decided 2026-11-10); until then only previews are deployed.** Phases 0–9 are done. **Phase 9 was closed on 2026-11-10: its closing gate ran on Juno (Linux, headless)**: typecheck, lint, format check, build,
592/592 unit tests, 4 of 4 full e2e runs (159/159 each) and all four perf scripts passed on commit `cefe783` (details below and in
[phase-9](progress/phase-9.md)). **The Key measurements table at the bottom comes from earlier laptop runs; the Juno numbers are in the table
under it** (regression baselines for a headless Linux node, not a user's screen). Phase 10 (native engine mode) is optional and not started.

### Automated checks on Juno (2026-11-09 → 10)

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

**Audit 2026-12-13, round 1: phone play fixes (plan approved 2026-12-13; items 1–5 done, committed and pushed; gate 11 on `75d460e`, 2026-12-14; released as release 8, build `d1923457b33f`, 2026-12-15).** Five problems, each reproduced on a local build of `0b4dd0d` with the sample link at 390x844. Full plan outside the repo: `~/.claude/plans/pasted-content-id-7d5a-plan-o-sorted-frost-of-7d105778-e7c1-4bd7-aab0-fb117b6088a7.md`.
- **Build order and process.** Items in the order 3 → 5 → 4 → 2 → 1. Tests come first. After each item: its checks, the diff, then a stop for the owner's go. Frozen code is not touched: `review-game.ts`, `explain.ts`, `engine-client.ts`, `selectHumanLikeMove`, `hpc/history/`, the preset and the data files.
- **Item 3, eval pill.** With Live evaluation off (the default), the pill shows "–" (title "Live evaluation is off") in the same 4.9rem slot. Today it shows the bot's own search score (`play-controller.ts:1326-1329`) and the takeback snapshot (`:1393`). The score is still kept internally, for takeback and the draw-offer rule. Files: `play-controller.ts` (`renderEvalBadge()`); new `tests/e2e/play-eval-off.spec.ts`.
  - Edited assertion `phase3.spec.ts:98`: old `toHaveText('+0.00')`, new `toHaveText('–')`. Legacy Bug #6 with Live evaluation on is covered by the new spec, which calls `takeback()` and reads the pill in the same evaluate.
  - Edited test `phase11-personal-bots.spec.ts:73-89` (decided 2026-12-13): Live evaluation stays off.
    - A new read-only getter, `PlayController.getPlyEvalTexts()` (`plyHistory.map((s) => s.evalText)`, a new array), shows that a book move stores no score of its own.
    - Old: `const evalBefore = await evalBadge.textContent();` at :74, and `await expect(evalBadge).toHaveText(evalBefore ?? '');` at :82 and :89.
    - New: `await expect(evalBadge).toHaveText('–');` at the start; after the first book reply `expect(await plyEvals(page)).toEqual(['+0.00', '+0.00']);` plus the "–" check; after the second `expect(await plyEvals(page)).toEqual(['+0.00', '+0.00', '+0.00', '+0.00']);` plus the "–" check.
    - `plyEvals` is a spec-local helper that calls the getter. The rest of the test is unchanged.
  - **Result (2026-12-13, laptop on AC; committed, not pushed).** As planned. `renderEvalBadge()` is the only writer of the pill (constructor, `setEvalImmediate`, the live-eval rAF, `setInfiniteAnalysis` both ways); `latestEvalText`, `latestEvalWhiteCp` and the snapshots are unchanged. `getPlyEvalTexts()` added. The edited assertions are exactly as above (now at phase3 :98; personal-bots :43 helper, :76, :85-86, :93-94).
    - Tests first: on the old pill code (with the getter only) the new spec's two off-tests, `phase3:5` and `phase11-personal-bots:64` failed on the pill ("+0.00" / a score instead of "–"); the on-takeback test passed, as it should.
    - Checks: typecheck, lint, format:check, build clean; unit 1,516 passed, 1 skipped.
    - E2E, viewport set by a scratch config (not in the repo; `phase3` and most of `phase6b-play` set 1440x900 themselves, so they ran at that size): `play-eval-off` (6 tests: 3 × 390x844 and 375x667), `phase3` (3), `phase11-personal-bots` (12): 21 of 21 on chromium and on webkit-iphone (`--workers=1`), each at 390x844 and 375x667. With `phase6b-play` added: chromium 28 of 28 at both sizes; webkit-iphone 25 of 28 at both sizes in the first run: 2 were a race in the new spec (it compared `getLatestEvalText()` with the pill while live analysis kept updating; the comparison was removed, the format check `toHaveText(SCORE)` stays), and `phase6b-play.spec.ts:68` timed out at 60 s, the known laptop-WebKit issue (Known issues), which passed with `--timeout=150000` at both sizes (1.4 m).
    - Readers of the pill, `getLatestEvalText` and `evalText` in tests/ and scripts/: the three specs above; `scripts/perf-drag.mjs` turns Live evaluation on in Play (named, not run); `scripts/check-hosted.mjs` reads the Review board's `eval-bar`, not the pill.
    - With Live evaluation off, after an out-of-book bot move, Play › Analysis shows only the switch and its note: no score, eval bar or engine line in the game view (Chrome and WebKit iPhone, 390x844 and 375x667), while the bot's score is still kept internally. The pill keeps its box (78 × 24 px) off and on.
- **Item 5, resign confirm.** The ⋯ menu's Resign item opens an inline `role="alertdialog"` (`resign-confirm`, reusing `.wc-confirm-end`) in place of the action row. It reads "Resign this game?" with Keep playing (focused) and Resign. Esc means Keep playing. The clock keeps running. The dialog is hidden if the game ends while it is open. `controller.resign()` stays immediate, since 8 specs and 3 perf scripts call it. New `tests/e2e/phone-resign-confirm.spec.ts`.
  - Edited test `phase6b-play.spec.ts:163-165`: two lines added between the `btn-resign` click and the "White resigned" check: `await expect(page.getByTestId('resign-confirm')).toBeVisible();` and `await page.getByTestId('btn-resign-confirm').click();`. The assertions at :147, :165, :166 and :167 are unchanged.
  - **Result (2026-12-13, laptop on AC; committed, not pushed).** As planned. The menu's Resign calls `requestResign()`; `resign()` is unchanged and immediate. `updateControlsDisabledState()` shows the confirm or the action row (a game over closes the confirm, so mate, flag, draw and resign all hide it); `startNewGame()` closes it too. Its Escape stops there, so the board's own Escape (premoves, selection) does not also run.
    - Addition to the plan (kept, owner's decision 2026-12-13): when the game ends with focus inside the confirm (Resign pressed, or a flag while it is open), focus moves to "Review this game" (`preventScroll`) rather than falling to the page. Both cases are asserted. The Resign button's own handler moves it too, because WebKit does not focus a tapped button: the tap had already taken focus out of the confirm, so the check in `updateControlsDisabledState()` did not see it (the first webkit-iphone run failed the Resign test at both sizes on this).
    - **Fit (item 2 needs no extra budget):** the confirm is the same `.wc-panel-foot` box as the action row (`.wc-confirm-end` plus a new `.wc-confirm-bar`: the foot's padding and top border, one row, buttons 2.9rem). Measured on chromium and webkit-iphone: 69.77 px tall at both 375x667 and 390x844, the same as `play-actions`, at the same page position (y 755.6 and 770.6), width 357 / 372 px; Keep playing 110.9 × 46.4 px, Resign 68.6 × 46.4 px; "Resign this game?" on one line (133 / 148 px wide).
    - Tests first: on the old code all 8 tests of the new spec and `phase6b-play:125` failed at `resign-confirm` (not found), on chromium and webkit-iphone.
    - Checks: typecheck, lint, format:check, build clean; unit 1,516 passed, 1 skipped.
    - E2E (`--workers=1`): `phone-resign-confirm` (8: 4 × 390x844 and 375x667, set in the spec), `phase6b-play`, `phase6b-shell`, and the specs that use `btn-resign` or `play-menu` (`phase6b-review`, `phase11-review-pages`, `phase11-student-classes`): chromium 74 of 74; webkit-iphone 71 of 74 in the first run: the 2 Resign focus failures above, fixed, after which the new spec passed 8 of 8 on webkit-iphone and, with `phase6b-play:125`, 9 of 9 on chromium; and `phase6b-play.spec.ts:68` timing out at 60 s (the known laptop-WebKit issue). Rerun of `phase6b-play` on webkit-iphone with `--timeout=150000`: 6 of 7 passed, `:68` timed out even at 150 s (stuck in Playwright's "stable" wait on `btn-new-game-end`, which this item does not touch); alone it passed in 1.9 min, and alone on HEAD (`477a47c`, changes stashed) in 1.7 min, so it is the same slow test, not this change. `phase6b-shell`, `phase6b-review`, `phase11-review-pages` and `phase11-student-classes` ran before the focus fix (it changes only the Resign button's handler, which none of them press).
- **Item 4, premove cancel.** A tap (any pointer type, owner's decision) on a square holding none of my pieces, when it is not a premove target, clears the queue.
  - Exception: with a full queue, a tap on the selected piece's target by geometry is a refused add and keeps the queue. Without it `phase3-premoves.spec.ts:419-436` (max premoves 1) would fail.
  - Tapping my own piece still selects it.
  - A status chip reads "Premove queued · Cancel" (or "N premoves queued · Cancel"); the button is at least 44 px. The renderer gets a new `onPremovesChange` option.
  - **The chip never hides "Thinking…":** at 375 px either the chip sits beside the banner, or it reads "Thinking… · Cancel premove" while the bot thinks. Both are measured, one is picked, and the choice and the widths are recorded here.
  - Files: `src/render/board-renderer.ts`, `play-controller.ts`, `main.css`; new `tests/e2e/phone-premove-cancel.spec.ts`.
  - **Result (2026-12-13, laptop on AC).** As planned, with the chip text the owner chose after the measurement below.
    - **The tap rule** (`handlePointerDown`'s fall-through): a tap or click on an empty or opponent square that is not a target clears the queue and the selection; own pieces select as before (the queue stays); the selected piece tapped again deselects; a drag never clears (its press is on my piece); the full-queue exception is `isRefusedPremoveTap` (geometry targets of the selected piece when the queue is at its maximum). Right-click, Escape and the keyboard path are unchanged.
    - **`onPremovesChange(count)`** is called from `refreshPremoveDisplay` (add, clear, `setPremove`, `setMaxPremoves`) and at the end of `setPosition` (the played head), only when the length changed. The controller's handler only writes.
    - **A or B (measured on chromium and webkit-iphone, both the same):** the header's content box is 302.4 px at 375 and 317.4 px at 390, with gaps of 10.4 px and the 78.4 px pill. "Thinking…" needs 76 px. Beside a "Premove queued · Cancel" chip (174.3 px) it got 28.7 px at 375 and 43.7 px at 390; beside "2 premoves queued · Cancel" (190.7 px) 12.3 / 27.3 px; beside "10 …" (195.9 px) 7.2 / 22.2 px. A does not fit, so B.
    - **Decision (owner, 2026-12-13): B with the count in the button.** Premoves can only be queued while the bot is to move, so with B as written the counted texts would almost never show. While the bot is to move the chip takes the banner's place: "Thinking… · Cancel premove" (1) or "Thinking… · Cancel N" (2 and up; the button's name is "Cancel N premoves", so the owner's count is still there for screen readers). When the bot is not to move (rare: a failed bot search), it sits beside the banner as "Premove queued · Cancel" / "N premoves queued · Cancel".
    - **Shared component** `src/ui/components/status-chip.ts` (`StatusChip`: text, separator, button; `setText`, `setButton`, `setPlacement('beside' | 'replace')`, `setVisible`; each writes only on a change). In `replace` the banner is clipped out of view by a `:has()` rule and stays a live region (`role="status"`, still announced). The chip's text is `aria-hidden`; the button's name says what it cancels.
    - **One write in the bot's frame:** the chip's mode follows "the bot is to move", which is already true when the played premove reports the new count. So n→n−1 writes the button's text and its aria-label (two writes, owner-approved; neither reads layout), and n→0 only the chip's `hidden` attribute (the banner returns with it through the `:has()` rule).
    - **Label widths (owner's rule: at least 8 px free at 375 and 390, no smaller font; chip padding as designed, 0.6rem / 0.7rem; chromium and webkit-iphone the same, `system-ui`, so a real iPhone's SF Pro is not measured):** room beside the chip is the pill's left edge less the 10.4 px gap less the chip's right edge, from 213.6 px at 375 and 228.6 px at 390. 1: 191.6 px, 21.8 / 36.9 px free. 2-9: 147.1-147.6 px, 65.8-66.3 / 80.8-81.3 px free. 10-20: 150.6-154.5 px, 58.9-62.8 / 73.9-77.9 px free. Every count passes; the smallest margin is 1 queued at 375 (21.8 px). "Thinking… · Cancel N premoves" for 2-9 had left only 5.4-5.9 px at 375, so the owner chose "Cancel N" from 2 up. The spec checks all 20 counts at both sizes and writes the widths to a "chip widths" annotation.
    - **Header height:** Play's status header now has a fixed min-height of 2.75rem plus 0.15rem padding, 50.8 px at every width (it was 45.2 px), with or without the chip. Its vertical padding went from 0.6rem to 0.15rem: with the old padding the fixed height was 65.2 px (20 px more), now it costs 5.6 px.
    - **Tests first:** on the old code, 25 of 28 runs of the new spec failed, at the chip (not found) or the queue not clearing. The right-click/Escape test passed, as it should (unchanged behaviour); the two mouse tests are skipped on webkit-iphone.
    - **Checks:** typecheck, lint, format:check, build clean; unit 1,516 passed, 1 skipped (`premove-queue`, `phase3-board` included).
    - **E2E (`--workers=1`):** `phone-premove-cancel` (14 tests: 6 touch tests × 390x844 and 375x667, plus 2 mouse tests at 1440x900), `phase3-premoves`, `phase3`, `phase11-iphone`, `phase11-drag-accuracy`, `phase11-overlays`. Chromium 55 passed, 1 skipped. Webkit-iphone 53 passed, 2 skipped, 1 failed: `phase3-premoves.spec.ts:337`, a laptop flake that is already on HEAD (see Known issues).
    - **Wider e2e, because the header's height changed at every width:** `phase11-personal-bots`, `phase6b-play`, `phone-resign-confirm`, `play-eval-off`, `phase6b-shell`, `phase6b-screens`, `phase6b-board-feel`, `phase11-student-classes`, `phase8-a11y`, `phase4-navigation`, `phase6b-review`: chromium 105 of 105. The phone ones plus `phase6b-play` on webkit-iphone, with `--timeout=150000`: 80 of 80.
    - **Perf (laptop, `perf:drag`, quiet, on AC; not a gate):** final code, 2 full runs: S1 drag p95 16.75 / 16.76 ms, 0 dropped; premove burst queued 3, sameFrameExecutions 3, p95 16.86 / 16.82 ms, 1 / 0 dropped, 0 long tasks; S2 drag p95 16.75 / 16.71 ms (4 / 1 dropped); sweep p95 16.82 / 16.82 ms, 0 dropped; budget passed both times.
      - Play scenario, 3 runs each, HEAD against this item (the earlier header padding): burst dropped 0 / 2 / 2 on HEAD and 2 / 1 / 1 here, p95 16.80–16.83 against 16.77–16.90 ms. The burst's layout time per frame was 0.28–0.34 ms against 0.39–0.43 ms: the chip's own style and layout in the rendering step. Nothing in the handler reads layout.
    - **Screenshots** (looked at): `test-results/phone-premove-cancel-screens/`, chip with 2 and with 20 premoves while the bot thinks, and after Cancel, at 390x844 and 375x667 on both projects, plus 1440x900 on chromium.
- **Item 2, phone layout.** Scroll to the top when a game starts or is restored, and when switching to Play (`setMode`). Up to 760 px:
  - Play and its confirm stick above the bottom nav (`position: sticky`; `.wc-panel-inner` loses `overflow: hidden` up to 960 px).
  - The board column is capped by viewport height (`100dvh` minus the fixed rows). There is no change at 844 tall.
  - matchMedia moves the action row, game-over row and resign confirm to just after the status line, and the tabs follow below. This mirrors the Review panel's node moves; there is no CSS `order`.
  - The status header has a fixed min-height.
  - Widths of 761–960 px are not changed.
  - New `tests/e2e/phone-play-layout.spec.ts`, at 390x844 and 375x667.
  - **Risk:** webkit-iphone's default viewport is 390x664, so its tests get a board of about 340 px instead of 374.
  - **Result (2026-12-13, laptop on AC; committed, not pushed).** Files: new `src/ui/phone-layout.ts` (the 760 px query, `scrollPageToTopOnPhone()`), `play-controller.ts` (`placeActionRows()` and its matchMedia listener; the scroll at the end of `startNewGame()`), `app.ts` (`setMode('play')` scrolls, only when the mode changes), `main.css` (one phone block), new `tests/e2e/phone-play-layout.spec.ts`. No existing assertion edited.
    - **Deviations from the entry above (owner's instruction for this item, 2026-12-13):** the rows go right after my player bar (in the board column, as Review's transport row), not after the status line; the scroll to the top runs only up to 760 px; `overflow` changes only on Play's panel and only up to 760 px, to `clip` (with `visible` before it for browsers without clip), not to visible up to 960 px.
    - **`.wc-panel-inner`'s `overflow: hidden`, checked:** up to 960 px the inner is `position: static` and as tall as its content, so `hidden` did three things: it rounded the children's corners to the panel's, clipped focus rings and shadows at the panel's edge, and made the inner a scroll container, which is what stops `sticky`. `clip` keeps the first two and drops the third. Review's shell and the trainers' panels keep `hidden`.
    - **The fit at 375x667 needed room taken elsewhere** (otherwise the board would have been about 266 px, 31 px squares). Up to 760 px, on Play only (setup and game alike, so nothing jumps): player bars 2.6rem (41.6 px, were 50.6), board-column gaps 0.3rem (were 0.4), board frame padding 0.2rem (was 0.3); in a game the grid gap and the header's top margin are 0.3rem. The rows under my bar are plain 44 px buttons (no foot padding or border; the resign confirm keeps its tint with an inset edge). Cap: `max(18rem, 100dvh − 20.35rem − 5px − safe areas)`; 18rem is the floor for a short landscape screen.
    - **Board measured (chromium and webkit-iphone the same):** 375x667: frame 336.4 px (was 359), square 40.25 px (was 42.67); header bottom 599.4 px against the nav's top at 601.4. 390x844: frame 374 px (unchanged, not capped), square 44.95 px (was 44.55: the thinner frame padding). 390x664 (webkit-iphone's default): frame 333.4 px, square 39.88 px. The setup board is the same size as the game board at each size.
    - **Tests first:** on HEAD 22 of the new spec's 30 runs failed (chromium and webkit-iphone); the 8 that passed are guards (the Moves tab, the 40 px square at 667 and the full-width board at 844 already held). With the change 30 of 30.
    - **Added before the commit (owner, 2026-12-13): the "ends the game" confirm in the sticky foot.** New test, at 390x844 and 375x667: with a game in progress (e2e4 and the bot's reply), ⋯ › New game…, scrolled to the card's end, Play shows the confirm in the foot. Both buttons are measured with `expect.soft` (so one run reports both), then the confirm and both buttons must be fully between the top bar and the nav, then a screenshot; End it and play starts a new game (no moves) at scrollY 0 with bars, status and action row on screen.
      - It first failed on chromium at both sizes: Keep playing and End it and play were 41.6 px tall. That height predates item 2: the existing `.wc-confirm-end-actions .wc-btn { min-height: 2.6rem; }`. Fix, phone block only: `.wc-play-panel .wc-panel-foot-stack .wc-confirm-end-actions .wc-btn { min-height: 2.75rem; }` (44 px); desktop and 761–960 px keep 2.6rem. With it the spec is 17 of 17 on chromium and on webkit-iphone.
    - **Checks:** typecheck, lint, format:check, build clean; unit 1,516 passed, 1 skipped. Typecheck, lint, format:check and build rerun clean after the 44 px fix.
    - **E2E (`--workers=1`):** chromium: the new spec plus `phase11-student-classes`, `phase11-personal-bots`, `phase6b-shell`, `phase6b-board-feel`, `phase6b-screens`, `phase6b-play`, `phase11-iphone`, `phase11-drag-accuracy`, `phase11-overlays`, `phone-premove-cancel`, `phone-resign-confirm`, `play-eval-off`: 151 passed, 1 skipped. Webkit-iphone (`--timeout=150000`): the new spec 30 of 30 on its own; the full list stopped after 92 tests (all passed: drag-accuracy, iphone, overlays, personal-bots, student-classes, board-feel, `phase6b-play:27`) when Claude Code stopped the run for low memory on the laptop. After the 44 px fix, with Chrome, Edge and WhatsApp closed (5.0 GB free, on AC), one spec at a time on webkit-iphone (`--timeout=150000`): the new spec 17 of 17, `phase6b-play` 7 of 7 (2.4 min), `phase6b-screens` 4 of 4, `phase6b-shell` 7 of 7, `phone-premove-cancel` 12 passed and 2 skipped (the mouse tests), `phone-resign-confirm` 8 of 8, `play-eval-off` 6 of 6.
    - **`phase6b-play.spec.ts:68`** (runs at 1440x900, so the phone CSS does not apply to it): HEAD chromium 2.8 s, webkit-iphone 58.7 s; with the change chromium 2.1 s, webkit-iphone 54.4 s.
    - **Screenshots** (looked at): `test-results/phone-play-layout-screens/`, setup, game, premove chip, resign confirm, game over and the "ends the game" confirm (`setup-confirm-end`) at 390x844 and 375x667, chromium and webkit-iphone.
- **Item 1, save and restore the live game.** One localStorage key, `wc.liveGame.v1`. Why:
  - It is synchronous, so a write on `pagehide` or a hidden page finishes before iOS suspends or kills the page.
  - It can be read before the first frame.
  - It stays out of the JSON backup.

  Details:
  - **The record:** moves with per-ply clocks and eval, both clocks charged to the save moment, the bot (name, named bot, class, style, rating), my side, hints left and their log, the takebacks switch, and think time. There is no "takebacks left" count in the app, so the switch is saved. Premoves are not saved.
  - **When it is written:** after every ply, takeback and hint, deferred off the move's frame. Synchronously on `pagehide` and `visibilitychange→hidden`.
  - **Restore:** into the game view, paused, with the "Paused · Resume" chip. My first move or Resume starts the clocks.
  - **Clear:** `startNewGame` (abandon) and a takeback to 0 clear it. A finished game becomes `ended: {pgn}` and is cleared once the library save resolves; at the next open it is delivered again if it was missing.
  - **Opening screen:** with a saved game the app opens on Play unless the URL names a screen (owner's decision).
  - Files: new `src/ui/live-game.ts` and `tests/unit/live-game.test.ts`; `play-controller.ts`, `app.ts`, `activity.ts`, `pwa.ts`; new `tests/e2e/phone-live-game.spec.ts`; new tests in `phase8-offline.spec.ts` and `phase11-bots-update.spec.ts`.
  - **Build order (plan approved 2026-12-13; plan file `~/.claude/plans/pasted-content-id-e71b-build-splendid-hickey-of-bb08e61b-acdb-4554-b4b3-fa28a12d614b.md`).** (1) `live-game.ts` and its unit tests; (2) controller save (coalesced `setTimeout(0)`; `saveNow()` writes only when something changed or the clock runs), restore, paused state with a "Paused · Resume" `StatusChip`, the hidden-page pause (timed games), clear; (3) `app.ts` landing (`&& !restored`), the ended-record delivery and the lifecycle listeners; (4) `registerBeforeReload` in `activity.ts`, `pwa.ts` and before `checkBotsUpdate`, `isGameRunning()` for both update rules. Tests first: `live-game.test.ts`, a `registerBeforeReload` case in `hosting.test.ts`, `phone-live-game.spec.ts`, one new test each in `phase8-offline` and `phase11-bots-update`. One existing test is edited: `phase11-personal-bots.spec.ts:214-216` (the reload is mid-game, so the restored game is ended through ⋯ › New game… › End it and play).
  - **Owner's additions (2026-12-13):** with a saved game, `/start/sample/` (no hash) lands on Play with the restored game, and a link's first-run history import still running does not take the landing (what the code does is recorded here); a hidden-page pause with a premove queued (hide 3 s, show, Resume: the bot searches again, the premove plays in its frame, the chip shows while the queue exists); the Resume-during-update race is checked from the code, or tested.
  - **Result (2026-12-13, laptop on AC; committed, not pushed).** Built as planned. Files: new `src/ui/live-game.ts`, `tests/unit/live-game.test.ts` (34 tests), `tests/e2e/phone-live-game.spec.ts` (12 tests × 390x844 and 375x667); `play-controller.ts`, `app.ts`, `activity.ts` (`registerBeforeReload`, `runBeforeReload`), `pwa.ts`; one new test each in `phase8-offline.spec.ts` and `phase11-bots-update.spec.ts`, one in `hosting.test.ts`.
    - **Tests first:** on the code before the change, all 24 runs of the new spec, the two new update tests and the new `hosting` case failed, on chromium and on webkit-iphone; `live-game.test.ts` failed at its import (the module was moved aside for that run, since it was written just before its test).
    - **Edited tests (old → new):**
      - `phase11-personal-bots.spec.ts:214-216`, as planned plus one line the plan left out (the ⋯ menu's New game… opens the card; Play then asks to end the game): old `await page.reload(); await expect(board(page).getByTestId('chess-board')).toBeVisible(); await page.getByTestId('btn-new-game').click();` → new `const lineBefore = await mainLine(page); await page.reload(); await expect(…'chess-board').toBeVisible(); expect(await mainLine(page)).toEqual(lineBefore); play-menu → menu-new-game → btn-new-game → btn-new-game-end` (clicks). Assertions after it unchanged.
      - `storage-names.test.ts` (not in the plan): the pinned localStorage keys gain `LIVE_GAME_KEY: 'wc.liveGame.v1'` in both lists, as the test asks for a new key ("it has to be added here … on purpose"). Nothing removed.
    - **Deviations and details:**
      - The "Paused · Resume" chip takes the banner's place (`replace`, the banner stays a live region), like the premove chip while the bot thinks: beside it, "Game restored · your move" would be cut at 375 px. The banner reads "Game restored · your move" / "Game restored · <side> to move" after a restore, "<side> to move" after a hidden-page pause.
      - The game's bot is held with the game (`gameBot`: name and the named bot resolved to the game's class) from `startNewGame` or the restore until the board waits for a new game. Before, the bars and the PGN re-derived the name from the profile at each render; now a profile change during a game (a bots-only update) renames nothing. `setBotRating()` mid-game re-takes it.
      - The hidden-page pause applies to any timed game whose clock runs, also before my first move when the bot plays first (0 plies: nothing is saved, the game pauses).
      - `saveNow()` writes only when something changed or the clock runs, so a tab showing a restored game does not overwrite another tab's newer game on `pagehide`.
      - The app clears an ended record only by its `startedAt` and kind (`ended`), so a takeback after the end (the game goes on, same `startedAt`) is not removed by the library's late clear. An ended record found at start is stored only if `play:<startedAt>` is missing (a stored game is not saved again, which would drop its review).
    - **The link and a running import (owner's addition 1), what the code does:** `/start/sample/` with a saved game opens on Play with the game restored (`startOnStory` and the later `setMode('games')` both skip the Story while `restoringGame`). A history load cut off by the reload is found as `running` → interrupted and goes on by itself in the background (the test holds the request 3 s: the game is on Play, paused, while it waits; 30 games stored; still Play). The landing value still moves from `importing` to `ready`; `seen` is set only when the Story is shown, so the next launch without a game opens the Story.
    - **The Resume race (owner's addition 3), from the code:** `applyUpdate()` runs `runBeforeReload()` (the synchronous `saveNow()`) before `SKIP_WAITING`; the reload waits for `controllerchange` (asynchronous). A Resume or a move in between marks the game dirty and schedules a save (`setTimeout(0)`); and the reload's `pagehide` calls `saveNow()`, which writes because the game is dirty or its clock runs. So the move is kept and the game comes back paused on the new build. The decision to update is not taken again once `applyUpdate` began; a Resume before it (while the 2 s quiet timer waits) makes the game running, and `announceUpdate` then shows the banner instead. No extra test.
    - **Known behaviour (owner, 2026-12-13):** a paused restored game lets an update apply by itself right after the app opens: the page reloads and the game comes back paused. Two tabs that both play write the same key; the last write wins. The active side's clock keeps its highlight while paused (it shows whose move it is).
    - **Checks:** typecheck, lint, format:check, build clean; unit 1,551 passed, 1 skipped.
    - **E2E (`--workers=1`, one spec at a time; webkit-iphone with `--timeout=150000`):** `phone-live-game` 24 of 24 on chromium and on webkit-iphone. Specs that reload during or right after a game, and those on the same paths: `phase8-offline` (5), `phase11-bots-update` (4), `phase11-personal-bots` (12), `play-eval-off` (6), `phase11-story` (34), `phase6b-shell` (7), `phase3` (3), `phase3-premoves` (6), `phase9` (4), `phase6b-play` (7), `phone-play-layout` (17), `phone-premove-cancel` (14; 2 mouse tests skipped on webkit-iphone), `phone-resign-confirm` (8): all passed on chromium and on webkit-iphone.
    - **Perf (laptop, AC, 4.4 GB free; the owner's Chrome was open, so not a quiet machine):**
      - `perf:drag`: passed; S1 drag p95 16.78 ms, 0 dropped; premove burst queued 3, sameFrameExecutions 3, p95 16.92 ms, 1 dropped; S2 drag 16.74 ms (1 dropped); sweep 16.85 ms (0); 0 long tasks; start-up 267.59 ms; floor p95 16.9 ms.
      - `perf:memory`: passed; 10 KB per game, heap +0.42 MB over 50 games, listeners flat, workers 2.
      - `perf:tasks`, first pass (Chrome open): 4 runs with this item, 1 clean (run 1: Review open 55 ms, Review Quick review 63 ms; run 2: play flow 52 ms, the first `pointerdown` on the board, 8 ms of script, and the HARD pick window 90 ms, no script; run 3: the HARD pick window 104 ms, no script); HEAD 1 run, clean. Not conclusive, so rerun alternating.
      - `perf:tasks`, alternating A/B (owner, 2026-12-13; AC, Edge and WhatsApp closed, Chrome open with one idle window, 0 CPU s over 10 s; 4.8 GB free; each side rebuilt before its run; HEAD = `94af220` with the changes stashed):

        | Run | Tasks of 50 ms or more (flow) | pick / restore (HARD) | afterRestore (NOTE) |
        | --- | --- | --- | --- |
        | HEAD 1 | play: a game against the bot 52 ms; review: Quick review 63 ms | 0 / 0 | 75 ms |
        | change 1 | none | 0 / 0 | 67 ms |
        | HEAD 2 | settings: choose a 16.0 MB backup file (HARD) 78 ms | 78 / 0 | 87 ms |
        | change 2 | none | 0 / 0 | 66 ms |
        | HEAD 3 | review: open the Review screen 58 ms; games: open the list 56 ms | 0 / 0 | 74 ms |
        | change 3 | none | 0 / 0 | 72 ms |

        HEAD failed all 3 runs, the change passed all 3: the item adds no task of 50 ms or more. The long tasks of the first pass (play, Review, the pick window) all show on HEAD too, so they are this laptop's noise, not the item; the page-load note (52-77 ms) is browser start-up and is not counted.
    - **Screenshots** (looked at): `test-results/phone-live-game-screens/`, the restored game and the hidden-page pause at 390x844 and 375x667, chromium and webkit-iphone.
- **Decision, updates (2026-12-13):** a paused game does not count as in progress for the update rule or for the bots-only update. "Paused" means restored and not yet resumed, or paused on a hidden page.
  - `isGameRunning()` replaces `isGameInProgress()` in `registerActivity('game')` and `isBusy`.
  - The synchronous save runs before the update: `registerBeforeReload` in `activity.ts`, called by `applyUpdate()` and before `checkBotsUpdate`.
  - A running game still holds back both. The `phase8-offline.spec.ts:295` test is unchanged. For the bots-only update with a running game, the existing unit tests with `isBusy: true` are enough; there is no e2e test.
  - A game whose last save failed counts as running.
  - A restored game keeps its own bot until it ends, so a bots-only update does not rename or re-rate it.
- **Decision, a free pause against the bot (2026-12-13):** a timed game pauses on `visibilitychange→hidden`, after the synchronous save. The bot's search is cancelled and runs after Resume. On return the game shows "Paused · Resume". Untimed games are unchanged. Test: hidden 5 s, then visible; both clocks unchanged, the chip shown, Resume starts the clock.
- **Gate (decided 2026-12-13):** Juno ends 2026-12-18. If the round cannot be gated by 2026-12-17, items 3, 5, 4 and 2 ship as one release, and item 1 (with the pause and the update change) waits for a later gate.
- **Archiving:** this file is over its length limit. Moving older entries to `docs/progress/` is a separate docs-only commit at the end of the round.
- **Risks:**
  - perf budgets: the premove frame, and the save off the frame. `perf:drag`, `perf:tasks` and `perf:memory` are run for the round.
  - two tabs playing at once: the last write wins (a known limit).
  - existing tests that reload mid-game: checked before writing item 1.
  - existing premove and layout tests, named in the plan.
- **Gate 10 on `4e21830` (2026-12-13, jobs 581389–581395; the code of `bc98613` plus the archive commit): failed on a test, not the app.** Trust checks passed for all 8 results (commit `4e218304ce`, `repo-changes.txt` empty).
  - **E2E:** `phase11-drag-accuracy.spec.ts:61` failed in all 6 runs (first error `e5 0.1`). Chromium 581390 and 581389: 498 passed, 3 skipped, 1 failed each. Webkit 581392: 471 / 3 / 2 (also `phase5-review.spec.ts:790`, the 150 s test timeout); 581391: 472 / 3 / 1. Webkit-iphone 581430 and 581393: 473 / 2 / 1 each.
  - **Unit 581394:** 1,550 passed, 2 skipped; typecheck, lint, format check and build ok.
  - **Perf 581395 (all four scripts passed):** `perf:drag` p95 16.67 ms in all 4 windows, 0 dropped, 0 long tasks, start-up 240.84 ms; `perf:review` 17.0–17.1 s; `perf:tasks` 0 tasks of 50 ms or more; `perf:memory` 7.1 KB per game, +0.37 MB, reachable DOM +47, listeners +0 (gate 9: 8.6 KB, +0.38 MB).
  - **Cause:** the test plays e2–e3, then reopens the app with `page.goto('/')` before each check. Item 1 restores the saved game on open, so e3 was already taken at the first check that expects no move (`e5 0.1`). The item 1 check of "tests that reload mid-game" missed it: it uses `goto`, not `reload`.
  - **Fix, `75d460e` (tests only, approved):** an init script removes `wc.liveGame.v1` as each load starts. A `removeItem` just before the `goto` is not enough: the page being left saves the game again on `pagehide` when the bot has moved since the last save. The key is written out with a comment naming `LIVE_GAME_KEY`, since importing `src/ui/live-game.ts` into the Playwright runner fails (the JSON import of `data/openings.json`). No assertion changed.
  - **Sweep:** 85 tests open the app more than once; no other spec needs a fresh game. `play-eval-off.spec.ts:85` and `phase8-offline.spec.ts:64` get the restored game back but check nothing it changes, so they stay unchanged (owner's decision). The item 1 tests (`phone-live-game`, `phase8-offline:328`, `phase11-bots-update:302`, `phase11-personal-bots:228`) need the restore.
  - **Laptop (AC, Chrome closed, `--workers=1`):** `phase11-drag-accuracy` 11 of 11 on chromium and 11 of 11 on webkit-iphone; `phase5-review.spec.ts:790` alone on desktop webkit 3 of 3 (45.8–48.5 s).
- **Gate 11 on `75d460e` (2026-12-14, jobs 582672–582677): passed except the known flake `phase8-insights.spec.ts:375`; accepted by the owner.** Trust checks passed for all 7 results (commit `75d460e779`, `repo-changes.txt` empty).
  - **E2E:** chromium 582673 and 582672: 499 passed, 3 skipped, 0 failed each (24–25 min). Webkit 582675 and 582674: 473 / 3 / 0 each (29 min); `phase5-review:790` passed in both. Webkit-iphone 582690: 474 / 2 / 0; 582676: 473 / 2 / 1, `phase8-insights.spec.ts:375` (`toHaveAttribute`, the known flake) (34–36 min). `phase11-drag-accuracy:61` passed in all 6 runs.
  - **Unit 582677:** 1,550 passed, 2 skipped; typecheck, lint, format check and build ok.
  - **Perf:** not rerun; carried from 581395 (gate 10), since `src/` is unchanged (`git diff 4e21830..75d460e` touches only `tests/e2e/phase11-drag-accuracy.spec.ts`).
  - The round was gated before 2026-12-17, so all five items ship together; the fallback (item 1 waits) is not needed.
- **Release 8 (2026-12-15): the five round 1 items.** Build `d1923457b33f`, commit `97811ca` (the code of `75d460e`, gate 11, plus this file), with the local presets.
  - **Preview first:** deployment host `9fb92e07`. Both URLs (`9fb92e07` and the preview alias) served 52 of 52 files identical to `dist/`, and the link files matched production. `check:hosted` passed 30 of 30 on chromium and 31 of 31 on webkit-iphone. The owner checked it on the real iPhone and approved the build.
  - **Production:** deployed 2026-12-15 03:33 UTC (Mon 14 Dec, 21:33 CST) as deployment host `85219446`, replacing release 7 (build `f5ff30169e76`, commit `0b4dd0d`, deployment host `d79df2ce`). **Rollback:** re-promote `d79df2ce`.
  - **Verified on four hosts** (`afterplay.fun`, `rohan.afterplay.fun`, `afterplay-c0x.pages.dev`, `85219446.afterplay-c0x.pages.dev`):
    - 52 of 52 files identical to `dist/` (`_headers` is applied by Pages, not served);
    - the link files matched: preset (4,566,926 bytes, `1072f607`, `botsRevision` 1), history (14,294,139 bytes, `30fa19bc`), puzzles (167,569 bytes, `c460f940`);
    - `check:hosted` on chromium passed 30 of 30 on all four, and the second visit made 0 preset requests.
  - **Custom-domain cache header (fixed in the Cloudflare dashboard, no code change):** the first `check:hosted` on `afterplay.fun` and `rohan.afterplay.fun` passed 29 of 30. "/sw.js is re-checked by browsers" failed with `Cache-Control: max-age=14400`, while pages.dev sent `no-cache` as `dist/_headers` asks.
    - Cause: the `afterplay.fun` zone's Browser Cache TTL (4 hours) replaced the Cache-Control of `.js` files cached at its edge (`cf-cache-status: REVALIDATED`). `/index.html` and `/manifest.webmanifest` were not affected (`DYNAMIC`, `no-cache`). The bytes served were current.
    - Whether release 7 had it is unknown: its record names `check:hosted` "on the production host" only.
    - Fix (owner, 2026-12-15): Browser Cache TTL set to "Respect Existing Headers". After it, on both custom domains: `/sw.js` `no-cache` (`REVALIDATED`); `/index.html` a 308 to `/` with `no-cache` (`DYNAMIC`); `/assets/index-DunuAb69.js` `public, max-age=31536000, immutable` (`HIT`). `check:hosted` passed 30 of 30 on both.
  - **Release check from now on:** `check:hosted` runs on the custom domains (`afterplay.fun`, `rohan.afterplay.fun`) as well, not only on pages.dev.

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

Known flaky e2e tests (a gate counts one of these as a flake when it passes on a rerun; any other failure stops the gate). There was no single list in the repo before release 5; this one gathers the ones named in the gate entries above and in the gate instructions.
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
