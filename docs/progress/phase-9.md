# Phase 9 — Performance pass and final audit (archive)

Detailed log, moved out of PROGRESS.md when the phase was done. Started 2026-10-26.

## Plan and Phase 8 follow-ups (as written in PROGRESS.md while the work ran)

### Phase 8 follow-ups (2026-10-26, before Phase 9)

1. **Bulk-import limit: back to 50 ms (`e1e94cc`).** The test observes `longtask` entries on the page's main thread
   for the whole paste → import → list sequence. The 75 ms task that led to the 120 ms limit was **not the import**:
   it was `new AudioContext()`, built by `audio.prewarm()` on the first pointer movement (Playwright's first click
   moves the mouse). Probes with page-side timers around `listGameIds`, `saveNewGames`, `listGames`, `renderRows` showed the
   import's biggest page step is ~20 ms for 400 games (a 3000-game import also showed no long task). The cold start of
   the browser's audio stack costs 160–340 ms whatever the constructor options (`latencyHint`, `sampleRate`: tested, no
   effect; only the first context of a browser process pays). The test now moves the pointer first so its window measures the import.
   The audio stall itself is a Phase 9 item (below).
2. **Navigation sweep (`perf:drag`): not decidable yet.** The first run on `e1e94cc` failed all four windows by the
   same ~1.5 ms (p95 18.2–18.6 ms, p50 17.7 ms, 0 dropped frames beyond 1, 0 long tasks). A *blank* headless page
   shows the same cadence (p50 17.5–17.9 ms ≈ 56 Hz) at that moment, so the cause is the environment: the session
   was locked with the display off (LogonUI running, 19 min idle, display timeout 10 min on AC), and Chrome then has no
   display vsync. System timer resolution was also 1 ms (holding 0.5 ms moved the blank page only from 17.9 to 17.5 ms).
   See Phase 9 below for how the script now guards against this.
3. **Endgame-data stall: slowness is ruled out, a hang cannot be proved (`b26bdf8`).** Alone and plugged in the file
   takes 80 s (longest test 37 s; a battery run was 160 s), so 45 min is not CPU slowness. The machine enters Modern
   Standby many times a day (power log events 506/507, e.g. 15:35–15:46 and 14:22–14:50 today), which freezes
   background process trees while wall-clock time runs; the likeliest cause, but no log of that run exists. The test
   had real weak spots: `Engine.until` waited forever for output, an engine death was never noticed, and a test that
   timed out left the shared engine mid-search so the next tests misread its output (the "5 failures"). Now: 45 s
   silence watchdog (healthy longest gap 2.5 s), 120 s per question, exit handling, engine killed with the test
   process, a timed-out test stops the engine, test timeouts 240 → 150/90 s. Each path was fault-injected (1 s limit,
   bad engine path, 3 s timeout): all fail in 1–11 s, with a message that names the cause.

### Phase 9 plan (2026-10-26)

Files to add or change: `scripts/perf-drag.mjs` (environment calibration; the input-latency check looked for the old lift
scale `1.08` and printed 999 since Phase 6b without failing), new `scripts/perf-memory.mjs` + `npm run perf:memory` (50
games, forced-GC heap, DOM and worker counts, one heap-snapshot diff), `scripts/perf-review.mjs` (review speed),
`src/render/audio.ts` / `src/app.ts` (where the AudioContext stall lands), start-up long tasks (two seen at ~90 ms and
~270 ms into page life: 55–340 ms), the `[P9]` items below, then a requirement-by-requirement audit of docs/SPEC.md
(Done / Partial / Missing, with the test or measurement as evidence) and fixes for the gaps; README and this file get the final state.
Risks: frame-time numbers are invalid unless the display is awake (the script now refuses to run otherwise);
changes to board input code must keep every earlier e2e test passing; the full e2e run takes ~15 min and must run uninterrupted.


## What changed in Phase 9 (commits `29afdcc` … `8256caf`, then the docs commit)

**Start-up** (`src/main.ts`, `index.html`, `src/app.ts`, `src/ui/lazy.ts`)
- The 90–130 ms page-load task was module evaluation + `mountAppShell` + the first forced layout in one task. Now the
  modules load in one task; `index.html` carries a small shell with a little text in both of the app's font stacks, so
  the renderer's first text layout (the browser's one-time font start-up) happens on a trivial page in its own task; the
  app is mounted in the next task (21–29 ms) and laid out in the frame after (~10 ms).
- The Review screen's controller and panel (a second board and much DOM, hidden at start) are a lazy singleton
  (`lazy`, `lazyProxy`): built on first touch (a click on Review, a `#review` link, any window test hook) or in an idle
  moment ~150 ms after start-up. `setMode` no longer builds it just to deactivate it.
- The `AudioContext` is built in an idle moment ~400 ms after start-up (only with sound on), not on the first pointer
  move, which hit a user reaching for the board. Its 60–340 ms cost is the browser's audio stack starting cold:
  `latencyHint` and `sampleRate` make no difference, a muted `<audio>` only splits it into ~55 + 35 ms, and an
  `AudioContext` cannot be built off the main thread.
- The three `window.__wizardChess{Library,Puzzles,Drills}Ready` promises are published at module load (`installReadyHooks`)
  and settled by `mountAppShell`, so anything awaiting them still finds them from the first moment.
- Tried and rejected, by measurement: Vite's `json.stringify` (the openings dataset as `JSON.parse("…")`) made module
  evaluation slower (12–15 ms vs 6–11 ms), so it was reverted.

**Play** (`src/ui/play-controller.ts`): each bot move + premove task was 16–27 ms, so its frame was dropped.
- the move list was rebuilt as HTML on every ply (quadratic over a game) and then read `scrollHeight` (a forced layout
  inside the move; two per frame when a premove followed). It is now extended move by move, and scrolled at the start
  of the next frame;
