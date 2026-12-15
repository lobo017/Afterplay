# The GitHub gate: plan, push check, trials 1 and 2 (archive)

The GitHub gate entry of docs/PROGRESS.md (its plan, files and decisions, the push check, trial 1, the owner's decision and
trial 2) and the audit round 2 findings list that followed it, moved here verbatim on 2026-12-15 from commit `22d5146`.

### The gate moves to GitHub Actions (moved 2026-12-15)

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

### Audit round 2 findings as listed after trial 2 (moved 2026-12-15)

**Audit round 2 (not started): macOS WebKit findings from the GitHub gate trials.** Not fixed yet; in this order:
- (a) `phase11-drag-accuracy.spec.ts:166` on macOS WebKit, first: a resize or a scroll during a drag should re-measure the board; on macOS the piece lands far off (expected 37; got −692, 621, 329). Failed in both runs of both trials. The owner felt drag bugginess on a real iPhone.
- (b) `phase11-story-open.spec.ts:366`: a Story "open this game" button wraps to two lines (52 px, limit 48) at 375 px with SF Pro (both runs of both trials; 390 px passes). Plausibly real on an iPhone SE-size screen.
- (c) `phase8-a11y.spec.ts:92`: keyboard only, 4 Tab stops where more than 12 are expected (both runs of both trials). Suspected cause: macOS WebKit's default Tab setting (Tab moves only between form fields). To prove with a minimal page before any test change.
- (d) `phase11-overlays.spec.ts:397`: the formulas popup's close button moved 1 px while the content scrolled (limit 0.5); seen once in trial 1, three times in trial 2.
- Also seen (trial 2, once): `phase5b-games.spec.ts:203`, a non-live engine request on opening a game with a saved review. Intermittent; not on the owner's list yet.
