# Working rules for this repo

- docs/SPEC.md is the source of truth. Read it at the start of every task.
- Read docs/PROGRESS.md at the start of every session; it is kept short (under about 300
  lines). Open an archive file in docs/progress/phase-N.md only when the work needs that
  history; never read them all.
- Track progress in docs/PROGRESS.md: phase status, decisions, deviations from the spec
  (with reasons), known issues, and measured performance numbers. When a phase is done, move
  its detailed log verbatim to docs/progress/phase-N.md and keep only a summary, its open
  items, and key measurements in PROGRESS.md.
- Work one phase at a time. Before writing code, add a short plan to PROGRESS.md (files to
  add or change, risks).
- A phase is done only when all of these pass in a gate run on GitHub Actions (see "The gate" below; run them locally
  as needed while working):
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run build`
  - the phase's end-to-end tests

  Fix failures yourself. Never report done otherwise.
- Commit at the end of every phase as "Phase N: <summary>". Smaller commits within a phase
  are fine.
- No placeholder code, no TODO-stubbed features, and no buttons that do nothing. If
  something can't be done, write that in PROGRESS.md.
- Never break earlier phases. All earlier end-to-end tests must keep passing.
- The website makes zero runtime network requests, with one exception: when the user presses
  'Sync my Chess.com games' (Settings › Your data) or 'Start import' / 'Continue' on Games › Story, the app may request `https://api.chess.com/pub/...`
  (the public archive API: the player's archive list and monthly archives). Nothing is requested from that
  host at any other time (not at start-up, not in the background, not on a timer), and nothing else may be
  fetched from that host or from any other host. The capture extension in extension/ (Phase 5b) is separate
  and may access lichess.org, www.chess.com, and api.chess.com. Network access is also allowed in dev-time
  scripts under scripts/ (e.g. dataset downloads). If your sandbox blocks a download, write the script and
  tell me the command to run. The gate's GitHub runners download npm packages, Playwright browsers and GitHub's
  own actions, and Ubuntu's `fonts-roboto` package for the Android job; the tests themselves make no outside requests.
- Ask me before: adding a dependency not named in the spec, deleting or weakening tests,
  changing the license, or doing anything destructive outside this repo.
- legacy/index.html is the old 3D app. Use it as reference only (port the audio synth and
  visual theme ideas); don't import it.
- After a UI change, take Playwright screenshots and look at them yourself before calling
  the work done.
- Run every command non-interactively and with a timeout. Never use npx for a package that isn't in package.json, since it can stall on an install prompt; ask me to add the dependency instead.
- Only kill processes you started: ones you hold a handle to, or descendants of your own process found by parent PID. Re-check each process's parent PID and command line immediately before killing it. Never find processes by name or command-line text matching. For anything else, list it and ask me to stop it.
- Never send personal information (email, name, tokens, file paths) to any external service without asking me first.
- Never link node_modules (junction or symlink) into a git worktree, and never use git worktree remove --force. If a comparison needs an older commit, give its worktree its own npm ci, or ask me.
- Before any perf run or full e2e run on the laptop (rare now; the gate runs on GitHub, see below), check whether the laptop is on battery. If it is, tell me and wait for me to plug in, since battery throttling invalidates the results.

## The gate (GitHub Actions)

Automated checks (static checks, unit, e2e, perf) run on GitHub Actions, not on this laptop: `.github/workflows/gate.yml`
with its tooling in `scripts/ci/`. The procedure (auth check, push, start, wait, trust checks, report, preview, release
check) lives in the project skill .claude/skills/github-gate/SKILL.md.

- A gate is one run of `gate.yml` (workflow_dispatch) for a named commit on main, started on my go. A push to main
  also runs static checks and unit tests; that run is not a gate.
- After my go, and only for that gate, Claude Code may run `gh workflow run gate.yml`, `gh run list`, `gh run view`
  and `gh run download` for that run, and `gh run cancel` for a run it started. It waits with a polling loop of
  `gh run view` (every 2 minutes, at most 150 minutes, as in the github-gate skill). Anything else on GitHub
  (`gh run rerun`, changing the workflow on main, repository or Actions settings, secrets) needs asking first.
- Standard GitHub-hosted runners only (`ubuntu-24.04`, `macos-26`: free for a public repo); never larger runners.
  The workflow has a read-only token and uses no secrets.
- The repo is public, so a run's logs and artifacts are public. A gate needs nothing from gift.local/; the privacy
  guard fails a job if a gift.local path, a restore file or a personal first-run link is present.
- Perf is report-only: shared runners have noisy frame timing, and Juno's exclusive-node baselines (job 581395) do not
  transfer. Perf numbers from GitHub are labelled with their machine in PROGRESS.md.
- Stop rules: never raise a limit or timeout, add retries, skip or weaken a test, or rerun until green to get a pass. A
  failure is fixed in the code (or in the test, if the test is wrong, with the reason written down), and the gate runs
  again on the new commit.

## Juno (the university's SLURM cluster; account ends 2026-12-18, no more gates)

Juno ran the gate and the batch studies (bot calibration, puzzle verification) until December 2026; hpc/ (hpc/README.md)
and .claude/skills/juno-gate/SKILL.md are kept for reference. Perf numbers from Juno are regression baselines for the code
on a headless Linux node, not user-experience measurements; the Key measurements in PROGRESS.md say which machine each
number is from. Until the account is gone, any ssh to Juno needs my go, and these rules still hold:

Juno safety rules (these override anything else):

- One folder only. Everything created on Juno lives under ~/work/wizard-chess-hpc/ (subfolders: repo/, results/, cache/ for
  Apptainer and npm caches, image/). Temporary job files go only in ~/scratch/wizard-chess-hpc/<job-id>/. Never write, move, or
  delete anything outside those two folders. Read-only access to system locations (/etc, /usr, /opt, the module system's own
  paths) is fine, since those are not the user's files. Never read or touch anything else of the user's: other files in the home
  folder (dotfiles, ~/.ssh, ~/.conda), other projects in ~/work, or anything else in ~/scratch.
- No conda. Don't use, create, modify, or activate any conda environment; Node comes from the Playwright container. Every job
  script starts with #SBATCH --export=NONE and runs the container with apptainer exec --cleanenv, so an active conda environment
  can't leak in.
- Don't modify the account setup: ~/.bashrc, ~/.bash_profile, ~/.ssh, ~/.conda, ~/.condarc, module defaults, or anything else in
  the home folder.
- Every script sources the shared hpc/lib/paths.sh, which defines the root folder and the safe delete helper (wc_rm_tree). The
  helper refuses any path that isn't inside ~/work/wizard-chess-hpc/ or ~/scratch/wizard-chess-hpc/, and refuses empty or unset
  variables. Never use rm -rf directly.
- Jobs are named with the prefix wc- . Only cancel jobs submitted in this project (wc- jobs); never touch other jobs.
- Over ssh, run only: sbatch, squeue, sacct, scancel (wc- jobs only), mfsgetquota, mkdir -p / ls / cat inside the project folders,
  and git pull inside ~/work/wizard-chess-hpc/repo. Anything else, ask first. Use a timeout on every ssh command.
- Keep total usage under 50 GB and 300k files. Check mfsgetquota before setup and after the first npm ci, and report both numbers.
- Request only the resources a job needs (fairshare charges what is requested), never GPUs, at most 4 running jobs.