- one HUD pass per bot move + premove (the premove's pass covers both), no rewrite of unchanged player names, hint
  text or captured trays;
- result: 6.7–9.5 ms per task (two outliers of 13–17 ms in 18 moves).

**Hints** (`src/review/hints.ts`): the spec's "logged for the review" was only half built (see the audit).

**Measurement tooling**
- `scripts/lib/frame-floor.mjs`: a blank page's frame cadence. `perf:drag` aborts (exit 4) when it is above 17 ms
  (`PERF_RELATIVE=1` judges against that floor instead, labelled as not a spec result); `perf:review` prints it per run.
- `perf:drag`: real input-latency check; main-thread ms per frame per window (CDP `Performance.getMetrics`), failing
  above 8.3 ms (120 Hz); waits for the start-up warm-ups before measuring.
- `perf:memory` (new): 50 games through the whole start → play → save path, forced-GC heap, DOM nodes, listeners,
  workers, heap-snapshot diff, detached DOM nodes. Each saved game is deleted again, so the Games list stays at steady
  state; without that the DOM grows by one list row (~41 nodes) per game, up to the list's 100-row page.
- `perf:tasks` (new): the 16-flow task audit.
- Not kept: the probes in the scratchpad (CPU profiles, traces, audio variants, engine memory by build).

**Tests**: `tests/e2e/phase9.spec.ts` (move list = full rebuild across appends, takeback, new game: mutation-checked;
hint end to end through a review; lazy Review stack via the window hooks), `tests/unit/lazy.test.ts`,
`tests/unit/review-hints.test.ts`; the bulk-import test is back at 50 ms; `endgame-data.test.ts` fails fast.

**Other**: LICENSES completeness; Prettier config matched to the code and the code formatted once.

## Findings worth keeping

- **A frozen process tree, observed.** The first "final" e2e run (23:15) stopped at test 50/159 around 23:21: the session was
  idle and locked (LogonUI running), on AC, and the helper that held a system-required power request was itself frozen inside
  its 45-minute window. Everything resumed at 10:08 the next morning (a new Playwright worker appeared; the run's own
  `timeout 2700` had not fired). So the "45-minute endgame-data stall" is this: wall-clock time passes while every process
  of the run is frozen. That run was stopped (my own tasks, by handle) and repeated with the display held on as well.

- **A blank headless page runs at ~56 Hz when the session is locked or the display is off** (Chrome loses vsync, falls
  back to a software timer: p50 17.5–17.9 ms; the timer resolution is a minor part: 0.5 ms moved it from 17.9 to 17.5).
  This alone explains runs that failed by a uniform ~1.5 ms, and any `perf:drag` result taken while the user is away.
  Battery adds its own throttling (the Phase 8 sweep failure: p95 33 ms, 15% dropped).
- **Engine memory (private bytes over the browser's own processes, before → after starting one engine):** single-threaded
  build, hash 32 MB: +153 MB; multi-threaded, 1 thread, hash 32 MB (the review engine): +149 MB; multi-threaded,
  4 threads, hash 128 MB (live analysis): +294 MB. The page-level `measureUserAgentSpecificMemory()` reports ~255 MB for
  any multi-threaded build and ~1 MB for the single-threaded one: not usable here (it also crashed the tab when called
  while a review and live analysis both ran).
- The remaining "isolated dropped frame" in the premove burst was the 16–27 ms bot-move task; after the changes above
  the burst's tasks are 7–9 ms.

## Measurements (2026-10-26/27, headless Chrome, AC power, display awake unless noted)

Every frame-time run below started with the blank-page check at 16.7 ms (the script aborts otherwise).

**`perf:drag`, window by window** (limit p95 ≤ 17.2 ms, 0 long tasks; "drop" = frame intervals over 25 ms)

| Code | S1 drag p95 | S1 premove burst p95 | S2 drag p95 | S2 navigation sweep p95 | Drops (S1 drag / burst / S2 drag / sweep) | Input latency |
|---|---|---|---|---|---|---|
| `e1e94cc` + new script, 1 run | 16.78 | 16.86 | 16.77 | 16.84 | 0 / 1 / 3 / 2 | 0.59 / 1.34 ms |
| after the start-up split + lazy Review, 3 runs | 16.77–16.78 | 16.83–16.97 | 16.76–16.77 | 16.86–16.88 | 0 / 0–1 / 1–2 / 0 | 0.57–0.87 / 0.94–1.41 ms |
| final code (`8256caf`), scenario 1 only, 3 runs | 16.71–16.76 | 16.74–16.78 | — | — | 1 / 1–3 of ~70 / — / — | 1.24–1.35 ms |

- Main-thread busy time per frame (CDP `Performance.getMetrics`, one run): S1 drag 1.41 ms, premove burst 1.79, S2 drag
  3.14, S2 sweep 3.06; at the final code S1 drag 2.44–2.61, burst 1.58–1.97. Limit for 120 Hz: 8.3 ms.
- The 1–3 drops in the burst include one that the harness itself causes (it queues the three premoves with a synchronous
  click batch of ~25 ms just before sampling starts). The bot-move task itself went from 16–27 ms to 7–9 ms (6 runs each,
  light tracing).
- **Scenario 2 on the final code is not measured.** After 21:00 the machine got busy (a Chrome of the user's at ~22% of the
  CPU, free memory 2.8–3.9 GB: the script's 3 GB guard stopped full runs, and scenario 2 alone failed all 3 runs with
  p95 33 ms and 12–15% dropped frames, engine at 1.1–1.4 MN/s instead of ~3). An interleaved A/B in the same minutes,
  scenario 2 only, 3 runs each: the build from before Phase 9 (`e1e94cc`, which had just passed these windows) failed the
  same way (p95 33.3–33.5 ms, 12–20% dropped), the current build 33.4–50 ms. So it is the machine, not the code, but a
  clean scenario-2 run of the final commit is still owed: **run `npm run perf:drag` with other apps closed.**
- Earlier today, on a quiet machine, all four windows passed in 4 of 4 full runs (table above).

**Other budgets**

| Budget | Result |
|---|---|
| Idle | 0 rAF callbacks in 500 ms (every run) |
| Startup, interactive board | first visit 183–490 ms (`perf:drag` 190–490), reload from the service worker's cache 95–136 ms when quiet, up to 518 ms under load; budget 1,500 ms |
| Memory, 50 games (`perf:memory`) | 50/50 saved; heap +0.28 MB (7.3 KB per game) and +0.20 MB (5.4 KB per game) in two runs, JIT code objects only; reachable DOM growth 0 and −53; listeners 290 → 290; workers 2; detached nodes 257 → 257 |
| Review speed (`perf:review`, 1 review thread, Quick, 81 plies) | 17.4 s and 17.5 s alone, 17.9 s and 17.8 s with live MultiPV 5 analysis; 0 long tasks; p95 frame 16.74–16.78 ms (round 1; round 2 read 18.28 ms because the session had locked in between, which is what the blank-page check was added for) |
| Long tasks (`perf:tasks`, 16 flows) | 0 of 50 ms or more after page load, in 3 full tours; page load only has the browser-owned starts (audio 78–114 ms once; first layout 50–89 ms in some cold loads) |
| Engine memory (private bytes over the browser's processes) | single-threaded build, hash 32 MB: +153 MB; multi-threaded, 1 thread, hash 32 MB (the review engine): +149 MB; multi-threaded, 4 threads, hash 128 MB (live analysis): +294 MB |
| Bundle | main 1,486.03 kB (Phase 8: 1,483.20 kB); precache 30 files, ~20.9 MB |

## Tests at the end of the phase

- Unit: 588 passed in 51 files (116 s; was 581 in 49: `lazy.test.ts` 4, `review-hints.test.ts` 3).
- End to end: the first full run after the start-up split, plugged in, one worker, uninterrupted (15.4 min): 155 passed,
  3 failed. Causes and fixes: (1) `phase6` read `window.__wizardChessPuzzlesReady` one frame before the app mounted
  (a real regression of the start-up split: `installReadyHooks()` now publishes the three ready promises at module load;
  new test, mutation-checked); (2) `phase5-review` sample-game long-task window caught the idle audio start (the window
  now starts after it, like the perf scripts); (3) "Black-to-move positions…" asserted the sign of the runner-up line, a
  position worth ~0 (it read −0.2 to +0.06 on the Phase 8 build too: 3 of 8 runs positive there, 2 of 8 here), so it passed
  8 of 8 on the old build by luck; it now checks that the lines rank best-first from White's view (8 of 8 after).
  Then two more full runs on the final code did not complete: one froze for 11 hours with the laptop idle and locked (see Findings);
  the next was stopped by Claude Code under memory pressure after 137 worker-start failures (`0xC0000142`), leaving one real failure,
  the sample-game review test's 50 ms assertion (57 ms; 98 ms in the first full run; never alone: 7 of 7 pass, and 3 of 3 under
  5 CPU-burning processes). Not understood yet. The closing e2e run is owed (see PROGRESS.md).

## Requirement audit (docs/SPEC.md, every section)

**Done** = built and covered by a test or a measurement named here. **Partial** = built, but something the spec asks
for is missing or could not be shown. **Missing** = not built. Rows marked **fixed in Phase 9** were Partial or
failing when the audit began. Test names are the Playwright titles (`tests/e2e/`) or Vitest files (`tests/unit/`).

### Stack, run modes, hard constraints

| Requirement | Status | Evidence / note |
|---|---|---|
| Vite + TypeScript strict | Done | `tsconfig.json` `strict` + `noUncheckedIndexedAccess`; `npm run typecheck` |
| UI: Preact or vanilla TS; imperative board, no framework re-renders | Done | vanilla TS throughout. `preact` is still a dependency and listed in LICENSES but nothing imports it (open decision: remove) |
| `chess.js` for legality / SAN / FEN | Done | `src/core/rules.ts` |
| Own PGN parser and writer (variations, comments, NAGs, `[%eval]` `[%cal]` `[%csl]`) | Done | `pgn.test.ts` (adversarial round trips), phase1 e2e |
| `stockfish` npm, lite NNUE WASM, single- and multi-threaded | Done | phase2 e2e loads both |
| `idb`, `vite-plugin-pwa` | Done | `src/storage/db.ts`; own service worker through `injectManifest` |
| Vitest, Playwright, ESLint, Prettier | **Done, fixed in Phase 9** | Prettier was configured but 197 code files did not match it (`format:check` failed). Config matched to the code (width 120, EOL auto), code formatted once (formatting only, commit `ddbcd0c`); `tests/fixtures` (recordings), data, docs excluded; `npm run format:check` passes |
| `npm run dev` / `build` / `serve` / `build:ext` | Done | package.json; phase0, phase5b e2e |
| Opening `index.html` from disk not supported, documented | Done | README "Why Opening index.html Directly from Disk Is Not Supported" |
| Installable PWA from localhost; service-worker isolation shim for threads | Done | phase8-offline: "the app is installable…", own SW adds COOP/COEP |
| Not cross-origin isolated → single-threaded Stockfish | Done | `engine-client.test.ts` "detects cross-origin isolation and selects…" and "falls back… if multi-threaded worker fails" |
| Zero runtime network requests | Done | phase0, phase5b-games, phase8-offline (no failed request, nothing not served by the SW) |
| Only the extension touches the network, only the three hosts | Done | `extension/manifest.json`: hosts lichess.org, www.chess.com, api.chess.com + localhost for the bridge; permissions beyond the spec's list (`alarms`, `contextMenus`, `notifications`, `scripting`) are each tied to a spec feature (decision recorded in phase-5b) |
| Engine and heavy work in workers | Done | engine, bot move choice, review analysis, puzzle dataset, endgame tables, PGN import are workers |
| No main-thread task over 50 ms | **Partial, improved in Phase 9** | `npm run perf:tasks` tours 16 flows (play, review, 300-game import, filters, review queue, Insights, all trainers, backup + restore of 300 games): **no task of 50 ms or more**. Page load had a 90–130 ms task (module evaluation + the app's mount + first layout in one task); now split (mount 21–29 ms). Two browser-owned costs remain on page load and cannot be moved off the main thread: the first `AudioContext` of a browser process (60–340 ms, built in an idle moment ~0.5 s after load, only with sound on) and the renderer's first text layout in a cold process (~35–55 ms, now in a task of its own). Measured over 6 loads with sound off: 0 tasks over 50 ms in 5, one of 50 ms in 1 |
| Exact rules: castling, en passant, promotion, repetition, 50-move, insufficient material, Chess960 FEN round trip | Done | `rules.test.ts` (perft 20/400/8,902/197,281 and Kiwipete 48/2,039/97,862), `perft-crosscheck.test.ts` against Stockfish `go perft` (standard, 12 Chess960 starts, hand-built castling cases) |
| GPL-3.0-or-later; LICENSES lists every dependency and dataset | **Done, fixed in Phase 9** | `@types/node` was missing; the project's own assets (generated piece sets and themes, icons, audio synth, endgame data, the Opera Game sample) are now stated |
| Architecture layout | Done | `src/{core,engine,render,analysis,review,trainers,storage,ui}`, plus `library/` and `capture/`; `extension/`, `scripts/`, `data/` |

### Performance budgets

| Budget | Status | Measured (see "Measurements") |
|---|---|---|
| Frame time p95 ≤ 16.7 ms while dragging / animating with the engine on `go infinite` | Done | `perf:drag` p95 16.71–16.97 ms in every window over 7 valid runs (limit 17.2 ms); 0 long tasks. Scenario 2 has not been re-measured on the final commit: the machine got busy and the pre-Phase-9 build then failed it identically (see Measurements). Only valid when the display is awake: the script measures a blank page first and refuses to run otherwise |
| 120 fps on high-refresh screens | **Partial** | cannot be run here (60 Hz display; headless frame flags do not uncap rAF). Proxy: main-thread time per frame 1.4–3.1 ms during the drags, premoves and navigation sweep (limit for 120 Hz: 8.3 ms), so at least 2.6× headroom; `perf:drag` now fails above 8.3 ms |
| Input latency ≤ 1 frame | **Done, fixed in Phase 9** | `perf:drag` looked for the old lift scale `1.08` since Phase 6b and printed 999 without failing. Now checks the lift is applied inside the pointer handlers and fails above one frame: 0.57–1.41 ms |
| Idle: no render work when nothing changes | Done | 0 rAF callbacks in 500 ms (measured after the start-up warm-ups finish) |
| Startup: cold start from cache ≤ 1.5 s, engine loads in the background | Done | interactive board 95–136 ms on a reload from the service worker's cache when quiet (up to 518 ms under load), 183–490 ms on a first visit; engine boot never blocks input (no long task) |
| Memory: no growth across 50 consecutive games (heap snapshot) | **Done, newly measured** | `npm run perf:memory`: 50/50 games reached the library, heap +0.28 MB over games 10–50 (7 KB per game, JIT code only), reachable DOM growth 0, listeners/workers/detached nodes constant |
| Review speed: 40-move game on Quick in ≈ 30 s or less, 1 thread, UI responsive | Done | `perf:review`: 81 plies in 17.4–17.9 s (alone and with live MultiPV 5 analysis), 0 long tasks |
| Measurement script: two scenarios, p95 with 0.5 ms jitter, premove and navigation add no long task, engine-line DOM updates ≤ 1 per frame | Done | `perf:drag` |
| Dev overlay (backtick): FPS and p95, long-task count, engine depth and nps, cache hit rate | Done | `src/ui/dev-overlay.ts`; phase0 e2e |

### Data sources

| Requirement | Status | Evidence |
|---|---|---|
| Openings (CC0) as JSON keyed by EPD with ECO, name, moves | Done | `data/openings.json`; `phase4-analysis.test.ts` |
| Puzzles: ~20k sampled, stratified, compact JSON; first move is the opponent's | Done | `puzzle-loader.test.ts`; phase6 e2e "opponent moves first" |
| Endgame positions verified with the engine in a test | Done | `endgame-data.test.ts` (80 s; now fails fast on a hung engine) |

### Phases 0–2

| Requirement | Status | Evidence |
|---|---|---|
| Phase 0: legacy audit, scaffold, data scripts run | Done | docs/progress/phase-0.md |
| Phase 1: rules adapter + perft; tree operations; PGN round trip; versioned IndexedDB migrations | Done | `rules.test.ts`, `game-tree.test.ts`, `pgn.test.ts`, `storage.test.ts`, phase1 e2e (v1→v4) |
| Phase 2: EngineClient (MultiPV 1–5, streaming, priority queue, cancellation, thread/hash auto-config, cache keyed by FEN/depth/MultiPV) + UCI parser tests | Done | `engine-client.test.ts`, `uci-parser.test.ts` |
| Thread/Hash changes restart the worker, never `setoption` on a live engine | Done | phase2-engine-restart e2e (mid-analysis and right after start-up) |
| Perft cross-check (≥ 10 Chess960 starts, blocked castling, rook shielding, swap/stay) | Done | `perft-crosscheck.test.ts` |
| Bot 400–2400, tiers Novice…Master, human-like layer, styles aggressive / solid / gambiteer | Done | `bot.test.ts`, `bot-selection-golden.test.ts`, phase2 e2e |

### Phase 3 — board and play

| Requirement | Status | Evidence |
|---|---|---|
| SVG pieces moved only by CSS transform, WAAPI animation; one overlay layer redrawn only on change | Done | no `left`/`top` writes in `board-renderer.ts`; phase3 e2e "overlay redraws only when state changes"; idle rAF 0 |
| Drag, click-to-move, legal dots, promotion picker, auto-queen, premoves, flip, confirm-move | Done | phase3, phase3-premoves, phase6b-board-feel e2e |
| Drags survive board updates; cancelling (right-click, Escape, off-board, re-click); right-click clears premoves | Done | phase3-premoves e2e (6 tests) |
| Premove queue: geometry-only targets, numbered squares, instant execution in the bot's frame, illegal one cancels the rest | Done | phase3-premoves "three queued premoves…", "an illegal premove cancels…"; `premove-queue.test.ts`; `perf:drag` same-frame check 3/3 |
| Promotion picker: vertical column, queen at the edge, dims board, never clipped; screenshots 2 colors × 2 orientations × files a/d/h | Done | phase3 e2e "renders unclipped vertical-column promotion picker…" |
| Theme: marble and obsidian, 2–3 piece sets and board themes incl. high contrast | Done | 3 piece sets (Cathedral, Staunton, High contrast), 3 board themes (`themes.ts`) |
| Capture particles on one canvas, fixed pool | Done | `PARTICLE_POOL_SIZE = 180`; `phase3-board.test.ts` |
| Audio: Web Audio synth, starts on first gesture, volume slider | Done | `audio.ts`; `phase3-board.test.ts` |
| Bot strength scaling: own limited search per level, node limits, `UCI_Elo` only ≥ 1320, MultiPV 6–8, human blunders; `calibrate:bots` | Done | documented targets and measured ACPL / blunder rate in docs/progress/phase-3.md (approximate by design: calibrated against Stockfish, not people) |
| Bot thinking time varies with position and time control, min/max delay setting, premoves work while thinking | Done | `bot.test.ts`; phase3 e2e "queues a premove while the bot is thinking…"; min/max inputs in the New game card |
| Play mode: time controls with increment (`performance.now()` clocks), takebacks (toggle), resign, draw offers | Done | phase3, phase6b-play e2e |
| Limited hints, logged for the review | **Done, fixed in Phase 9** | hints were counted in the Play panel only; nothing ever read the log. Now the move played after a hint carries the comment "Hint used: Nf3" (saved game, PGN, Moves tree); the review's status details say "N moves played after a hint (…)". `review-hints.test.ts`, phase9 e2e "a hint asked for while playing is kept with the game…" |
| Responsive layout; legacy regression tests | Done | phone tests in every phase 6b spec; phase3 e2e legacy regression suite |

### Phase 4 — analysis board

| Requirement | Status | Evidence |
|---|---|---|
| Animated, mate-aware eval bar that flips with the board | Done | phase4 e2e; `phase4-analysis.test.ts` |
| Engine lines (1–5, live), hover = ghost preview, click = play as variation | Done | phase4 e2e |
| Arrows and circles (right-drag / click, modifier colors), best-move arrow, threat arrow from a null-move search | Done | phase4 e2e; `buildNullMoveFen` / `detectOpponentThreat` |
| Position editor with FEN validation | Done | phase4 e2e; `parseFenForEditor` |
| Keyboard: ← → ↑ ↓ Home End F Space | Done | `analysis-controller.ts` key handler; phase4, phase4-navigation e2e |
| Opening name and ECO code | Done | `lookupGameOpening` |
| Stable layout: zero layout shift stepping through a 40-move game and holding an arrow key | Done | phase4-navigation e2e (3 tests) |
| Navigation animation ~100 ms, jumps snap, rapid keys skip, setting off / fast / normal | Done | phase4-navigation e2e; `navigationAnimation` setting |

### Phase 5 — review

| Requirement | Status | Evidence |
|---|---|---|
| Quick 0.2 s / Standard 0.6 s / Deep 1.5 s, MultiPV 2, progress bar, cancel, live win% chart that jumps | Done | `REVIEW_PRESET_MOVETIME_MS`; phase5-review e2e |
| Lichess formulas, explained in a tooltip, regression test on a real game | Done | `review-formulas.test.ts`, `review-lichess.test.ts`; formulas in the panel tooltip |
| Classes (Best … Blunder, Great, Brilliant, Book, Miss) with docs and a fixture per class | Done | docs/classification.md; `review-classification.test.ts` |
| 8 motif detectors; one rule-based sentence per mistake; motif named only if the best line realizes it | Done | `review-motifs.test.ts`, `review-explain.test.ts` (some fallback sentences are weak: known issue) |
| Imported annotations replaced by the review, human comments kept | Done | `review-annotations.test.ts`; phase5-review e2e |
| Key moments, Retry, Show refutation, Play vs bot here, annotated PGN export, sample game | Done | phase5-review e2e "review tools…" |
| Review as White / Black / Both, default from my username | Done | `review-perspective.test.ts`; phase5-review perspective e2e (zero layout shift, phone) |
| Summary panel (headers, accuracy, ACPL, count table, status line + tooltip) and board badges | Done | phase5-review, phase6b-board-feel ("board badges") e2e |

### Phase 5b — extension and Games list

| Requirement | Status | Evidence |
|---|---|---|
| MV3 extension, minimal permissions, no remote code | Done | manifest (extra permissions justified in phase-5b) |
| Lichess and Chess.com capture, fallback popup, queue, badge, backfill, settings | Done | phase5b-extension, -delivery, -live-capture e2e; `capture-*.test.ts` against recorded fixtures |
| Bridge protocol incl. partial failure; works without the extension | Done | `capture-bridge.test.ts`, `capture-delivery.test.ts`; phase5b-games e2e |
| Games list: sort/filter, Analyze, saved review, auto-analyze, paste and drop | Done | phase5b-games, phase6b-games e2e |
| README: how to load, set the URL, which methods are unofficial | Done | README "Games list and the capture extension" |
| Live-site behavior | Done, with a caveat | the Chess.com play-page requests and game-end detection were verified only on mocked pages (cannot be recorded without a live game); failure ends in the popup paste path |

### Phases 6–8

| Requirement | Status | Evidence |
|---|---|---|
| Personal and bundled puzzles, alternatives accepted, Glicko-2, FSRS, Today screen | Done | `personal-puzzles.test.ts`, `puzzle-session.test.ts`, `srs-rating.test.ts`; phase6 e2e |
| 6b: board feel (lift, threshold, drop rule, cursors, resizable, tuning sliders with the approved defaults), layout, navigation, coach-style review, Settings | Done | phase6b-* e2e, `board-feel.test.ts`; phone screenshots |
| Phase 7: repertoire, endgame (6 engine-verified positions), visualization drills, all feeding Today | Done | phase7-trainers e2e; `repertoire.test.ts`, `endgame-*.test.ts`, `visualization.test.ts` |
| Phase 8: library filters, worker bulk import, JSON backup/restore, Insights with drill-down, Settings | Done | phase8-library, -insights, phase6b-settings e2e; `insights.test.ts` |
| Accessibility: live-region move announcements, full keyboard use, icons + labels for classes | Done, with a caveat | phase8-a11y e2e; not tried with a real screen reader |
| Offline: service worker precaching, installable PWA | Done | phase8-offline e2e |

### Phase 9 and beyond

| Requirement | Status | Note |
|---|---|---|
| Phase 9: profile and fix until every budget is met; audit; README | Done | this file |
| Phase 10 (optional): native engine mode | **Missing** | not started; optional, the app is complete without it |

## Appendix: earlier measurements (moved verbatim from PROGRESS.md when Phase 9 closed)

## Key measurements

Headless Chrome, 60 Hz, `npm run perf:drag`, MT Stockfish ×4 (budget: p95 ≤ 17.2 ms, no dropped
frame, 0 long tasks). Last clean baseline, 6b18a4c (2026-10-17):

| Window | p95 | Dropped | Long tasks |
|--------|-----|---------|------------|
| 1 · Play drag + `go infinite` | 16.70–16.76 ms | 0–0.4% | 0 |
| 1 · 3-premove burst | 16.76–16.85 ms | 0–5.2% (bot-move frames) | 0 |
| 2 · Analysis drag, MultiPV 5, ghost every 3rd frame | 16.69 ms (3/3 clean runs) | 0.36–0.71% | 0 |
| 2 · Navigation sweep (81 plies) | 16.81–16.92 ms | 1.7–4.5% | 0 |

- Input latency 0.8–1.2 ms; idle rAF 0; startup 260–314 ms; engine 2.1–2.8 MN/s at depth 22–25;
  engine-line DOM updates ≤ 1 per frame; premove execution 5–7 ms.
- Phase 4 baseline before fixes: scenario 2 drag p95 33.36 ms with a 281 ms long task; sweep p95 83 ms.
- Review (`perf:review`): 81-ply game on Quick, 1 thread, 17.9–19.4 s (budget ~30 s); 46-move
  Lichess game 29–31 s earlier on Quick. p95 frame 16.7–16.8 ms during reviews.
- Phase 1: perft start depth 4 (197,281 nodes) ≈ 737 ms in Vitest; Kiwipete depth 3 ≈ 303 ms.
- Bot move selection (worker): Node average 15.9 ms, max 112 ms over 560 positions; was main-thread
  15–40 ms in the browser.
- Bundle: main 1,483.20 kB at Phase 8 (1,449.47 kB at Phase 7, +33.7 kB: filters, insights, announcer, keyboard board, pwa); precache 30 files, 20.9 MB; earlier: main 1,449.47 kB (269.71 kB gzip) at Phase 7 (+29 kB); trainer chunks 19.1 / 14.1 / 22.4 kB (repertoire / endgames / visualization), loaded on first use; extension background 247 kB.
- Tests at last full run (Phase 8, laptop on battery): 581 unit (49 files, 179 s), 155 e2e on one worker (14.1 min): 154 passed; the one failure (a 75 ms task against a 50 ms limit in the bulk-import test) was re-run after the limit became 120 ms (the work it guards is ~600 ms on the page), and passes. `perf:drag` after Phase 8: see below.


### Phase 8: `perf:drag` on cce6dcd+ (2026-10-26, laptop on battery, Balanced plan, 3.4–4.2 GB free)

One run, exit 1: scenario 1 drag p95 16.80 ms (0 dropped), premove burst 16.86 (2), scenario 2 drag 16.77 (3), all 0 long
tasks; **scenario 2 navigation sweep p95 33.37 ms, 37 dropped frames (15%)**, 0 long tasks. Phase 8 touched the board's input
code (keyboard handling, `tryCompleteSelectedMove`) and adds one live-region text write per navigation step. A baseline run
of 3d9fde3 in a temporary worktree under the same conditions timed out before measuring anything, so there is no A/B. The sweep
failed the same way on a loaded machine before (Oct 17/19); **first job of Phase 9: re-run `perf:drag` 3× plugged in, and
if the sweep still fails, compare with the announcer switched off.**

### Phase 6b close-out: `perf:drag` on 23f5d47+docs (2026-10-26)

3 full runs (both scenarios), machine plugged in, best performance, 5.4–6.3 GB free, all exit 0:

| Run | S1 drag p95 | S1 burst p95 | S2 drag p95 | S2 sweep p95 | Dropped (S1 drag / burst / S2 drag / sweep) | Long tasks |
|-----|-------------|--------------|-------------|--------------|----------------------------------------------|------------|
| 1 | 16.73 | 16.77 | 16.69 | 16.80 | 0 / 1 / 0 / 8 | 0 |
| 2 | 16.70 | 16.77 | 16.73 | 16.90 | 0 / 1 / 3 / 10 | 0 |
| 3 | 16.70 | 16.82 | 16.71 | 16.83 | 0 / 2 / 7 / 11 | 0 |

(Window order per run as printed by the script; limit 17.2 ms.) Result: pass 3/3 on the current
commit, so the Oct 19 scenario 2 failures were machine state (consistent with Oct 17's finding), not
a 6b regression; the 6b18a4c comparison was not needed. Earlier attempts the same day were aborted by
the 3 GB free-memory guard (2.4–3.3 GB free, other apps open) and measured nothing.


## Closing gate and Juno (2026-10-27 → 2026-11-10)

Moved here verbatim from PROGRESS.md when Phase 9 was closed (2026-11-10).

### State of the e2e gate on the laptop (as it stood on 2026-10-27)

**State of the e2e gate (2026-10-27).** Unit 588/588, typecheck, lint, format check and build pass on the final commit. Full e2e:
(1) first full run after the start-up split, 155 passed / 3 failed, the 3 fixed (see phase-9); (2) a run that froze while the laptop
sat idle and locked (11 h, invalid); (3) a run on the final commit that the machine killed under memory pressure: 137 of its 138
failures are `worker process exited unexpectedly (code 3221225794)` = Windows `0xC0000142` (process start failing), the 138th is
a real one: `phase5-review` "reviews the built-in sample game" saw a 57 ms task in the review window (98 ms in run 1). It passes
alone (7 of 7, also 3 of 3 under heavy CPU load), and CPU load does not reproduce it, so the cause is not found; memory pressure
(paging) is suspected, not shown. **Next step: free memory (the user's Chrome holds 3.7+ GB), keep the screen on, run
`npx playwright test` once; if that test fails again on a quiet machine it is a real finding to chase (a ≥ 50 ms task in the review
window), not a flake to loosen.**

### HPC: automated checks on Juno (started 2026-11-09)

Plan (Part A, then the Phase 9 closing gate on Juno as Part B). Checks, perf and batch studies move to the university's SLURM
cluster (Juno); the laptop no longer runs them.

- **Files added:** `hpc/` (`lib/paths.sh` with the folder constants and the safe delete helper, `lib/job.sh` for the shared job
  prologue/epilogue, `setup.sbatch`, `jobs/{unit,e2e,e2e-repeat,perf,calibrate,puzzles}.sbatch`, `summarize.mjs`, `smoke.mjs`,
  `README.md`); `scripts/verify-puzzles.mjs` (deep puzzle check, did not exist); `tests/e2e/helpers/site.ts` (one place for the port).
- **Files changed:** `playwright.config.ts`, `tests/e2e/helpers/extension.ts` + two specs (browser channel and port by platform/env,
  Windows behaviour unchanged), `scripts/lib/process-guard.mjs` (read `/proc` on Linux), `scripts/perf-*.mjs` (channel, headless
  display-rate wording), `scripts/calibrate-bots.mjs` (`--level`), `scripts/build-extension.mjs` + `extension/src/settings.ts`
  (build-time default port), `AGENTS.md`.
- **Design:** every job runs `apptainer exec --cleanenv --containall` from the Playwright image (pinned to the lockfile's
  Playwright version) with only these binds: the repo, the npm cache, a per-job scratch folder as `/tmp`, and per-job folders over
  the repo's `dist/`, `dist-ext/` and `test-results/`. So parallel jobs on one node never share a build or a port, nothing is
  written into the repo outside `node_modules`, and the container's own PID namespace limits "leftover process" checks to the job.
- **Risks:** nothing could be run on Linux from the laptop, so the first Juno job is the first Linux run of this harness (the setup
  job ends with a smoke test of headless Chromium, the frame floor and loading the extension). New headless Chromium and
  `Extensions.loadUnpacked` are expected to work; `xvfb-run` is the fallback (`WC_HEADED=1`). Whether the GitHub repo is public
  is unknown (a private repo cannot be cloned by the setup job).

**Part A (the `hpc/` setup) is committed and running on Juno; Part B (close Phase 9) is in progress.** `preact` is removed.
Differences from the brief, and why:
- `wc-unit` also runs typecheck, lint, format check and build (separate steps, same job): AGENTS.md's gate needs them and they
  must run on Juno too. `wc-summarize` and `hpc/smoke.mjs` were added (arrays need a combined report; the setup needs a check
  that Chromium and the extension work on Linux).
- `scripts/verify-puzzles.mjs` is new (no "deep puzzle verification" existed): fixed-depth Stockfish over every player move of
  all 20k puzzles, accepting the stored move by the app's own alternative-move rule. Tried locally on 20 puzzles (55 moves, all
  engine-best, 0.25 s per puzzle); the failure path tried at depth 1.
- Checked on the laptop before the commit (Juno did not exist yet): `typecheck`, `lint`, `format:check`, `bash -n` on every script,
  `hpc/test/paths-test.sh` (symlink cases are skipped on Windows), `hpc/smoke.mjs`, `summarize.mjs` on made-up results, a
  `build:ext` with and without `WC_PORT`. The unit and e2e suites were not run (they are what Juno is for).
- Not checked anywhere yet: apptainer flags (`--containall --no-home`, nested binds over `dist/` and `node_modules/.vite`), the
  `module` init in a job, `git clone` of the GitHub repo (is it public?), new headless Chromium loading the extension, and
  whether `/dev/shm` inside the container is big enough for Chromium.

**Juno runs, 2026-11-09 evening** (all on repo commit `35b58d1`; project folder 4.1 GiB, 18Ki inodes; `~/work` was at 888Ki inodes /
613 GiB before and 906Ki / 617 GiB after setup):
- Setup attempt 1 (504970) failed in 9 s: `module` was undefined in the scrubbed job (`/etc/profile.d/lmod.sh` did not define it). Fixed
  by sourcing Lmod's own init (`/opt/ohpc/admin/lmod/lmod/init/bash`) with a fallback to Juno's login MODULEPATH. Attempt 2 (**504976**)
  passed: Apptainer mounts, own PID namespace (7 processes visible), headless Chromium 156, blank page p50 16.7 / p95 16.8 ms,
  cross-origin isolated, extension loads in new headless (no `--headed` needed). Node in the image is v26.13.0.
- **wc-unit 504982: passed** (typecheck, lint, format, build, 588/588 unit tests, 1 min 45 s; `repo-changes.txt` empty).
- **wc-perf 504989: passed** (6 min 19 s, exclusive node c-02-04): drag p95 16.67 ms in all four windows, 0 dropped, 0 long tasks, main thread
  0.6–1.5 ms per frame; memory +0.26 MB over 50 games (6.8 KB/game); review of 81 plies 17.0–17.1 s at 1, 2 and 4 threads, 0 long tasks;
  16 flows, 0 tasks ≥ 50 ms; blank page 16.7 ms. Baselines for a headless Linux node, not a screen.
- **wc-e2e-repeat 504985, first round (commit `35b58d1`): all 4 runs failed, 2–3 tests each of 159 (11.5–12 min per run);** `meta.json` commit
  and an empty `repo-changes.txt` checked for every task. `phase5-review` "reviews the built-in sample game" passed in all 4 runs. Failures:
  - `phase7-trainers` "giving up, restarting and offering a draw too early": 4 of 4. The test read the saved progress the moment the
    result showed; the app saves it a moment later (by design, `EndgameTrainer.finish`). Linux/timing (the profile folder is on a
    network disk). Test fix: wait for the record. The same read without a wait in the rp-vs-r and lucena tests got the same fix.
  - `phase6b-review` "Analyze this position (from Play)": 3 of 4, and `phase2-engine-restart` "threads set to 4 right after the engine
    starts": 1 of 4 (its "2" twin has the same code). Both used `window.__wizardChessPlay` right after `goto`; since the start-up split
    it exists only after the app mounts. Test fix: wait for it first.
  - `phase8-leftovers` "phone: a key moment's sentence is complete": 1 of 4. **Real layout bug:** on phones the key-moment chips wrap into
    two reserved rows; five chips with long labels (`4... Bxf3`, `10... cxb5`, …; which moments Quick finds varies per run) need a third
    row, which was cut off. Fix: three rows reserved on phones (`7.3rem`); checked with five worst-case chips at 390 and 360 px.
- **Second round, wc-e2e-repeat 505518 (commit `14119ff`): 4 of 4 runs passed, 159/159 each** (11.2–11.7 min); `meta.json` commit matches and
  `repo-changes.txt` is empty for all four. Round 1 and 2 together: `phase5-review` "reviews the built-in sample game" passed in all 8 Juno runs.
- **Follow-up (commit `8cb6894`): results are saved before they are shown** (a phone app closed as a result appears must have stored it).
  `saveBeforeShow` (400 ms cap) in the endgame trainer and the coordinate / blindfold / guess drills; the puzzle trainer, played games
  (resign, draw, flag, rules) and the stored game's review now request their save before showing anything; the repertoire drill already
  did. IndexedDB still commits asynchronously, so "before" means waited for (drills) or requested first (the rest). It changes app code,
  so the closing gate (unit, e2e ×4, perf) runs again on the final commit.
- **Closing gate, first attempt (commit `efd1acc`):** wc-unit 505535 passed (592/592); wc-perf 505540 passed; **wc-e2e-repeat 505536 failed in
  all 4 runs** (`meta.json` commit and empty `repo-changes.txt` checked). Three tests:
  - `phase7-trainers` "K+Q v K is played to mate and recorded" (4 of 4, 120 s timeout) and "Philidor: … a draw offer is accepted" (2 of 4,
    240 s timeout): **caused by save-before-show.** The drill was over (hint and draw buttons off) but `data-endgame-state` still read
    `playing` while the result waited for its save (up to 400 ms); the helper loops saw `playing`, clicked the disabled Hint button and
    hung. Code fix: a `saving` state from the moment the drill ends until the result shows (the tests already wait for
    `playing|reached|failed`, so they are unchanged).
  - `phase9` "the move list is extended move by move…": 1 of 4, **not caused by it** (the game never ends in that test): the bot
    answered 1.e4 … 2.d4 with `Bb4+` (page snapshot: "White to move — Check!"), the test's fixed third move Nf3 does not answer a check and
    was refused, so the move list stayed at 4 plies. The bot's replies are randomised, so this was a latent test race (it passed in
    11 of 12 Juno runs). Test fix: the planned move is played when legal, otherwise the first legal move.
- **Closing gate, second attempt (commit `ca59164`):** wc-unit 505619 passed (592/592). **wc-e2e-repeat 505623: runs 1, 2 and 4 passed (159/159); run 3
  failed one test** (`meta.json` commit and empty `repo-changes.txt` checked for all four): `phase6b-review` "the coach card walks through the key
  moments…" hit its 150 s timeout. Not caused by saving: the page snapshot shows the first key moment was `6... Nf6`, a **Good** move, and
  "Try it" is disabled for it (the app enables it only for errors, `review-panel.ts` `canRetry`); the test clicked it anyway and a click
  on a disabled button waits until the test times out. Which moments a time-limited Quick review finds varies from run to run (as in the
  phase8-leftovers case above), so this was a latent flake (passed in 11 of 12 earlier Juno runs). Test fix: take the first key moment that
  offers "Try it"; the retry is still exercised on a mistake, assertions unchanged.
- **Audit of every e2e test that runs a review (after the third flake from a time-limited Quick review).** A fixed node budget was not an
  option: `panel.start()` takes no budget (the preset comes from the UI selector), so it would need a new app code path and a hook, and several
  tests assert the Quick preset itself. So the tests were checked one by one for assumptions about what the review found:
  - Already derived from the review's own output (nothing to change): `phase5-review` sample game (classes, key moments, error cards),
    imported-Lichess replacement, the three perspective tests (`errorsOf(review, side)`), `phase6b-board-feel` real-review badges,
    `phase6b-screens`, `phase8-a11y`, `phase8-offline`, `phase5b-games`, `phase5b-extension`, `phase6` puzzles from mistakes (the queen
    blunder is decided by position, not by search depth), `phase7` repertoire notes (no engine result used).
  - Fixed: `phase6b-review` coach card (Try it on the first key moment that offers it, previous commit); `phase8-leftovers` (layout, CSS fix);
    `phase5-review` Black perspective: "a class Black has no move in" now picks from all ten classes (was six, with a non-null assertion), and
    the perspective tests state their precondition ("the review found an error by White / Black") instead of failing on an undefined move.

### Closing gate, final attempt (2026-11-10, commit `cefe783`)

- **wc-unit 505665:** typecheck, lint, format check, build ok; 592/592 unit tests (167 suites), about 1½ min.
- **wc-e2e-repeat 505669 (tasks 1–4):** 4 of 4 runs passed, **159/159 each** (11.4–11.5 min per run).
- **wc-perf 505673 (exclusive node, 6 min 20 s):** perf:drag p95 16.67 ms in all four windows (play drag, premove burst, analysis drag, navigation
  sweep), 0 dropped frames, 0 long tasks, main thread 0.67–1.46 ms per frame, input latency 0.37 / 0.52 ms, start-up 248 ms, idle 0 rAF; perf:memory
  50 games +0.2 MB heap (5.2 KB per game), listeners +0; perf:review of 81 plies on Quick 17.0–17.1 s at 1, 2 and 4 threads, 0 long tasks, blank-page floor
  16.7 ms; perf:tasks 0 tasks of 50 ms or more in the 16 flows.
- Every result: `meta.json` commit `cefe783`, `repo-changes.txt` empty. After the last job: no `wc-` job left in the queue; `~/work` at 909Ki inodes and
  618 GiB (906Ki / 617 GiB right after setup; 888Ki / 613 GiB before it, all other projects), the project itself about 4 GiB and 18Ki files after setup.
- Across all five Juno e2e rounds (20 full runs) `phase5-review` "reviews the built-in sample game" never failed, so the ≥ 50 ms tasks seen on the
  laptop (98 ms, 57 ms) were most likely the laptop (memory pressure, power and display state), not the app.

## Moved verbatim from PROGRESS.md on 2026-12-15

Two blocks of docs/PROGRESS.md, moved here verbatim on 2026-12-15 from commit `22d5146` to keep that file short: the body of
its "Automated checks on Juno" section (the heading and its "Replaced on 2026-12-14" line stay there) and the Phase 8
follow-ups and Phase 9 result list.

### Automated checks on Juno, body (moved 2026-12-15)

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
