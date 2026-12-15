// The logic of the GitHub gate (.github/workflows/gate.yml), kept free of file and process access so the unit tests
// (tests/unit/ci-gate.test.ts) can drive it with invented reports. The command-line parts are gate-report.mjs,
// privacy-guard.mjs and resolve.mjs. The report parsers are ported from hpc/summarize.mjs (the Juno gate's report,
// kept unchanged for reference).

/** The only runner labels the gate may use: GitHub's standard hosted runners (free for a public repo). */
export const UBUNTU_RUNNER = 'ubuntu-24.04';
export const MACOS_RUNNER = 'macos-26';
export const ALLOWED_RUNNERS = [UBUNTU_RUNNER, MACOS_RUNNER];

/** Minutes per e2e job: the job's limit, the test step's limit, and Playwright's own --global-timeout inside it. */
const LIMITS = {
  ubuntu: { job: 90, step: 80, global: 75 },
  macos: { job: 120, step: 110, global: 105 },
};

/** The steps each kind of job records in steps.tsv, in order. A missing step did not finish. */
export const EXPECTED_STEPS = {
  'static-unit': ['typecheck', 'lint', 'format', 'build', 'unit'],
  e2e: ['build', 'e2e'],
  perf: ['build', 'perf-drag', 'perf-review', 'perf-tasks', 'perf-memory'],
};

/** The Android project (Chrome on a Pixel 7), gating on ubuntu since audit round 2. */
export const ANDROID_PROJECT = 'chromium-android';

/**
 * The container user of the ubuntu e2e jobs: the image's ordinary user (1001), as on Juno, except chromium-android,
 * which runs as root only so that it can install Ubuntu's fonts-roboto (the image has no Roboto, and an Android phone
 * sets its text in it). The job is thrown away afterwards, and Playwright runs Chromium without its sandbox either way.
 */
const CONTAINER_USER = '--user 1001 --ipc=host';
const CONTAINER_ROOT = '--user 0 --ipc=host';

/** Whether a commit's playwright.config.ts has the Android project (gates on older commits run without it). */
export function configHasAndroid(configText) {
  return new RegExp(`name:\\s*['"]${ANDROID_PROJECT}['"]`).test(String(configText ?? ''));
}

/**
 * The e2e matrix. Gating, on ubuntu in the pinned Playwright image (as on Juno): chromium, webkit, webkit-iphone and
 * (when the tested commit has it) chromium-android, twice each. Advisory, with iphone_runner "both" (the default):
 * webkit-iphone twice on macOS, whose results are reported under "macOS (advisory)" and never count in the verdict.
 * Each entry carries its own id (the artifact names use it), its limits, its container user and its font setup.
 */
export function buildMatrix(iphoneRunner = 'both', { android = true } = {}) {
  if (!['both', 'ubuntu'].includes(iphoneRunner)) {
    throw new Error(`iphone_runner must be both or ubuntu (got ${JSON.stringify(iphoneRunner)})`);
  }
  const entry = (project, os, run) => {
    const limits = LIMITS[os];
    const isAndroid = project === ANDROID_PROJECT;
    return {
      id: `e2e-${project}-${os}-${run}`,
      project,
      os,
      run,
      runner: os === 'macos' ? MACOS_RUNNER : UBUNTU_RUNNER,
      browser: project.startsWith('chromium') ? 'chromium' : 'webkit',
      advisory: os === 'macos',
      jobMinutes: limits.job,
      stepMinutes: limits.step,
      globalTimeoutMs: limits.global * 60_000,
      containerOptions: os === 'macos' ? '' : isAndroid ? CONTAINER_ROOT : CONTAINER_USER,
      fonts: isAndroid ? 'roboto' : '',
    };
  };
  const include = [];
  const projects = ['chromium', 'webkit', 'webkit-iphone', ...(android ? [ANDROID_PROJECT] : [])];
  for (const project of projects) {
    for (const run of [1, 2]) include.push(entry(project, 'ubuntu', run));
  }
  if (iphoneRunner === 'both') for (const run of [1, 2]) include.push(entry('webkit-iphone', 'macos', run));
  return { include };
}

