---
name: github-gate
description: Run the gate for a commit on GitHub Actions - check gh auth, push, start .github/workflows/gate.yml (static checks, unit, e2e chromium/webkit/webkit-iphone/chromium-android x2, report-only perf), wait, verify and report the results, then deploy a preview. Use when asked to "run the gate", "gate this commit" or to gate a stage or phase. Only on the owner's go for that gate.
---

# GitHub gate

The gate for a commit is one run of `.github/workflows/gate.yml` (tooling in `scripts/ci/`), then a preview deploy. It
replaced the Juno gate (`.claude/skills/juno-gate/SKILL.md`, reference only). The rules are in `AGENTS.md` ("The gate"),
which override anything here. Read it before the first `gh` command of a session.

## Rules that always apply

- **Only on the owner's go**, for a named commit. The go covers this one gate: `gh workflow run gate.yml`, and `gh run
  list` / `view` / `download` for that run, and `gh run cancel` for a run you started. Anything else on GitHub
  (`gh run rerun`, editing the workflow, repository or Actions settings, secrets) needs asking first.
- **Every `gh` command has a timeout** (`timeout 60 gh …`, or the Bash tool's `timeout`), and runs non-interactively.
- The repo is public: logs and artifacts are public. Never pass anything personal as an input, and never print a
  personal link's name.
- **Stop rules:** never raise a limit or timeout, add retries, weaken or skip a test, or rerun until green to get a
  pass. A failure is fixed in the code (or in the test, if the test is wrong, with the reason written down), and the
  gate runs again on the new commit. A rerun of an infrastructure failure (runner lost, download failed) needs asking.

## 1. gh auth

```
timeout 30 gh auth status
```

It must show the owner's account (`lobo017`) logged in to github.com, and token scopes that include `repo` and
`workflow` (`workflow` is needed to push a change under `.github/workflows/`). If not, stop and give the owner this
command to run (it opens a browser; `!` runs it in this session):

```
! gh auth login --hostname github.com --git-protocol https --web --scopes repo,workflow
```

(Only a missing scope on the right account: `! gh auth refresh --hostname github.com --scopes repo,workflow`.)

## 2. Push

The workflow tests commits on main, so the commit must be pushed. Pushing to `origin main` is allowed only when
nothing personal goes with it, and only as the standing push rules allow (otherwise ask):

1. `git status --short` is clean (or holds only files meant to stay uncommitted).
2. `git diff --stat origin/main..HEAD` and `git log origin/main..HEAD`: no path under `gift.local/`, no `*.local.json`,
   no real name, username, email address or message in a diff or a commit message. When unsure, grep the diff for the
   strings in `gift.local/` without printing them.
3. `git push origin main`. If a check fails, do not push: tell the owner.

Then `git fetch origin` and `git merge-base --is-ancestor <sha> origin/main` (exit 0). Note the full commit:
`git rev-parse <commit>`.

## 3. Start

```
timeout 60 gh workflow run gate.yml --ref main -f commit=<full sha> [-f iphone_runner=both|ubuntu]
```

`iphone_runner` defaults to `both`: every project runs twice on ubuntu-24.04 inside the pinned Playwright image of the
tested commit (`mcr.microsoft.com/playwright:v<version>-noble`, the image Juno used: its browsers, fonts and Node), and
webkit-iphone also runs twice on macOS as **advisory** (reported under "macOS (advisory)", never in the verdict).
chromium-android (a Pixel 7, a subset of the specs) runs only when the tested commit's `playwright.config.ts` names it;
its jobs run as root in the container only to install `fonts-roboto`, and its font guard
(`tests/e2e/android-fonts.spec.ts`) must pass there, not skip.
`ubuntu` leaves the macOS jobs out. Find the run by its name (`Gate <commit> (<iphone_runner>)`):

```
timeout 60 gh run list --workflow gate.yml --event workflow_dispatch --limit 5 --json databaseId,displayTitle,status,createdAt
```

Record the run id.

## 4. Wait

Wait in the background with a polling loop: `gh run view` every 2 minutes, with an overall limit of 150 minutes (an
e2e job takes 25–55 min; the whole run about 55 min). Do not use `gh run watch`: in the first trial it exited 1 after
about 19 minutes while the run was still going.

```
id=<run id>; end=$(( $(date +%s) + 9000 ))
while [ "$(date +%s)" -lt "$end" ]; do
  s=$(timeout 60 gh run view "$id" --json status --jq .status) || s=error
  [ "$s" = completed ] && break
  sleep 120
