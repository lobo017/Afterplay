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

The setup, the jobs and the closing gate on Juno: [phase-9](progress/phase-9.md#automated-checks-on-juno-body-moved-2026-12-15). The Phase 8 follow-ups and the Phase 9 result in short (bulk import, navigation sweep, the `endgame-data` stall, the Phase 9 budgets, the spec audit): [phase-9](progress/phase-9.md#phase-8-follow-ups-and-the-phase-9-result-in-short).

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

**The gate runs on GitHub Actions, trusted from 2026-12-15** (plan approved 2026-12-14; full entry: plan, files, push check, both trials and the decisions in [github-gate](progress/github-gate.md#the-gate-moves-to-github-actions-moved-2026-12-15)). Juno's account ends 2026-12-18; `hpc/` is kept for reference.
- `.github/workflows/gate.yml` (tooling in `scripts/ci/`, procedure in `.claude/skills/github-gate/SKILL.md`): a gate is a `workflow_dispatch` run on the owner's go; e2e chromium, webkit and webkit-iphone ×2 on `ubuntu-24.04` inside `mcr.microsoft.com/playwright:v<pw>-noble`, webkit-iphone ×2 on `macos-26` as advisory, perf report-only; a push to main runs static checks and unit tests only.
- Trial 1 (run 49465056140 on `75d460e`, bare runner) failed on the runner's fonts. **Owner's decision (2026-12-15):** ubuntu e2e and perf in the pinned Playwright image, macOS advisory, wait by polling `gh run view` (`a36ca91`; push check 49474114021 passed).
- **Trial 2 (run 49474123052 on `75d460e`): PASS**, every count as gate 11: unit 1,550 / 2 skipped; chromium 499 / 3 / 0, webkit 473 / 3 / 0, webkit-iphone 474 / 2 / 0 per run (502, 476, 476 tests). Trust and privacy guard clean in all 10 jobs.
- **Deviation from the spec:** SPEC Phase 11's "the WebKit e2e suite passes on Juno" is met by the GitHub gate from now on.

**Audit round 2: Android and real-phone fixes (plan approved 2026-12-15; items 0 to 5 done, 6 done except (a), 7 and 8 to do).** The owner plays on Android (Chrome), where no gate job runs and the app has no back-gesture handling, install prompt, haptics or wake lock; the advisory macOS jobs of both GitHub trials left four findings and one intermittent one (listed in [github-gate](progress/github-gate.md#audit-round-2-findings-as-listed-after-trial-2-moved-2026-12-15)); the owner felt dragging was "a little buggy" on a real iPhone. Full plan outside the repo: `~/.claude/plans/pasted-content-id-c8de-plan-o-stateful-kettle-of-ee1ba80e-b939-4869-b4e4-4580443a3096.md`.
- **Process (as in round 1):** tests first; after each item its checks, the diff, then a stop for the owner's go; one commit per item (`Round 2 item N: …`), pushed under the github-gate skill's push checks. Frozen code is not touched: `review-game.ts`, `explain.ts`, `engine-client.ts`, `selectHumanLikeMove`, `hpc/history/`, the presets and the data files. One gate at the end of the round (`iphone_runner=both`), then a preview with the local presets checked against release 8, the owner's Android and iPhone checks, and release 9.
- **Items, in this order:**
  - 0, docs: this block; the GitHub gate entry moves to [github-gate](progress/github-gate.md), and the Juno checks body and the Phase 8/9 summary to [phase-9](progress/phase-9.md#moved-verbatim-from-progressmd-on-2026-12-15); AGENTS.md waits by polling `gh run view` and names the `fonts-roboto` download.
  - 1, Android in the gate: a `chromium-android` project (Pixel 7, 15 phone specs plus new ones), `tests/e2e/helpers/device.ts` (`isTouchProject`, `phoneSizes`: 412x839 and 360x740 on Android), its two gate jobs (root container only to install `fonts-roboto`, `scripts/ci/fonts-android.conf` makes `system-ui` Roboto), a font guard spec.
  - 2, drag (finding a): the board rect re-measured once per frame during a drag (it goes stale when the board moves with no scroll or resize); a touch drag drops under the finger, the piece still drawn above it (D4); `:166` settles after the resize and measures in the page (D9).
  - 3, Android back gesture: `src/ui/back-stack.ts`; flat tabs, sub-screens and overlays stacked on top, opens and closes serialized; back never ends a game, and on the start screen with a game running the first back shows "press back again to leave" (guard pushed inside the user gesture).
  - 4, Story "Open this game" (finding b): the cascade bug in `main.css` that keeps the intended smaller size from applying.
  - 5, Tab stops on macOS (finding c): proven in the test by a minimal-page probe, then Option+Tab on macOS WebKit only (D7).
  - 6, (a) popup X (finding d): `fitPopup` idempotent, no re-fit on `pointerenter` while open; (b) `phase5b-games:244` leaves out the phone profile's threat search (D8); (c) `phase8-insights.spec.ts:375` (the `games-tab-library` `aria-selected` message), now seen on all engines: find the race and fix the test or the app, so that it leaves the known-flakes list this round; (d) watch `phase3.spec.ts:353` (the human-like delay measured 563 ms against 700 on webkit-iphone, gate run 49559907500): if it recurs, find why the bot answered early.
  - **(e) added by the owner (2026-12-15, after item 4):** `phase11-story-open.spec.ts:500` ("a game that is no longer stored has no button; the next count features another game"; webkit-iphone, 3 of 24 local runs on the laptop, before and after item 4). Find the race between the Story's recount and the check after `deleteGames` (the test's `toHaveCount` of `[data-story-open]` saw 6 for 5, or 1 for 0), and fix the test's wait or the app, as with (c).
  - 7, install on Android: `beforeinstallprompt` captured early, an "Install app" row in About while the browser offers it (also desktop Chrome, D12), a one-time offer on a first-run link; the iPhone guide row only on Apple touch devices.
  - 8, optional vibration (Play only, D13) and keep the screen on during a game, both off by default and shown only where the API exists.
- **Decisions D1–D13 (owner, 2026-12-15): all as recommended.** Among them: a small macOS `probe.yml` for evidence before test changes, each run on the owner's go (D1); trial 2's macOS artifacts may be downloaded (D2); flat tabs (D5); the start-screen back notice (D6); short Android lines in SPEC.md Phase 11 (D11). Three changes added by the owner: the back guard is pushed inside the user gesture, overlay opens and closes are serialized (item 3), and the preview carries the local presets and is checked against release 8.
- **Expected totals per run after the round (estimates; exact numbers from `--list` after item 8):** chromium about 527, webkit and webkit-iphone about 501 each, chromium-android about 191.
- **Risks:** `system-ui` may not follow the fontconfig alias in headless Chromium (the font guard fails the job if so); emulation is not Android (Chrome's history intervention skips entries pushed without a user gesture, and `page.goBack()` does not model it, so the owner's phone check covers it); the per-frame rect read adds one layout read per drag frame (`perf:drag` compared, report-only).
- **Item 1 log, Android in the gate (2026-12-15).**
  - **Tests first:** five new tests in `tests/unit/ci-gate.test.ts` failed before the change (the chromium-android jobs; none for a commit whose config does not name the project; root only for Android; the workflow's Roboto step; the fontconfig file) and pass after it (28 of 28). The font guard `tests/e2e/android-fonts.spec.ts` (chromium-android only) checks in the browser that Roboto is installed and that `system-ui`, `sans-serif` and the app font measure as Roboto and not as DejaVu Sans; it skips unless `GATE_FONTS=roboto`, so only the gate can show it running.
  - **Files:** `playwright.config.ts` (project `chromium-android`: Pixel 7 on the plan's spec list; `android-fonts` ignored by the other projects); `scripts/ci/gate-lib.mjs` and `.d.mts` (`ANDROID_PROJECT`, `configHasAndroid`, per-entry `containerOptions` and `fonts`); `scripts/ci/resolve.mjs` (Android only when the tested commit's config names it; `android` output); `.github/workflows/gate.yml` (container options from the matrix; a Roboto step for `fonts == 'roboto'`); `scripts/ci/fonts-android.conf` (new; system setup first, then Roboto `prepend_first` for `system-ui`, `sans-serif`, `sans`); `tests/e2e/helpers/device.ts` (new); the github-gate skill, `README.md`, `known-flakes.json` (`about`).
  - **Existing tests changed (mechanical; nothing weakened on the projects that ran them before):**
    - The 14 `const touch = () => test.info().project.name === 'webkit-iphone'` (and `isTouch`, `touchProject`) became `isTouchProject` (`hasTouch`): the same answer on every earlier project.
    - `phase11-presets`: `isPhoneProject` → `isIphoneProject`. `phase11-iphone`: the install guide branch uses `isIphoneProject`; the engine-profile branches (`:48`, `:72`) use the touch projects, since an Android phone user agent also gets the phone profile (`engine-profile.ts:74`; not in the plan's table); `:185` old `test.skip(!isPhoneProject(), 'real touch input: the iPhone project')`, new `test.skip(!isTouchProject(), 'real touch input: a touch project')`; its last check (`:246`), old `expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain('maximum-scale=1');`, new `const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');` then `if (isIphoneProject()) expect(viewport).toContain('maximum-scale=1');` and `else expect(viewport).not.toContain('maximum-scale');`. Unchanged on webkit-iphone; desktop projects never reach it (the test skips there); the `else` is new and runs only on chromium-android. The app sets the limit only on iOS (`preventIosFocusZoom`, `src/ui/install-guide.ts`), since on Android it would block pinch zoom.
    - `phone-premove-cancel:387`: old `test.skip(isIphone(), 'a desktop mouse: the Chromium project')`, new `test.skip(isTouchProject(), 'a desktop mouse: the desktop projects')`.
    - The five phone specs' `SIZES` became `PHONE_SIZES` slots, sized per project inside each test (`phoneSize(slot)`): 390x844 and 375x667 as before, 412x839 and 360x740 on chromium-android. Titles name both (`390x844 (Android 412x839)`), since a title is fixed before the project is known; `phone-play-layout`'s short-phone test is chosen by slot, not by `height === 667`.
  - **Docs:** the three links in the Juno block moved to `docs/progress/phase-9.md` in item 0 now resolve from that folder (path changes only: `../../hpc/README.md`, `phase-9.md` twice).
  - **Counts (`--list`):** chromium 502, webkit 476, webkit-iphone 476 (unchanged); chromium-android 166 (165 + the font guard).
  - **Local checks (laptop on AC; installed Chrome, Windows fonts, no Roboto):** typecheck, lint, format clean; unit 1,579 passed, 1 skipped; build ok. chromium-android: 161 passed, 3 skipped, 2 failed on the first run; the `maximum-scale` check was fixed in the test (above). The changed specs on chromium and webkit-iphone: 162 passed, 4 skipped, 0 failed.
  - **Open finding:** `phone-premove-cancel.spec.ts:165` at 360x740 on chromium-android: 6.85 px left beside the chip with 1 queued, limit 8 (both local runs, Windows fonts). The app's header is tight at 360 px; not fixed in item 1. The gate (Roboto) shows whether it holds with an Android phone's font. Under Roboto it left 8.2 px (gate run 49542514514); the chip now uses the count form (below).
- **Gate run 49542514514 on `f7004b9` (item 1, `iphone_runner=ubuntu`, 2026-12-15; owner's go): FAIL.** Trust and privacy clean in all 10 jobs (commit `f7004b94fc` tested as requested, repo unchanged, privacy guard ok in checkout, dist and artifacts). Push check 49541867986 before it passed (unit 1,578 / 2 skipped).

  | Job (ubuntu-24.04, playwright:v1.64.1-noble) | Passed / skipped / failed | Test time |
  | --- | --- | --- |
  | unit | 1,578 / 2 / 0 | 49 s |
  | chromium run 1 | 499 / 3 / 0 | 27 min |
  | chromium run 2 | 498 / 3 / 1 | 27 min |
  | webkit run 1 | 473 / 3 / 0 | 41 min |
  | webkit run 2 | 473 / 3 / 0 | 32 min |
  | webkit-iphone run 1 | 474 / 2 / 0 | 39 min |
  | webkit-iphone run 2 | 474 / 2 / 0 | 44 min |
  | chromium-android run 1 | 163 / 2 / 1 | 6 min |
  | chromium-android run 2 | 163 / 2 / 1 | 6 min |

  - **The font guard ran (not skipped) and failed in both Android runs**, on its last check ("the check tells Roboto from the image's default font"). Roboto was installed, and the app font, `system-ui` and `sans-serif` measured as Roboto, but so did `'DejaVu Sans'`, `Roboto, monospace` and `Roboto, serif`: every width was 111.66 px. **Cause:** `fonts-android.conf` matched with `qual="any"`, and fontconfig appends `sans-serif` to every request, so Roboto went first for every family and the run could not show that `system-ui` itself resolves to Roboto. **Fix ("Round 2 item 1: font rule fix"):** the two rules (`system-ui`, `sans-serif`; the `sans` rule is gone) match with `qual="first"`, so a request that names another family first keeps it; the unit test checks that; the guard is unchanged.
  - `phase8-insights.spec.ts:375` failed in chromium run 2 (passed in run 1) with the known `games-tab-library` `aria-selected` message; tagged NEW only because the list had it for webkit and webkit-iphone. Now listed for chromium too (`known-flakes.json`, Known issues) and to be fixed in item 6 (c).
  - The premove chip test at 360x740, which failed on the laptop (Windows fonts), passed in both Android runs, but under the all-Roboto rule; to be read again with the fixed rule.
  - **Perf (report-only; GitHub ubuntu-24.04 runner in playwright:v1.64.1-noble; Juno 581395 for orientation only):** all four completed; drag p95 16.67 ms in all four windows, analysis drag p99 33.33 ms with 4 dropped frames and 0 long tasks (Juno 16.67, 0), main thread 1.34–3.38 ms per frame; start-up 122 ms; review 17.2–18.1 s (Juno 17.0–17.1); 0 tasks of 50 ms or more; memory 3.5 KB per game, +0.17 MB, listeners +0.

- **Gate run 49559907500 on `dab6bdb` (font rule fix, `iphone_runner=ubuntu`, 2026-12-15; owner's go): FAIL.** Trust and privacy clean (commit `dab6bdb199` tested as requested, repo unchanged, privacy guard ok in checkout, dist and artifacts). Push check 49559194413 before it passed (unit 1,578 / 2 skipped).

  | Job (ubuntu-24.04, playwright:v1.64.1-noble) | Passed / skipped / failed | Test time |
  | --- | --- | --- |
  | unit | 1,578 / 2 / 0 | 49 s |
  | chromium run 1 | 499 / 3 / 0 | 25 min |
  | chromium run 2 | 499 / 3 / 0 | 26 min |
  | webkit run 1 | 473 / 3 / 0 | 32 min |
  | webkit run 2 | 473 / 3 / 0 | 33 min |
  | webkit-iphone run 1 | 472 / 2 / 2 | 52 min |
  | webkit-iphone run 2 | 474 / 2 / 0 | 39 min |
  | chromium-android run 1 | 163 / 2 / 1 | 6 min |
  | chromium-android run 2 | 163 / 2 / 1 | 6 min |

  - **The font guard ran and failed in both Android runs** ("system-ui is Roboto"): widths app font and `system-ui` 110.25 px, `sans-serif` 112.95, Roboto 111.66, `'DejaVu Sans'` 100.42. `qual="first"` freed the other families but no generic one reached Roboto. **Cause (owner, measured with `CSS.getPlatformFontsForNode` in Linux Chrome):** on Linux, `system-ui` follows fontconfig's default sans-serif, and CSS `sans-serif` asks fontconfig for Arial (Liberation Sans, 112.95 px). DejaVu Sans is not in the image; its 100.42 px was the serif fallback.
  - webkit-iphone run 1: `phase3-premoves.spec.ts:337` (known flake, passed in run 2) and `phase3.spec.ts:353` (NEW: the human-like delay measured 563 ms against at least 700; passed in run 2; watched in item 6 (d)).
  - Premove chip at 360x740 on chromium-android: 12.0 px free with 1 queued, but in the 110.25 px font, not Roboto. The only reading under real Roboto is gate run 49542514514: "Thinking… · Cancel premove" 190.2 px wide, **8.2 px free** (limit 8).
  - **Perf (report-only; GitHub ubuntu-24.04 runner in playwright:v1.64.1-noble):** `perf:review` ended with exit code 1 (one live round-1 4-thread run had a 54 ms long task); review 17.4–18.6 s (Juno 17.0–17.1); drag p95 16.67 ms, analysis drag p99 33.34 ms with 9 dropped frames, 0 long tasks; start-up 170 ms; 0 tasks of 50 ms or more; memory 6.3 KB per game, +0.26 MB, listeners +0.
- **Fix ("Round 2 item 1: Roboto by name, chip count form", `deafbbf`; owner's rules, 2026-12-15).**
  - `scripts/ci/fonts-android.conf`: the system setup, then aliases `sans-serif` and `system-ui` → prefer Roboto (`binding="strong"`), and Roboto prepended where a request names Arial or Helvetica first (`qual="first"`; real Android maps both to Roboto). The unit test checks exactly these four rules.
  - The font guard checks names, not widths: through CDP (`CSS.getPlatformFontsForNode`) the app font, `system-ui`, `sans-serif` and Roboto must report `familyName` Roboto, and `serif` must not (annotation "font names"). The DejaVu comparison is gone.
  - Premove chip: the count form for every N while the bot thinks. "Thinking… · Cancel 1" (old "Thinking… · Cancel premove"); the button's name "Cancel 1 premove" (old "Cancel premove", also beside the banner); 2 and up unchanged ("Cancel N", name "Cancel N premoves"). Exact texts changed in `phone-premove-cancel.spec.ts` (`:178`, `:185`, `:217-219`, `:325`, `:350`, `:374`: old `'Thinking… · Cancel premove'` / `'Cancel premove'`, new `'Thinking… · Cancel 1'` / `'Cancel 1 premove'`) and `phone-live-game.spec.ts:372` (old `toHaveText('Cancel premove')`, new `toHaveText('Cancel 1')`). The 8 px limit is unchanged.
  - **Widths under Roboto (gate run 49542514514):** at 360x740 "Cancel 2"–"Cancel 9" 147.4 px wide, 51.1 px free; "Cancel 10"–"Cancel 20" 154.7 px, 43.7 px free; at 412x839 103.1 and 95.7 px free. "Cancel 1" measured in gate run 49580403073 (below): 147.4 px wide, 51.1 px free at 360x740. **Local (laptop on AC, Windows fonts):** "Cancel 1" 145.4 px wide, 53.0 px free at 360x740 on chromium-android (old form 6.85 px), 68.0 px at 375x667 and 83.0 px at 390x844 on chromium and webkit-iphone; `phone-premove-cancel` and `phone-live-game` on chromium, webkit-iphone and chromium-android: 110 passed, 4 skipped, 0 failed. Unit 1,579 passed, 1 skipped; typecheck, lint, build ok. The font guard run locally with `GATE_FONTS=roboto` reads names through CDP (no Roboto on Windows, so it fails there, as expected).

- **Gate run 49580403073 on `deafbbf` (`iphone_runner=ubuntu`, 2026-12-15; owner's go): PASS, no failures, no flakes. Item 1 is done.** Trust and privacy clean in all 10 jobs (commit `deafbbfe52` tested as requested, repo unchanged, privacy guard ok in checkout, dist and artifacts). Push check 49579646536 before it passed (unit 1,578 / 2 skipped).

  | Job (ubuntu-24.04, playwright:v1.64.1-noble) | Passed / skipped / failed | Test time |
  | --- | --- | --- |
  | unit | 1,578 / 2 / 0 | 46 s |
  | chromium run 1 | 499 / 3 / 0 | 26 min |
  | chromium run 2 | 499 / 3 / 0 | 25 min |
  | webkit run 1 | 473 / 3 / 0 | 32 min |
  | webkit run 2 | 473 / 3 / 0 | 33 min |
  | webkit-iphone run 1 | 474 / 2 / 0 | 39 min |
  | webkit-iphone run 2 | 474 / 2 / 0 | 39 min |
  | chromium-android run 1 | 164 / 2 / 0 | 6 min |
  | chromium-android run 2 | 164 / 2 / 0 | 6 min |

  - **The font guard ran and passed in both Android runs.** Font names (`CSS.getPlatformFontsForNode`), the same in both: the app font (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) Roboto, `system-ui` Roboto, `sans-serif` Roboto, Roboto Roboto, `serif` Liberation Serif.
  - **Premove chip under Roboto (both runs the same):**

    | Queued | Width | Free at 360x740 | Free at 412x839 |
    | --- | --- | --- | --- |
    | 1 ("Cancel 1") | 147.4 px | 51.1 px (old "Cancel premove": 8.2 px) | 103.1 px |
    | 2–9 | 147.4 px | 51.1 px | 103.1 px |
    | 10–20 | 154.7 px | 43.7 px | 95.7 px |

  - **Perf (report-only; GitHub ubuntu-24.04 runner in playwright:v1.64.1-noble; Juno 581395 for orientation only):** `perf:drag` ended with exit code 1: analysis drag (MultiPV 5, ghosts) p95 / p99 33.33 / 33.34 ms, 15 dropped frames, 0 long tasks (Juno 16.67, 0; 9 dropped in the previous run); the other drag windows p95 16.67 ms, 0 dropped; start-up 135 ms. Review 17.2–18.3 s (Juno 17.0–17.1); 0 tasks of 50 ms or more; memory 8.3 KB per game, +0.36 MB, listeners +0.
- **Item 2 log, drag (started 2026-12-15).**
  - **Evidence first (D2):** trial 2's macOS report artifacts (run 49474123052, `report-e2e-webkit-iphone-macos-1` and `-2`) hold no trace for `phase11-drag-accuracy.spec.ts:166` (`trace: 'on-first-retry'`, `retries: 0`), only the page snapshot (`error-context.md`). They show two failure lines, not one: run 1 failed at `:183` (hover `e3`, expected `e4`; the hover rect `visibility="hidden"`, so the app's drop square was `null`: in its rect the pointer was off the board), run 2 at `:199` (329, expected 37). Neither tells a Playwright box read mid-resize from a stale rect in the app, so that is not enough for D9.
  - **Probe (D1):** `.github/workflows/probe.yml` (workflow_dispatch, `macos-26` only, one spec under `tests/e2e/` plus an optional `--grep`, project `webkit-iphone` or `webkit`, `--repeat-each` 1–20, trace on; read-only token, no secrets; the inputs reach the shell only through the environment; the gate's privacy guard on checkout, dist and artifacts, and the upload only after it passes). `tests/e2e/probe-drag-resize.spec.ts` repeats `:166` step by step and records, at `:176`, `:180`, `:183`, `:198` and `:201`, `scrollY`, `visualViewport` (offsets, `pageTop`, scale), `innerWidth`, the board's client and in-page rect, Playwright's boxes, the renderer's cached rect, the last pointer event the page saw and the square under it, and the hover; every frame from the resize on; in a second variant, the D9 protocol (settle, measure the shift in the page, re-read the box). It asserts nothing about the app. Probe specs are ignored by every project unless `WC_PROBE=1` (`playwright.config.ts`), so gate counts are unchanged. Locally (chromium, webkit-iphone) both variants pass with consistent readings (shift 37 in the page and in Playwright's box). Push check 49598470611 (`e6ac670`) passed. probe.yml and the probe spec stay for later macOS questions (excluded from the gate).
  - **Probe run 49621612999 (owner's go; `e6ac670`, webkit-iphone on macos-26, 10 repeats of each variant, 20 passed).** On macOS WebKit's iPhone emulation the page scrolls itself after `setViewportSize(900x700)`: `scrollY` 0 → 729, held 100–600 ms, then back to 0 in one jump or in steps (729 → 629 → 337 → 45 → 0). The app does not cause it (no smooth-scroll CSS; its only page scroll on Play is for widths up to 760 px); Linux and Windows stay at 0. Classification, owner's classes (a) the app's rect stale with a wrong hover or drop, (b) only Playwright's reads moved, (c) anything else:
    - (a) 0. (b) 14. (c) 6: at the `:183` reading the app's cached rect was still the `scrollY` 729 one (top −574) while the page was at 0, 145 or 437, with no pointer event between, so no hover or drop was wrong (today's variant repeats 0, 2, 4, 5, 9; D9 repeat 2). Whether WebKit sends no scroll event for that scroll, or the read fell between the scroll and its event, the data can't tell.
    - `:199` failed in 20 of 20: in-page shift 37 every time, Playwright's 766 = 729 + 37 (boxes read at `scrollY` 729, then at 0). `:183`: Playwright's and the page's `e4` agree at `:180` (y −285 at `scrollY` 729), the mouse went to client y −220, inside `e4` then but off-screen, and the hover was `e4` in 19 of 20; the 20th (D9 repeat 7, `e5`) moved during the stepped scroll, where a fresh rect at 629 gives `e5` and a stale one `e4`. Trial 2 run 1's hidden hover at `:183` fits the same: the page had scrolled back, so −220 was above the board (inferred; trial 2 kept no values).
    - The plan's D9 settle ("width 900, the box the same in two frames") failed `:199` in 10 of 10: it passes during the 729 plateau.
  - **Owner's decisions (2026-12-15):** the revised D9 (below), a test with the scroll event swallowed, a re-measure on every pointerdown with a tap-to-move test, no second probe.
  - **Tests first (all fail before the fix, pass after; chromium, webkit-iphone, chromium-android):**
    - New in `phase11-drag-accuracy` (all projects): the board moves mid-drag with no scroll or resize event (the layout offset by 37 px; before: `e4 at 0.5` hovered `e3` on chromium and chromium-android, `e4 at 0.1` hovered `e3` on webkit-iphone); the page scrolls 37 px mid-drag with the scroll event swallowed (a window capture listener added by an init script before the app's; before: `e4 at 0.1` hovered `e5` on all three); a touch drag (CDP `Input.dispatchTouchEvent` on chromium-android, touch PointerEvents on webkit-iphone; skipped on the desktop projects) with the finger at 10, 50 and 90 % of `e3` and `e4`, the larger ring (`data-touch="true"`), the piece drawn 0.8 squares above the finger, and a drop on `e3`'s centre landing on `e3` (before: `e3 at 0.1,0.1` hovered `e4` on both).
    - New, all projects: the page scrolls with the scroll event swallowed while nothing is held, then tap `e2`, tap `e4`: the move lands. **It passes before the fix too:** `handlePointerDown` already measured the rect on every press, before computing the square (`board-renderer.ts:1168`), so the owner's addition was already in the code (kept, with its comment updated). Mutation check: with that line removed it failed on all three projects (the tap on `e2` selected nothing); restored.
  - **Fix:**
    - `src/render/board-renderer.ts`: while a piece is held, one animation frame per frame clears the cached rect, so the next pointer move measures the board again (at most one layout read per frame; starts on the press that lifts a piece, stops when the drag ends, cancelled in `destroy`). The scroll, resize and ResizeObserver clears stay. D4: the hover and drop square come from the pointer (`pointerBoardPoint`) for touch too; `heldPiecePoint` (finger minus `touchOffset`) only draws the piece.
    - `src/render/overlay.ts`, `main.css`: during a touch drag the hover is a ring of 1.5 squares centred on the square (`data-touch="true"`, lighter fill); a mouse drag keeps the inset frame.
    - `src/ui/settings-feel-section.ts`, the Touch offset hint: old "How far above your finger a dragged piece is drawn", new "How far above your finger a dragged piece is drawn. It only moves the piece you see: it lands on the square under your finger".
  - **Deviation from the spec (D4, owner's decision):** SPEC Phase 6b's drop rule says "For a touch drag, 'the pointer' is where the piece is drawn"; a touch drag now drops on the square under the finger, and the piece is still drawn `touchOffset` above it. Reason: a finger resting on `e3` dropped on `e4`, the likely cause of the "a little buggy" feel on a real iPhone.
  - **Existing tests changed:**
    - `phase11-drag-accuracy:166` (D9, revised by the owner): old, Playwright's `e3` and `e4` boxes read straight after `setViewportSize`, the shift as Playwright's `e3` box after the style change minus before (`expect(Math.round(e3Moved.y - e3After.y)).toBe(37)`). New: after the resize, wait until the width is 900 and `scrollY` and the board's box have been unchanged for 1 s of frames (cap 5 s); the shift measured inside the page in one `evaluate` (`getBoundingClientRect` before and after the style change, `expect(Math.round(shift)).toBe(37)`); the `e4` box read just before the move at `:182`, the `e3` box just before the move at `:200`. The hover and drop checks are unchanged. The reason is in the test.
    - `phase6b-board-feel` touch test (`:178`): title old "…drops on the square under it; a tap selects", new "…drops on the square under the finger; a tap selects"; old `toHaveAttribute('data-square', 'e4')` and `expect.poll(() => hasPiece(page, 'e4')).toBe(true)`, new `'e3'` and `hasPiece(page, 'e3')`. The drawn position (`translate3d(400%, 420%)`) is unchanged.
  - **Local checks (laptop on AC; installed Chrome, Windows fonts):** typecheck, lint, format clean; unit 1,579 passed, 1 skipped; build ok. `phase11-drag-accuracy`, `phase6b-board-feel`, the five `phone-*` specs, `phase11-iphone` and `phase6b-settings` on chromium, webkit-iphone and chromium-android (`--workers=1`): 274 passed, 6 skipped, 2 failed. The new touch test read the piece 1.005 squares above the finger once on chromium-android: Chrome had not yet delivered the last touch move when it read (an earlier step was already in `e3`, 0.2 squares higher); the check now polls (20 of 20 after, both touch projects). `phone-resign-confirm:160` ("a flag while it is open hides it", taps only, no drag) hit the 60 s test limit once on webkit-iphone with the flag shown; it passed 6 of 6 when run again; not changed, watched in the gate. After the poll change: drag and board-feel 64 passed, 1 skipped on the three projects; 24 passed, 1 skipped on webkit.
  - **Counts (`--list`):** chromium 506, webkit 480, webkit-iphone 480, chromium-android 170 (+4 each).
  - **Screenshots** of a touch drag (finger on `e3`) at 360x740 on chromium-android and 375x667 on webkit-iphone, looked at: the pawn drawn about 0.8 squares above the finger, the ring centred on `e3` around the finger, hover `e3`.
  - **Perf:** the per-frame read adds one layout read per drag frame; `perf:drag` is compared in the end-of-round gate (report-only).
- **Item 3 log, Android back gesture (2026-12-15).**
  - **Tests first:** `tests/unit/back-stack.test.ts` (23 tests at first, 28 at the end; a fake history whose `go()` moves in a later task and only then sends `popstate`, entries before the app's own belong to another page) could not load before the change (no module). `tests/e2e/back-gesture.spec.ts` (the plan's 12 cases, on all four projects) failed 36 of 36 on chromium, webkit-iphone and chromium-android before the change (built without `tsc`, which the new test files fail until the module exists).
  - **Files:** `src/ui/back-stack.ts` (new: `BackStack`, `LayerSlot`, `openLayer`, `initBackStack`); `src/ui/components/sheet.ts` and `menu.ts` (4 sheets, 7 menus); one `LayerSlot` each in `review/review-panel.ts` (the tooltips, one entry for either), `ui/play-controller.ts` (resign confirm, "End your current game?", the New game card over a running game), `library/games-list.ts` (delete confirm, paste panel), `ui/settings-data-section.ts` (restore confirm), `render/board-renderer.ts` (promotion picker, confirm-move bar), `analysis/analysis-controller.ts` (position editor), `ui/notice.ts` (link notice; plus `mountBackNotice`); `src/app.ts`; `main.css` (`.wc-back-notice`); SPEC.md Phase 6b's touch drop rule (D4, item 2).
  - **How it works:** each history entry's `state` names the levels open on it (`keys`, id and generation, "settings-sheet#2") and the page load (`s`). Back lands on an entry, and the levels above it close, top first, each by its own close function (the one Escape, the X or Keep playing uses). A close from the UI marks its level closed at once and pops its own entry with `history.go()`; one queue holds every history step, and while a pop is on its way later pushes and replaces wait for its `popstate` (watchdog 750 ms). A pop's own `popstate` closes nothing. An entry whose keys the app no longer has open (forward onto a closed overlay, an entry left by a lost pop, an earlier load of the page) is skipped with `go()`.
  - **Screens:** the start screen is the entry the app opened on; tabs are flat (`setMode(…, 'tab')`: one entry above the start, replaced from tab to tab, popped when the start tab is tapped); internal `setMode` calls are sub-screens (an entry on top whose back restores the screen before: a game opened from the Library, Story or Insights; Review from Play; Games from a trainer's link); Play is always a tab. A Train session is one entry over the hub (or over Games › Insights). Screens write their `#hash`; start-up, back itself and a #link the browser added write nothing (`'none'`). A typed or set `#link` (a `popstate` with no state of the app's) is reported by the stack to the app (`onLink`), which shows its screen; it becomes a level of its own, so back returns to where the app was. This replaces the app's `hashchange` listener.
  - **The guard:** `PlayController` gets `onUserStartsRunning`, called only inside the input handlers that make the game run: the board's move handler when the move starts the game or ends a pause (pointer, key, the promotion picker's or the confirm bar's button), the Resume tap, and Play or "End it and play" when the bot moves first. The app pushes the guard then, if the screen is the start screen and nothing but a former guard is above it. `onRunningStops` (game end, pause on a hidden page, takeback to the start, a new game) lets the app remove the guard when `isGameRunning()` is false: its entry is replaced (kind `filler`), never navigated; a guard under an overlay is marked at once and its entry rewritten when it is current again. A tab replaces the guard's entry (leaving Play removes it). The first back shows "Your game is saved · press back again to leave" (saved at once; not an overlay, gone after 4 s); the second leaves.
  - **Pushed inside the gesture:** Library rows, Story's "Open this game" and Insights push Review's entry before reading the game (`openLibraryGame` takes the read as a function); "Start training" pushes the session's entry before its plan is read.
  - **Deviations from the plan (with reasons):**
    - Nested overlays each keep an entry (the restore confirm inside Settings: back closes the confirm, then Settings), where the plan said a second overlay replaces the entry: back should close the top one only. An overlay closed and another opened in its place still end with one entry (case 11).
    - Watchdog 750 ms, not "a few frames": a `popstate` that arrives after the watchdog would be taken for the user's back and close the wrong overlay, which is worse than a wait that only delays an entry (the overlay itself shows at once).
    - Forward onto any entry the app no longer has open is skipped, screens included (the plan named overlays): a screen is not rebuilt from an entry.
    - A tab tapped while an overlay is open drops the overlay's entry and leaves the overlay as it is (as before: a confirm or the editor left open is still there on return; menus and tooltips have closed on the tap).
    - After a reload, the previous load's entries are skipped past: back on the reloaded start screen leaves.
    - The guard exists only when Play is the start screen (the gesture is on Play): when the app opened elsewhere, back from Play goes to that screen anyway.
    - `history.scrollRestoration = 'manual'` (not in the plan; see "Scroll found by an existing test" below).
    - Links are taken in from `popstate` by the stack, not by the app's `hashchange` listener (see "A race" below).
  - **A race found by an existing test:** `phase11-story.spec.ts:324` (unchanged) failed on webkit-iphone, about 1 run in 6: the Play tab tapped (the app's own `go(-1)` starts) and `location.hash = '#story'` set at once. The browser adds the link's entry before the pop moves, so the pop lands away from it, and where differs: Chrome counts `go(-1)` from the link's entry (onto the old tab entry), WebKit fixes the target when `go()` is called (the start entry, the link two entries forward). The page's `hashchange` then saw a state of the app's and was ignored, leaving Play. A first fix (consume only the stack's own states) and a second (step back onto the link with `go(-delta)`) each passed the unit tests but not WebKit; the probe's event logs showed the two engines' orders. Fix: links are taken in by the stack itself from their `popstate`; one that comes while the app's pop is on its way waits for it and is then pushed as a new entry with the link's URL (dropping the entries the browser left forward). Unit tests for both engines' orders (the fake history has a WebKit mode), which failed before the fix; the story test then passed 16 of 16 on webkit-iphone and on chromium.
  - **Scroll found by an existing test:** `phone-play-layout.spec.ts:247` (unchanged) failed on all three projects: with the browser restoring scroll, tapping Play from Games (a pop to the start entry) put back the scroll Play was left at, after the app had shown Play from the top. `history.scrollRestoration = 'manual'`; a sub-screen's entry keeps the page's scroll and back puts it back (the Library's place, case 4); Play keeps its rule (the top on a phone). A reload no longer brings the page's scroll back.
  - **The notice:** the update banner's look, centred, no buttons, and opaque (the panel colour at full strength): over Play at 375 px the banner's 86% panel let "White to move" show through.
  - **Not covered by `page.goBack()` (the owner's Android check):** Chrome's history intervention. Entries pushed without a gesture are the welcome sheet, the install guide and the link notice at start-up, and the restore confirm (after the file check): Chrome may skip the entry under them on back.
  - **Existing tests changed:** none.
- **Item 3 results (local, laptop on AC, 2026-12-15):**
  - typecheck, lint, format:check, build: pass. Unit: 112 files, 1,607 passed, 1 skipped (28 new in `back-stack.test.ts`).
  - `back-gesture.spec.ts`: 48 of 48 on chromium, webkit, webkit-iphone and chromium-android.
  - back-gesture, phase6b-shell, phase11-story, phase11-review-pages, phone-live-game and the phone-* specs (play-layout, premove-cancel, resign-confirm) on chromium, webkit-iphone and chromium-android, `--workers=1`: 337 passed, 4 skipped (the existing mouse-only premove tests on touch projects), 0 failed (20.7 min).
  - **Counts (`--list`):** chromium 518, webkit 492, webkit-iphone 492, chromium-android 182 (+12 each).
  - **Screenshots** of the notice after the first back over a running game, at 360x740 (chromium-android) and 375x667 (webkit-iphone), looked at: one line, centred, above the tab bar, no sideways scroll; at 375 px it was see-through before the opaque background.
  - **Open for the owner:** the Android check on a real phone (Chrome's history intervention: the welcome, install guide, link notice and restore confirm open without a gesture).
  - **Push checks:** item 2 (`f0400fb`) 49649696176 passed; item 3 (`a753ba5`) 49679204567 passed.
- **Later list (not this round; owner's decisions, 2026-12-15):**
  - Guard when the start screen is not Play: push a guard entry and the Play entry together inside the gesture. (Item 3 pushes the guard only when Play is the start screen; the owner accepted that for this round. Today, when the app opened on another screen, back from Play goes to that screen anyway.)
  - Insights redraw drops keyboard focus: restore focus to the same chart point after a refresh (item 6 (c): the tab's refresh, and a library change while Insights is open, replace the chart nodes).
  - Story recount started before a delete could restore the deleted game's button: check the deleted ids when rendering (item 6 (e): `recount()` clears the "gone" marks after a read that may have started before the delete).
- **Android phone checklist (owner's check on a real phone, release plan step 5):**
  - Install from the Settings row, and from a first-run link once (item 7).
  - Back closes a sheet, a menu and the resign confirm, steps through screens, and leaves only from the start screen.
  - On the start screen during a game, back shows "press back again to leave", the game does not end, a second back leaves, and the game comes back paused.
  - **Back over sheets that open by themselves: the welcome sheet, the install guide, the link notice and the restore confirm.** They open without a gesture, so Chrome may skip the entry under them on back (item 3, "Not covered by `page.goBack()`").
  - Finger drags land under the finger (item 2); the Story buttons are on one line (item 4); vibration and keep-awake work when switched on (item 8).
- **Item 5 plan, Tab stops on macOS (2026-12-15).** Files: `tests/e2e/helpers/tab-stops.ts` (new: a minimal page of 3 links, 3 buttons and 3 inputs; `probeTabKeys` walks it with Tab and with Option+Tab, each in a page of its own; `tabKeyFor` decides; `tabKeyForBrowser`), `tests/unit/tab-stops.test.ts` (new, written first: failed to load before the helper existed; 7 tests for the decision), `tests/e2e/probe-tab-stops.spec.ts` (new probe, runs only with `WC_PROBE=1`: the minimal page, and the Play screen's 60 presses of Tab and of Option+Tab; asserts nothing about the app), then `phase8-a11y.spec.ts:92` after the proof. Risks: the app is untouched; if macOS shows something other than "plain Tab reaches only form fields, Option+Tab reaches everything", the rule in `tabKeyFor` changes with the evidence, not before. Linux evidence: the same walk passes in every gate run on ubuntu (webkit and chromium), so plain Tab reaches more than 12 stops there; Windows is read locally (below).
- **Item 6 plan (2026-12-15).** Five parts, each reported with cause, fix, tests first and old/new: (a) `phase11-overlays` formulas popup X (probe `tests/e2e/probe-popup-fit.spec.ts`: replays the info popup's six passes on macOS and records every `style`/`data-place` change on the popup, every pointer or mouse event on its wrapper, scroll events, and the X's position before and after the body scrolls; one run approved; then `fitPopup` idempotent and no re-fit on `pointerenter` while open); (b) `phase5b-games:203` (confirm the threat search on chromium-android, then D8's narrow exclusion); (c) `phase8-insights:375` and (e) `phase11-story-open:500` (find the race; fix the app only if a user would see stale data, else the test's wait for the real condition; `known-flakes.json` loses :375 only after 20 of 20 on chromium and webkit-iphone); (d) `phase3.spec.ts:353` (watch; read the bot-delay code once; then changed on the owner's decision, below). No timeout raises, retries or skips. Risks: (a) the evidence may point elsewhere than the plan's guess; (c) and (e) may have no cause I can show, in which case I stop and report.
- **Item 6 log (2026-12-15).** Local checks (laptop on AC): typecheck, lint, format, build clean; unit 113 files, 1,614 passed, 1 skipped; `phase5b-games`, `phase8-insights` and `phase11-story-open` on chromium, webkit-iphone and chromium-android: 86 passed, 4 skipped (the Android-only sizes of item 4), 0 failed. Counts (`--list`) unchanged by this item: chromium 521, webkit 495, webkit-iphone 495, chromium-android 185 (nothing was added to a gated spec; the probe spec is ignored without `WC_PROBE=1`). Push checks: item 5 (`4438668`) 49705779787 passed; the probe commit `faf7292` 49707123633 **failed** (the probe file was not formatted: `format:check`), fixed by `e3baac8` 49707194161 passed.
  - **(a) `phase11-overlays` formulas popup X: cause NOT shown, no fix made.**
    - **Probe (run 49707240770, owner's go; `e3baac8`, webkit-iphone on macos-26, 3 repeats of 3 sizes, 9 passed):** `probe-popup-fit.spec.ts` replays the six passes of "The info popup opens where it has room" and records, from the opening, every `style` / `data-place` change on the popup (with the old value), every pointer or mouse event on its wrapper, the scroll events, and the X's position before and after the body is scrolled to its end. In 54 passes (3 sizes × 3 repeats × 6 positions) the X moved by 0.0 px every time, immediately and 600 ms later. After the body scrolled there was no `pointerenter`, no `style` change and no `data-place` change in any pass. The popup was fitted once per opening (at the tap's `pointerenter`/click). WebKit sent one synthetic mouse `pointerenter` and `pointermove` 100–300 ms after each tap, and no style change followed it.
    - **The plan's suspicion was tested directly and is not the cause:** a temporary test dispatched a mouse `pointerenter` on the popup's wrapper, and scrolled the body to its end with another `pointerenter`, at the top, middle and bottom positions, reading the X, the place and `maxHeight` each time (limit 0.5 px, place and height equal). It passed on chromium, webkit-iphone and chromium-android (9 of 9), so `fitPopup` already gives the same place and height for the same inputs and a `pointerenter` after a scroll does not move the X on those engines. The test was removed (it relates to no fix).
    - **What remains unexplained:** the 1 px X move seen in 1 of 2 macOS runs of trial 1 and 3 of 4 of trial 2 (never on Linux). The probe could not reproduce it (0 of 54): it waits 300 ms after opening before it reads, the real test reads at once, under the load of a full gate run. The next evidence would be a probe that runs the test's own checks with the recorder at the test's own timing, with many repeats (one more probe run, not approved yet). Left as a finding; the end-of-round gate's macOS jobs show whether it recurs. The plan's idempotent `fitPopup` and "no re-fit on `pointerenter` while open" were not built: nothing shows they change anything.
  - **(b) `phase5b-games:203`: cause confirmed, test changed (D8).**
    - **Cause:** on the phone engine profile (an Android user agent too) the review engine is also the live one. When the live search of the position shown ends, the threat-arrow search runs on it: `priority: 'background'`, `multipv 1`, depth 8, at the position with the side to move passed. The test counted every request that was not `live`.
    - **Confirmed on chromium-android (laptop):** with a 12 s wait after opening, the old assertion failed (`Expected: 0, Received: 1`) and the one counted request was `{"fen":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 1 1","depth":8,"multipv":1,"chess960":false,"priority":"background"}`, the null-move FEN of the start position shown. Without the wait the laptop passed 3 of 3 (its live search does not finish in time); desktop chromium had no such request even after 12 s. With the wait, the new test passes with that request present.
    - **Old/new (`:244-245` then):** old, the page wrapper counted `(args[0].priority ?? 'live') !== 'live'` and the test expected `opened.calls` to be 0. New, the wrapper records every request (`fen`, `priority`, `multipv`); the test computes the null-move FEN of the position shown (`nullMoveFen`: other side to move, no en passant square, one more half-move) and expects `[]` from the non-live requests that are not (`background`, `multipv 1`, that FEN). A review request, or a threat search of another position, still fails it.
  - **(c) `phase8-insights.spec.ts:375`: race found, test changed; removed from `known-flakes.json`.**
    - **Cause (recorder in the test, 16 runs on webkit-iphone, 4 failed):** the failing check was the keyboard part (`:426`): the test clicked the Insights tab, focused a point of the errors chart and pressed Enter. Showing the tab runs `insightsView.refresh()`, which always re-reads the library and replaces every chart's nodes. In all 4 failures that replacement came after `focus()` (the recorder showed `focusout`/`focusin` on the point, then the DOM change of 6 nodes, then the Enter keydown with the target `BODY`), so nothing opened and `games-tab-library` never became selected. In the 12 passes the replacement came first.
    - **Not stale data:** the redraw shows the same numbers. It does drop a keyboard user's focus when it lands (also when the library changes while Insights is open); that is a finding for the owner, not changed here.
    - **Old/new:** old `await page.getByTestId('games-tab-insights').click(); … .nth(3).focus();`. New: a `MutationObserver` on the Insights root is armed before the click (`redrawn`), the test awaits it after the click, then focuses the point. No timeout, retry or skip.
    - **Evidence:** 20 of 20 on webkit-iphone (before: 4 of 16 failed) and 20 of 20 on chromium. The entry for `:375` is removed from `scripts/ci/known-flakes.json` (it listed chromium, webkit and webkit-iphone; desktop webkit was not repeated).
  - **(d) `phase3.spec.ts:353` (watch): no bug in the delay; the test's bound is wrong for the default clock. No change made.**
    - **Counted from the right moment?** Yes. `searchStartedAt` is taken when the bot's turn starts (`play-controller.ts:1669`); the wait is `targetThinkMs − elapsed search time`, so the bot answers `max(target, search time)` after the player's move. The 563 ms is not a measurement: `lastBotThinkTimeMs` is the target that `computeBotThinkTimeMs` returned (`:1710`), and the test checks it against the configured minimum (700).
    - **Why the target can be below the minimum:** the new-game default is 5+3, a timed clock, so `computeBotThinkTimeMs` applies its pace rules (`src/engine/bot.ts:848-858`): the minimum becomes `min(700 × scale, floor(max × 0.45))`, i.e. 630 at best (scale 1 when the bot has at least 300 s left) and 453 once the bot's clock has run below 300 s (scale 0.72: "faster in blitz"; 5+3 starts exactly on that boundary). Computed here (start position, ply 1, min 700, max 1400, increment 3 s): with 300,000 ms left the target is 661, 693 or 730 for jitter 0, 0.5 and 0.99; with 299,900 ms left 475, 498 or 525. So the test's `≥ 700` and `≥ 650` for the total hold only by luck of the position's complexity and jitter, and the 563 ms of run 49559907500 is an ordinary target.
    - **Decision (owner, 2026-12-15) and change, commit "Round 2 item 6 (d)":** the test runs its bot-delay check in an untimed game, where the minimum is real; the assertions (`delayRange` 700–1400, `lastBotThinkTimeMs ≥ 700` and `≤ 1400`, total `≥ 650`) are unchanged. **By design, in timed games the clock-based pacing can take the bot's think time below the minimum delay setting** (`computeBotThinkTimeMs`, `src/engine/bot.ts`: tempo scale for under 5 minutes or 90 s on the clock, and the minimum capped at 45% of the maximum); the New game card's "More options" now says so.
    - **Old/new:** test, old: set 0.7 and 1.4 s, then `await page.getByTestId('btn-new-game').click();` (default 5+3). New: before that, `await page.getByTestId('time-control-unlimited').click();`, and a first check that `think-hint` has the text below (failed before the hint existed: element not found). App: `play-controller.ts`, a line under the two think-time fields, `<p class="wc-setting-hint wc-setting-hint-block" data-testid="think-hint">In a timed game the bot also paces itself by its clock, so it can answer sooner than this minimum.</p>`.
    - **Seen on the way (not from this change):** `phase6b-play.spec.ts:68` (known: slow on webkit-iphone) fails every time on this laptop's webkit-iphone, at the `play-as-b` click ("waiting for element to be stable" never ends): 4 of 4 with the change, 3 of 3 without it, 3 of 3 at `f0400fb` (item 2) and 2 of 2 at `deafbbf` (the commit that passed gate run 49580403073). So it is this laptop's headless WebKit, not a round 2 regression; it passes on chromium and chromium-android here, and in the gates.
    - **Checks:** the test 5 of 5 on chromium and 5 of 5 on webkit-iphone (the spec is not in the Android list); screenshot of the hint at 412x839 on chromium-android looked at: two lines, readable, in the card's muted hint style.
  - **(e) `phase11-story-open.spec.ts:500`: race found, test changed.**
    - **Cause (recorder, 30 runs on webkit-iphone, 4 showed it):** after the sample history loads, one more Story recount is still due, up to `RECOUNT_INTERVAL_MS` (2 s) after the last batch (`scheduleRecount`, `app.ts:1986`). When it runs after the test's `deleteGames`, the Story correctly shows the next most accurate game, whose button has the same test id `story-open-bestGame`: 6 buttons where the test expects 5, or 1 `bestGame` button where it expects 0. The recorder timeline of such a run: delete called, delete resolved, buttons 5 (the stored check), library read of 29 games, buttons 6. In the other 26 runs there was no recount in that window. Not stale data: every read started after the delete.
    - **Old/new:** old, the test deleted the game and checked at once. New: the library's full reads (`library.list`, which a count waits for) are held across the delete: the test waits for none in flight, then holds new ones; deletes; checks "5 buttons, none for `bestGame`, the other five present"; releases the held reads, and the existing checks of the next count run as before. No timeout, retry or skip; a held count just runs after the delete.
    - **Evidence:** 40 of 40 on webkit-iphone (before: 3 of 24 locally, 4 of 30 in the recorder run).
    - **Possible app gap, not shown, not changed:** a recount whose read started before a delete and renders after it would clear the "gone" marks and show the deleted game's button until the next count. The recorder never saw it (no read started before the delete); it needs an import running while a game is deleted.
- **Item 5 log, Tab stops on macOS (2026-12-15).**
  - **Proof (probe run 49687569073, owner's go; `5e661c7`, webkit-iphone on macos-26, 5 repeats, 15 passed; the same in all 5):**

    | Reading | Plain Tab | Option+Tab |
    | --- | --- | --- |
    | Minimal page (3 links, 3 buttons, 3 inputs), macOS WebKit | `input1`–`input3`: 3 of 9 | all 9 |
    | Play screen, 60 presses, macOS WebKit | 4 stops (`chess-board`, `board-resize-handle`, `SUMMARY`, `BODY`) | 32 distinct stops |
    | Windows, local: chromium | all 9 | none | 
    | Windows, local: webkit and webkit-iphone | buttons and inputs (no links) | the same | 
    | Play screen, Windows, local: chromium, webkit | 32 | chromium 1 (`BODY`), webkit 32 |

    So macOS WebKit's default moves Tab only between form fields, which is the 4 stops of the macOS findings (both runs of both trials); Option+Tab reaches 32. Linux was not probed: the same walk passes with plain Tab in every ubuntu gate run (webkit and chromium), so there it reaches more than 12. The app is not at fault.
  - **Test change (D7), `phase8-a11y.spec.ts:92`:** old, `await page.keyboard.press('Tab');` in the 60-press walk (no import from the helper); new, `const tabKey = await tabKeyForBrowser(browser, browserName);`, `test.info().annotations.push({ type: 'tab key', description: tabKey });` and `await page.keyboard.press(tabKey);`, with `browser` and `browserName` taken from the fixtures and the reason in a comment. `tabKeyForBrowser` probes a minimal page in the same browser only on macOS WebKit, and answers `Alt+Tab` only when plain Tab reached form fields only and Option+Tab reached every stop; everywhere else it returns `Tab` without probing, so nothing changes there. The threshold (more than 12 stops) is unchanged. The macOS result shows in the gate's advisory jobs.
  - **Local checks (laptop on AC):** typecheck, lint, format clean; unit 113 files, 1,614 passed, 1 skipped (7 new in `tab-stops.test.ts`); the a11y walk passes on chromium and webkit-iphone (the spec is not in the chromium-android list). Counts (`--list`) unchanged by this commit: chromium 521, webkit 495, webkit-iphone 495, chromium-android 185 (the probe spec is ignored without `WC_PROBE=1`).
  - **Push checks:** item 4 (`58b4384`) 49685787379 passed; the probe commit (`5e661c7`) 49687119404 passed.
- **Item 4 log, Story "Open this game" (2026-12-15).**
  - **Cause (as planned):** `.wc-story-btn` (`font-size: 0.95rem`) comes after `.wc-story-open-btn` (`0.875rem`) in `main.css` with the same specificity, so the open buttons were 15.2 px, never the 14 px meant for them.
  - **Tests first (`phase11-story-open.spec.ts`):** new on all projects, "the open buttons have the size meant for them (0.875rem), not the general Story button size" (the open buttons 0.875rem, a plain `wc-story-btn` still 0.95rem): failed on chromium, webkit-iphone and chromium-android before the fix (received 15.2, expected 14). The existing size test (`:366`, unchanged) now also runs at 412x839 and 360x740 on chromium-android only (`OPEN_SIZES`; the same test body, skipped on other projects with the reason "an Android width: the chromium-android project"). Before the fix, on the laptop (Windows fonts), the Records pair at 360x740 sat on two rows, 52 px apart; after it the pair is on one row at 360, 375, 390 and 412.
  - **Fix:** `src/styles/main.css` only: the rule is `.wc-story-btn.wc-story-open-btn` (two classes), with the reason in a comment. No font or padding change was needed: at 14 px the pair fits one row in a 328 px card, so the stacking fallback in the plan was not used and `:396`'s same-row check is unchanged.
  - **Existing tests changed:** none.
  - **Counts (`--list`):** chromium 521, webkit-iphone 495, chromium-android 185 (+3 each: the new test, and the two Android-only sizes, which show as skipped on the other projects; webkit is the same as webkit-iphone).
  - **Screenshots** of the Records card, looked at: 360x740 and 412x839 on chromium-android (Windows fonts), 375x667 on webkit-iphone: the pair "Open longest game" / "Open longest win" on one row, each on one line, no sideways scroll. **Not measured:** Roboto at 360 (the gate's font; the laptop has none) and SF Pro (macOS, advisory): the gate's chromium-android jobs and the macOS jobs show them.
  - **Seen on the way, not from this item:** `phase11-story-open.spec.ts:500` ("a game that is no longer stored has no button…") on webkit-iphone failed 1 of 8 in a repeat with the fix and 2 of 16 on the commit before it (`toHaveCount` of `[data-story-open]`: 6 for 5, or 1 for 0, right after `deleteGames`: the Story's recount and the test's check race). It passed in the three earlier runs and has not failed in a gate. Not changed in item 4; the owner added it to item 6 as (e).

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
- **Fixed in round 2 item 6 (c), no longer a flake:** `phase8-insights.spec.ts:375` (all engines; earlier also 1 of 6 e2e runs in gates 3 and 4, and on webkit-iphone in December 2026 1 of 32 runs on main and 5 of 34 on the re-read fix, see gate 9): the test focused a chart point right after showing the Insights tab, whose refresh then replaced the chart's nodes. Removed from `known-flakes.json` after 20 of 20 on chromium and on webkit-iphone. See the item 6 log.
- **Fixed in round 2 item 6 (e), no longer a flake:** `phase11-story-open.spec.ts:500` (webkit-iphone, laptop only: about 1 run in 8): a recount of the Story that was already due landed between the delete and the test's checks. See the item 6 log.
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