/** The ubuntu (gating) and macOS (advisory) parts of a matrix, as the workflow's two e2e jobs take them. */
export function splitMatrix(matrix) {
  return {
    ubuntu: { include: matrix.include.filter((e) => !e.advisory) },
    macos: { include: matrix.include.filter((e) => e.advisory) },
  };
}

/** Every job a run must deliver a result for: static-unit always; on a gate (dispatch) also each gating e2e job and perf. */
export function expectedJobs(event, matrix) {
  if (event !== 'workflow_dispatch') return ['static-unit'];
  return ['static-unit', ...matrix.include.filter((e) => !e.advisory).map((e) => e.id), 'perf'];
}

/** The advisory jobs of a run (macOS webkit-iphone): reported, never in the verdict. */
export function advisoryJobs(event, matrix) {
  if (event !== 'workflow_dispatch') return [];
  return matrix.include.filter((e) => e.advisory).map((e) => e.id);
}

// --- helpers --------------------------------------------------------------------------------------
// Colour codes in Playwright's messages (built from a string: a literal ESC in a regex trips the linter)
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
export const firstLine = (text) =>
  String(text ?? '')
    .replace(ANSI, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean) ?? '(no message)';

export const fmtSec = (s) =>
  s >= 3600
    ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`
    : s >= 60
      ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
      : `${Math.round(s)} s`;

export const table = (head, rows) => {
  const line = (cells) => `| ${cells.map((c) => String(c ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
};

/** steps.tsv: one "name<TAB>exit code<TAB>seconds" line per finished step. */
export function parseSteps(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [name, rc, seconds] = l.split('\t');
      return { name, rc: Number(rc), seconds: Number(seconds) };
    });
}

// --- Playwright -----------------------------------------------------------------------------------
function walkPlaywright(suite, titles, out) {
  const here = suite.title && !suite.file ? [...titles, suite.title] : titles;
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const results = t.results ?? [];
      const last = results[results.length - 1];
      out.push({
        file: spec.file ?? suite.file ?? '',
        line: spec.line ?? 0,
        title: [...here, spec.title].join(' › '),
        project: t.projectName ?? '',
        status: t.status, // expected | unexpected | flaky | skipped
        message: firstLine(last?.error?.message ?? last?.errors?.[0]?.message),
        ms: results.reduce((n, r) => n + (r.duration ?? 0), 0),
      });
    }
  }
  for (const child of suite.suites ?? []) walkPlaywright(child, here, out);
}

/** Counts, every failed test and the runner errors of a Playwright JSON report. */
export function summarizePlaywrightReport(report) {
  const tests = [];
  for (const s of report?.suites ?? []) walkPlaywright(s, [], tests);
  const count = (s) => tests.filter((t) => t.status === s).length;
  return {
    total: tests.length,
    passed: count('expected'),
    failed: count('unexpected') + count('flaky'),
    skipped: count('skipped'),
    durationSec: (report?.stats?.duration ?? 0) / 1000,
    failures: tests
      .filter((t) => t.status === 'unexpected' || t.status === 'flaky')
      .map(({ file, line, title, status, message }) => ({ file, line, title, status, message })),
    passedKeys: tests.filter((t) => t.status === 'expected').map((t) => `${t.file} › ${t.title}`),
    runnerErrors: (report?.errors ?? []).map((e) => firstLine(e.message)),
  };
}

// --- vitest ---------------------------------------------------------------------------------------
const baseName = (p) =>
  String(p ?? '')
    .split(/[\\/]/)
    .pop();