done
timeout 60 gh run view "$id" --json status,conclusion --jq '.status + " " + (.conclusion // "")'
```

Run it with the Bash tool's `run_in_background` (a timeout of 9,300 s, above the loop's own limit) and wait for its
notification. The last line prints `completed <conclusion>`; anything else means the limit was reached: report that and
stop (do not cancel or rerun the run without the owner's go). Or stop and let the owner ask for the results.

## 5. Read the results

```
timeout 60 gh run view <run id> --json conclusion,headSha,jobs
timeout 120 gh run download <run id> -n gate-report -D test-results/gate/<run id>
```

`test-results/` is git-ignored. Read `summary.md` (the combined report) and `gate.json` (per job: id, ok, problems,
meta, counts and failures). Only when that is not enough, download one job's result (`-n result-<job id>`) or its
Playwright report and screenshots (`-n report-<job id>`), or read `gh run view <run id> --log-failed`.

## 6. Trust checks

For every job in `gate.json`, before believing its result:

- `meta.testedSha` equals the commit under test (and `requestedSha`); the report job checks this too.
- `repo-changes.txt` was empty (trust "repo unchanged").
- The privacy guard ran and found nothing (checkout, dist, artifacts).

A job whose result fails a trust check, or that has no result, is discarded: it counts as neither a pass nor a fail
(verdict INCOMPLETE). Say so.

## 7. Report

Report in the same shape as the Juno gate:

| job | passed | skipped | failed | time |
|---|---|---|---|---|

- every failure as `spec.ts:line` › title: first error line, with its tag: `[NEW]`, `[known flake, passed in run N]`
  or `[known flake, but it failed in every run]` (from `scripts/ci/known-flakes.json`);
- the verdict: PASS, FAIL (new failures, or only known flakes: the owner's call), or INCOMPLETE;
- macOS (advisory): its counts and failures from the report's own section, kept apart from the verdict;
- perf: the table, labelled **report-only** (a shared GitHub runner; the Juno column is job 581395 on an exclusive node
  and does not transfer). Never call a perf number a pass or a fail.

A failure that happens only on macOS (webkit-iphone, advisory) does not fail the gate, but it is a finding, not a flake,
until shown otherwise: compare both macOS runs and the ubuntu runs; read the error and the Playwright report; then list
it in docs/PROGRESS.md (audit round 2) to fix the app, fix a test tied to Linux fonts or metrics (with the reason
written down), or show the runner is at fault.

Write the result in docs/PROGRESS.md: run id, commit, counts per job, failures, verdict, perf numbers labelled with
their machine.

The gate passes only with the verdict PASS (the advisory macOS jobs do not count), or with only known flakes and the owner's acceptance.

## 8. Preview (only after a passing gate)

```
npm run deploy:preview
npm run check:hosted -- <preview url>
npm run check:hosted -- <preview url> --browser webkit-iphone
```

On PowerShell use `npm.cmd` for any command with flags after `--` (`npm.cmd run deploy:preview -- --with-local-presets`,
`npm.cmd run deploy:production -- --checked <id>`): `npm.ps1` drops the `--`.

Report the preview URL, the build id and both check results, then stop for the owner's check. **Never run
`deploy:production` without the owner's explicit approval of that build.**

## 9. At release time (only with the owner's explicit approval of the build)

```
npm.cmd run deploy:production -- --checked <build id>
npm run check:hosted -- https://afterplay.fun
npm run check:hosted -- https://rohan.afterplay.fun
npm run check:hosted -- https://afterplay-c0x.pages.dev
npm run check:hosted -- <new deployment's unique url>
```

The custom domains are checked too, not only pages.dev: their Cloudflare zone can change headers that pages.dev sends
as `dist/_headers` asks (release 8: the zone's Browser Cache TTL turned `/sw.js`'s `no-cache` into `max-age=14400`,
fixed by setting it to "Respect Existing Headers"). On every host, also compare the served files with `dist/` and the
first-run link files with the release before, without printing the link's name. Record the release in docs/PROGRESS.md
(build, commit, deployment, hosts checked, rollback), then stop.