export function summarizeVitestReport(report) {
  const failures = [];
  for (const file of report?.testResults ?? []) {
    const failedTests = (file.assertionResults ?? []).filter((a) => a.status === 'failed');
    for (const a of failedTests) {
      failures.push({ file: baseName(file.name), title: a.fullName, message: firstLine(a.failureMessages?.[0]) });
    }
    if (file.status === 'failed' && failedTests.length === 0) {
      failures.push({ file: baseName(file.name), title: '(file failed to run)', message: firstLine(file.message) });
    }
  }
  return {
    total: report?.numTotalTests ?? 0,
    passed: report?.numPassedTests ?? 0,
    failed: report?.numFailedTests ?? 0,
    skipped: (report?.numPendingTests ?? 0) + (report?.numTodoTests ?? 0),
    failures,
  };
}

// --- perf logs ------------------------------------------------------------------------------------
/** The JSON block a perf script prints after its header line. */
export function jsonAfter(text, header) {
  const at = text.indexOf(header);
  if (at === -1) return null;
  const rest = text.slice(at + header.length);
  const start = rest.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < rest.length; i++) {
    const c = rest[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(rest.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const PERF_SCRIPTS = ['drag', 'review', 'tasks', 'memory'];

/**
 * The numbers of the four perf logs as a flat list of { key, label, value }, so a run and the Juno baseline (made
 * from Juno's logs by the same function) line up row by row. Nothing here is compared with a limit.
 */
export function perfMetrics(logs) {
  const out = [];
  const add = (key, label, value) => out.push({ key, label, value: value ?? '' });

  const drag = logs.drag ? jsonAfter(logs.drag, 'Perf Report (perf:drag)') : null;
  if (drag) {
    add(
      'drag.floor',
      'drag: blank page p50 / p95 ms',
      `${drag.environmentFloor?.p50FrameMs} / ${drag.environmentFloor?.p95FrameMs}`,
    );
    add('drag.startup', 'drag: start-up ms', drag.startupInteractiveMs);
    add('drag.idle', 'drag: idle rAF in 500 ms', drag.idleRafCallbacksIn500Ms);
    for (const [name, v] of Object.entries(drag)) {
      if (name === 'environmentFloor' || !v || typeof v !== 'object' || !('p95FrameMs' in v)) continue;
      add(`drag.${name}.frames`, `drag ${name}: p95 / p99 ms`, `${v.p95FrameMs} / ${v.p99FrameMs ?? ''}`);
      add(
        `drag.${name}.dropped`,
        `drag ${name}: dropped frames · long tasks`,
        `${v.droppedFrames ?? ''} · ${v.longTaskCount ?? ''}`,
      );
      add(`drag.${name}.main`, `drag ${name}: main thread ms per frame`, v.mainThread?.busyMsPerFrame);
      if (v.inputLatencyMs !== undefined) add(`drag.${name}.input`, `drag ${name}: input ms`, v.inputLatencyMs);
    }
  }

  if (logs.review) {
    for (const line of logs.review.split(/\r?\n/)) {
      const cells = line.split('|').map((c) => c.trim());
      // | Scenario | Threads | Review time | Mean / min depth | … | p95 / p99 frame | Dropped | Long tasks | …
      if (cells.length < 13 || !/\(round \d+\)/.test(cells[1] ?? '')) continue;
      const threads = (cells[2] ?? '').split(' ')[0];
      add(
        `review.${cells[1]}.${threads}`,
        `review ${cells[1]}, ${threads} thread(s): time · depth · p95/p99 frame`,
        `${cells[3]} · ${cells[4]} · ${cells[9]}`,
      );
    }
  }

  if (logs.tasks) {
    const lines = logs.tasks.split(/\r?\n/);
    const total = lines.map((l) => l.match(/^tasks of 50 ms or more after page load: (\d+)/)).find(Boolean);
    if (total) add('tasks.count', 'tasks: tasks of 50 ms or more after page load', Number(total[1]));
    const long = lines.filter((l) => l.startsWith('LONG')).map((l) => l.replace(/^LONG\s+/, ''));
    if (total || long.length)
      add('tasks.long', 'tasks: flows with a long task', long.length ? long.join('; ') : 'none');
  }

  const memory = logs.memory ? jsonAfter(logs.memory, 'Memory report (perf:memory)') : null;
  if (memory) {
    add('memory.slope', 'memory: heap KB per game', memory.heapSlopeKbPerGame);
    add('memory.heap', 'memory: heap growth MB', memory.heapGrowthMB);
    add(
      'memory.dom',
      'memory: DOM growth · reachable DOM growth',
      `${JSON.stringify(memory.domCounterGrowth)} · ${JSON.stringify(memory.reachableDomGrowth)}`,
    );
    add('memory.listeners', 'memory: listener growth', JSON.stringify(memory.listenerGrowth));
  }
  return out;
}

/** How a perf script ended, in words that never say passed or failed. */
export function perfOutcome(step, log) {
  if (!step) return 'did not finish';
  const abort = String(log ?? '')
    .split(/\r?\n/)
    .find((l) => l.startsWith('[abort]'));
  if (abort) return `aborted: ${abort.replace(/^\[abort\]\s*/, '')}`;
  if (step.rc === 0) return 'completed';
  return `ended with exit code ${step.rc}`;
}

export const PERF_NOTE =
  'Shared GitHub runner (4-vCPU VM, headless, no display): frame timing is noisy. The Juno column is job 581395 ' +
  '(an exclusive 64-CPU node, commit `4e21830`); its numbers do not transfer, and nothing here is ' +
  'compared with a limit.';

/** The perf section: this run beside the Juno baseline, with no verdict of any kind. */
export function perfSection(perf, baseline) {
  const md = ['### Perf: report only, not part of the verdict', '', PERF_NOTE, ''];
  if (!perf) {
    md.push('No perf result in this run.');
    return md;
  }
  md.push(
    table(
      ['script', 'outcome'],
      PERF_SCRIPTS.map((s) => [`perf:${s}`, perf.outcomes?.[s] ?? 'did not finish']),
    ),
    '',
  );
  const base = new Map((baseline?.metrics ?? []).map((m) => [m.key, m.value]));
  const keys = new Set(perf.metrics.map((m) => m.key));
  const rows = perf.metrics.map((m) => [m.label, m.value, base.has(m.key) ? base.get(m.key) : '(none)']);
  for (const m of baseline?.metrics ?? []) if (!keys.has(m.key)) rows.push([m.label, '(not measured)', m.value]);
  md.push(table(['metric', 'this run', 'Juno 581395'], rows));
  return md;
}

// --- known flakes ---------------------------------------------------------------------------------
/** A failure is on the known list when the file matches and either the line or the title fragment does. */
export function knownFlakeFor(failure, project, knownFlakes) {
  return (
    knownFlakes.find(
      (k) =>
        k.file === failure.file &&
        (k.projects ?? []).includes(project) &&
        (k.line === failure.line || (k.titleIncludes && failure.title.includes(k.titleIncludes))),
    ) ?? null
  );
}

// --- one job --------------------------------------------------------------------------------------
/**
 * The result of one job from its results folder's contents: steps, trust checks, privacy guard, test counts and
 * failures. `ok` says whether this job alone passed (perf jobs are always ok: they are report-only).
 */
export function jobResult({ meta, stepsText, repoChanges, privacyText, playwright, vitest, perfLogs }) {
  const kind = meta?.kind ?? 'unknown';
  const steps = parseSteps(stepsText);
  const expected = EXPECTED_STEPS[kind] ?? [];
  const missingSteps = expected.filter((n) => !steps.some((s) => s.name === n));
  const failedSteps = steps.filter((s) => s.rc !== 0).map((s) => s.name);
  const privacy = parsePrivacy(privacyText);

  const trust = {
    commitMatches: Boolean(meta?.requestedSha) && meta.requestedSha === meta.testedSha,
    repoUnchanged: repoChanges !== null && repoChanges !== undefined && String(repoChanges).trim() === '',
    privacyOk: privacy.phases.length > 0 && privacy.problems === 0,
    privacyPhases: privacy.phases,
  };

  const result = { id: meta?.job ?? 'unknown', kind, meta: meta ?? null, steps, missingSteps, failedSteps, trust };
  if (kind === 'e2e') result.tests = playwright ? summarizePlaywrightReport(playwright) : null;
  if (kind === 'static-unit') result.tests = vitest ? summarizeVitestReport(vitest) : null;
  if (kind === 'perf') {
    result.perf = {
      outcomes: Object.fromEntries(
        PERF_SCRIPTS.map((s) => [
          s,
          perfOutcome(
            steps.find((x) => x.name === `perf-${s}`),
            perfLogs?.[s],
          ),
        ]),
      ),
      metrics: perfMetrics(perfLogs ?? {}),
    };
  }

  const problems = [];
  if (!meta) problems.push('no meta.json');
  if (!trust.commitMatches) problems.push('the commit tested is not the commit requested');
  if (!trust.repoUnchanged) problems.push('the job changed files in the repo (or did not record it)');
  if (!trust.privacyOk) problems.push('privacy guard: a problem was found (or it did not run)');
  if (kind !== 'perf') {
    if (missingSteps.length) problems.push(`steps that did not finish: ${missingSteps.join(', ')}`);
    if (failedSteps.length) problems.push(`failed steps: ${failedSteps.join(', ')}`);
    if (!result.tests) problems.push('no test report was written');
    else if (result.tests.failed > 0) problems.push(`${result.tests.failed} test(s) failed`);
    if (result.tests?.runnerErrors?.length) problems.push(`runner error: ${result.tests.runnerErrors[0]}`);
  }
  result.problems = problems;
  result.ok = kind === 'perf' ? true : problems.length === 0;
  return result;
}

/** privacy.tsv: "phase<TAB>number of problems" per guard run. */
export function parsePrivacy(text) {
  const rows = String(text ?? '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split('\t'));
  return { phases: rows.map((r) => r[0]), problems: rows.reduce((n, r) => n + (Number(r[1]) || 0), 0) };
}

function stepRows(result) {
  const perf = result.kind === 'perf';
  return result.steps.map((s) => [
    s.name,
    s.rc === 0 ? (perf ? 'completed' : 'ok') : perf ? `ended with exit code ${s.rc}` : `FAILED (${s.rc})`,
    fmtSec(s.seconds),
  ]);
}

function jobTitle(result) {
  const m = result.meta ?? {};
  const where = [m.runner, m.imageVersion ? `image ${m.imageVersion}` : '', m.arch].filter(Boolean).join(', ');
  return `${result.id}${where ? ` (${where})` : ''}, commit \`${String(m.testedSha ?? '?').slice(0, 10)}\``;
}

function trustLine(result) {
  const t = result.trust;
  return (
    `Trust: commit ${t.commitMatches ? 'matches' : 'DOES NOT MATCH'}; repo ${t.repoUnchanged ? 'unchanged' : 'CHANGED or not recorded'}; ` +
    `privacy guard ${t.privacyOk ? `ok (${t.privacyPhases.join(', ')})` : 'PROBLEM or did not run'}`
  );
}

function countsLine(tests, kindLabel) {
  if (!tests) return `**${kindLabel}:** no report was written`;
  const dur = tests.durationSec ? `, ${fmtSec(tests.durationSec)}` : '';
  return `**${kindLabel}:** ${tests.passed} passed, ${tests.failed} failed, ${tests.skipped} skipped (${tests.total} tests${dur})`;
}

/** The summary of one job (its GITHUB_STEP_SUMMARY and summary.md). */
export function jobSummary(result, { knownFlakes = [], baseline = null } = {}) {
  const md = [`### ${jobTitle(result)}`, ''];
  if (result.kind === 'perf') {
    md.push(table(['step', 'outcome', 'time'], stepRows(result)), '', trustLine(result), '');
    md.push(...perfSection(result.perf, baseline));
    return md.join('\n') + '\n';
  }
  md.push(
    countsLine(result.tests, result.kind === 'e2e' ? `Playwright (${result.meta?.project})` : 'Unit tests (vitest)'),
    '',
  );
  md.push(table(['step', 'exit', 'time'], stepRows(result)));
  if (result.missingSteps.length) md.push('', `Did not finish: ${result.missingSteps.join(', ')}`);
  md.push('', trustLine(result));
  for (const e of result.tests?.runnerErrors ?? []) md.push(`- runner error: ${e}`);
  if (result.tests?.failures?.length) {
    md.push('', 'Failures:');
    for (const f of result.tests.failures) {
      const where = result.kind === 'e2e' ? `${f.file}:${f.line}` : f.file;
      const known = result.kind === 'e2e' && knownFlakeFor(f, result.meta?.project, knownFlakes);
      md.push(`- \`${where}\` › ${f.title}: ${f.message} ${known ? '[known flake]' : '[NEW]'}`);
    }
  }
  return md.join('\n') + '\n';
}

// --- the whole run --------------------------------------------------------------------------------
/**
 * Failures of e2e runs, grouped by project and runner: a known flake counts as one only if it passed in another run
 * of its group. Also notes runs whose e2e step failed without a failed test, and groups whose runs differ in total.
 */
function classifyE2e(e2e, knownFlakes) {
  const groups = new Map();
  for (const r of e2e) {
    const key = `${r.meta.project} on ${r.meta.os}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const failures = [];
  const stepWithoutTest = [];
  const totalsDiffer = [];
  for (const [group, runs] of groups) {
    runs.sort((a, b) => a.meta.run - b.meta.run);
    for (const r of runs) {
      for (const f of r.tests.failures) {
        const key = `${f.file} › ${f.title}`;
        const known = knownFlakeFor(f, r.meta.project, knownFlakes);
        const passedIn = runs.filter((o) => o !== r && o.tests.passedKeys.includes(key)).map((o) => o.meta.run);
        const tag =
          known && passedIn.length
            ? `known flake, passed in run ${passedIn.join(', ')}`
            : known
              ? 'known flake, but it failed in every run'
              : 'NEW';
        failures.push({ group, run: r.meta.run, id: r.id, ...f, tag, flake: Boolean(known && passedIn.length) });
      }
      if (r.failedSteps.includes('e2e') && r.tests.failed === 0 && !r.tests.runnerErrors.length) {
        stepWithoutTest.push(`${r.id}: the e2e step failed without a failed test`);
      }
    }
    const totals = new Set(runs.map((r) => r.tests.total));
    if (totals.size > 1) totalsDiffer.push(`${group}: the runs have different totals (${[...totals].join(' vs ')})`);
  }
  return { failures, stepWithoutTest, totalsDiffer };
}

/** Problems of a job's result that make it untrustworthy or unfinished (for the gating jobs: INCOMPLETE). */
function untrusted(id, r, sha) {
  const out = [];
  if (r.meta?.testedSha !== sha)
    out.push(`${id}: tested ${String(r.meta?.testedSha).slice(0, 10)}, not ${sha.slice(0, 10)}`);
  if (!r.trust.commitMatches) out.push(`${id}: the commit tested is not the commit requested`);
  if (!r.trust.repoUnchanged) out.push(`${id}: the job changed files in the repo (or did not record it)`);
  if (r.kind === 'perf') return out;
  if (r.missingSteps.length) out.push(`${id}: did not finish ${r.missingSteps.join(', ')}`);
  if (!r.tests) out.push(`${id}: no test report`);
  for (const e of r.tests?.runnerErrors ?? []) out.push(`${id}: runner error: ${e}`);
  return out;
}

/**
 * The verdict of a run from every job's result.
 * - INCOMPLETE: a gating job is missing, or a trust check failed, or a run did not finish (its result is discarded).
 * - FAIL: a privacy problem (in any job, advisory ones included), a failed static/unit step, or a failed test that is
 *   not a known flake which passed in the other run of its project (reason "new failures"); or only such known flakes
 *   (reason "only known flakes").
 * - PASS: everything else.
 * Perf never counts, and neither do the advisory jobs' tests (macOS webkit-iphone): they are reported apart.
 */
export function combine({ results, expected, advisory = [], sha, event, knownFlakes = [] }) {
  const byId = new Map(results.map((r) => [r.id, r]));
  const incomplete = [];
  const fail = [];
  for (const id of expected) {
    const r = byId.get(id);
    if (!r) {
      incomplete.push(`${id}: no result (the job was cancelled, timed out or ended before writing it)`);
      continue;
    }
    incomplete.push(...untrusted(id, r, sha));
    if (!r.trust.privacyOk) fail.push(`${id}: privacy guard found a problem (or did not run)`);
    if (r.kind === 'perf') continue;
    const nonTestSteps = r.failedSteps.filter((s) => s !== 'e2e' && s !== 'unit');
    if (nonTestSteps.length) fail.push(`${id}: failed steps ${nonTestSteps.join(', ')}`);
    if (r.kind === 'static-unit' && r.tests?.failed) fail.push(`${id}: ${r.tests.failed} unit test(s) failed`);
    if (r.kind === 'static-unit' && r.failedSteps.includes('unit') && r.tests && !r.tests.failed) {
      fail.push(`${id}: the unit step failed without a failed test`);
    }
  }

  const gating = classifyE2e(
    results.filter((r) => r.kind === 'e2e' && expected.includes(r.id) && r.tests),
    knownFlakes,
  );
  fail.push(...gating.stepWithoutTest);
  incomplete.push(...gating.totalsDiffer);
  const newFailures = gating.failures.filter((c) => !c.flake);
  const flakes = gating.failures.filter((c) => c.flake);

  // Advisory jobs: reported, never in the verdict, except a privacy problem (a leak is a leak in any job)
  const advisoryNotes = [];
  for (const id of advisory) {
    const r = byId.get(id);
    if (!r) {
      advisoryNotes.push(`${id}: no result (the job was cancelled, timed out or ended before writing it)`);
      continue;
    }
    advisoryNotes.push(...untrusted(id, r, sha));
    if (!r.trust.privacyOk) fail.push(`${id}: privacy guard found a problem (or did not run)`);
    const nonTestSteps = r.failedSteps.filter((s) => s !== 'e2e');
    if (nonTestSteps.length) advisoryNotes.push(`${id}: failed steps ${nonTestSteps.join(', ')}`);
  }
  const adv = classifyE2e(
    results.filter((r) => r.kind === 'e2e' && advisory.includes(r.id) && r.tests),
    knownFlakes,
  );
  advisoryNotes.push(...adv.stepWithoutTest, ...adv.totalsDiffer);

  let verdict;
  let reason;
  if (incomplete.length) {
    verdict = 'INCOMPLETE';
    reason = 'a result is missing or could not be trusted; it counts as neither a pass nor a fail';
  } else if (fail.length || newFailures.length) {
    verdict = 'FAIL';
    reason = 'new failures';
  } else if (flakes.length) {
    verdict = 'FAIL';
    reason = "only known flakes, each passed in the other run of its project; owner's call";
  } else {
    verdict = 'PASS';
    reason = event === 'workflow_dispatch' ? 'every check passed' : 'static checks and unit tests passed';
  }
  return {
    verdict,
    reason,
    sha,
    event,
    incomplete,
    fail,
    failures: gating.failures,
    expected,
    advisory: { jobs: advisory, notes: advisoryNotes, failures: adv.failures },
  };
}

function jobRows(ids, byId) {
  return ids
    .filter((id) => byId.get(id)?.kind !== 'perf')
    .map((id) => {
      const r = byId.get(id);
      if (!r) return [id, 'no result', '', '', '', ''];
      const t = r.tests;
      const dur = r.steps.find((s) => s.name === 'e2e' || s.name === 'unit')?.seconds;
      return [
        id,
        r.ok ? 'ok' : 'not ok',
        t ? t.passed : '',
        t ? t.skipped : '',
        t ? t.failed : '',
        dur !== undefined ? fmtSec(dur) : '',
      ];
    });
}

const failureLine = (f) => `- ${f.group}, run ${f.run}: \`${f.file}:${f.line}\` › ${f.title}: ${f.message} [${f.tag}]`;

/** The combined summary: the same shape as a Juno gate report, then macOS (advisory), then perf. */
export function combinedSummary(outcome, results, baseline) {
  const gate = outcome.event === 'workflow_dispatch';
  const md = [
    gate
      ? `## Gate on \`${outcome.sha.slice(0, 10)}\`: ${outcome.verdict}`
      : `## Push check (not a gate) on \`${outcome.sha.slice(0, 10)}\`: ${outcome.verdict}`,
    '',
    `**${outcome.verdict}**: ${outcome.reason}.`,
    '',
  ];
  const byId = new Map(results.map((r) => [r.id, r]));
  const head = ['job', 'result', 'passed', 'skipped', 'failed', 'test time'];
  md.push(table(head, jobRows(outcome.expected, byId)));
  if (outcome.incomplete.length) md.push('', 'Incomplete:', ...outcome.incomplete.map((l) => `- ${l}`));
  if (outcome.fail.length) md.push('', 'Failed checks:', ...outcome.fail.map((l) => `- ${l}`));
  if (outcome.failures.length) md.push('', 'Failed tests:', ...outcome.failures.map(failureLine));
  const unit = byId.get('static-unit');
  if (unit?.tests?.failures?.length) {
    md.push('', 'Failed unit tests:');
    for (const f of unit.tests.failures) md.push(`- \`${f.file}\` › ${f.title}: ${f.message}`);
  }
  const adv = outcome.advisory ?? { jobs: [], notes: [], failures: [] };
  if (adv.jobs.length) {
    md.push(
      '',
      '### macOS (advisory)',
      '',
      'webkit-iphone on macOS (SF Pro, the WebKit macOS port): reported for information, not part of the verdict. A ' +
        'failure seen only here is a finding until it is explained.',
      '',
      table(head, jobRows(adv.jobs, byId)),
    );
    if (adv.notes.length) md.push('', 'Notes:', ...adv.notes.map((l) => `- ${l}`));
    if (adv.failures.length) md.push('', 'Failed tests:', ...adv.failures.map(failureLine));
  }
  if (gate) md.push('', ...perfSection(byId.get('perf')?.perf ?? null, baseline));
  return md.join('\n') + '\n';
}

// --- privacy --------------------------------------------------------------------------------------
/**
 * Problems in a list of paths (posix separators): anything from gift.local/, a *.local.json, a restore file, or a
 * file of a first-run link that is not committed. A problem names its rule and never the path, since a personal
 * link's name is itself personal (the gate's logs are public).
 */
export function pathProblems(paths, allowedSlugs) {
  const problems = new Map();
  const add = (rule) => problems.set(rule, (problems.get(rule) ?? 0) + 1);
  for (const raw of paths) {
    const p = String(raw).replace(/\\/g, '/');
    if (/(^|\/)gift\.local(\/|$)/.test(p)) add('a path inside gift.local/');
    if (/\.local\.json$/.test(p)) add('a *.local.json file');
    if (/(^|\/)restore[^/]*\.json$/i.test(p)) add('a restore file (restore*.json)');
    const start = p.match(/(^|\/)start\/([^/]+)\/[^/]+$/);
    if (start && !allowedSlugs.includes(start[2])) add('a file of a first-run link that is not committed');
    if (!start && /(^|\/)(preset|history)\.json$/.test(p)) add('a preset.json or history.json outside a start link');
  }
  return [...problems].map(([rule, count]) => ({ rule, count }));
}

/** The committed first-run links: folders under public/start/ in the tracked files. */
export function committedSlugs(trackedFiles) {
  const slugs = new Set();
  for (const f of trackedFiles) {
    const m = String(f).match(/^public\/start\/([^/]+)\//);
    if (m) slugs.add(m[1]);
  }
  return [...slugs];
}
