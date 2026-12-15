// Reports of the GitHub gate (.github/workflows/gate.yml). No dependencies.
//
//   node scripts/ci/gate-report.mjs job <results dir>
//       summary.md and job-result.json for one job (also appended to $GITHUB_STEP_SUMMARY when set); exit 0
//   node scripts/ci/gate-report.mjs verdict <results dir>
//       exit 1 unless that job passed on its own (static-unit, e2e; perf is report-only and always passes)
//   node scripts/ci/gate-report.mjs combine <dir of result-* folders> --sha <sha> --event <event>
//                                    --jobs <json list of gating job ids> [--advisory <json list of advisory job ids>]
//       the whole run: summary.md and gate.json in <dir>, the summary also in $GITHUB_STEP_SUMMARY; exit 0 only on PASS
//       (the advisory jobs, macOS webkit-iphone, are reported apart and never count)
//   node scripts/ci/gate-report.mjs baseline <Juno perf results dir>
//       prints the perf baseline JSON (how scripts/ci/juno-perf-baseline.json was made from job 581395)
//
// The logic is in gate-lib.mjs. A results dir holds meta.json, steps.tsv, privacy.tsv, repo-changes.txt and the
// reports (playwright-report.json, vitest-report.json, perf-<script>.log).
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { combine, combinedSummary, jobResult, jobSummary, perfMetrics } from './gate-lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
const readJson = (file) => {
  const text = read(file);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const knownFlakes = () => readJson(path.join(HERE, 'known-flakes.json'))?.flakes ?? [];
const baseline = () => readJson(path.join(HERE, 'juno-perf-baseline.json'));
const perfLogs = (dir) =>
  Object.fromEntries(['drag', 'review', 'tasks', 'memory'].map((s) => [s, read(path.join(dir, `perf-${s}.log`))]));
const appendStepSummary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
};
const option = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
};

function loadJob(dir) {
  return jobResult({
    meta: readJson(path.join(dir, 'meta.json')),
    stepsText: read(path.join(dir, 'steps.tsv')),
    repoChanges: read(path.join(dir, 'repo-changes.txt')),
    privacyText: read(path.join(dir, 'privacy.tsv')),
    playwright: readJson(path.join(dir, 'playwright-report.json')),
    vitest: readJson(path.join(dir, 'vitest-report.json')),
    perfLogs: perfLogs(dir),
  });
}

function usage() {
  console.error('usage: node scripts/ci/gate-report.mjs job|verdict|combine|baseline <dir> [options]');
  process.exit(2);
}

const [mode, dir] = process.argv.slice(2);
if (!mode || !dir || !fs.existsSync(dir)) usage();

if (mode === 'job') {
  const result = loadJob(dir);
  const summary = jobSummary(result, { knownFlakes: knownFlakes(), baseline: baseline() });
  fs.writeFileSync(path.join(dir, 'summary.md'), summary);
  fs.writeFileSync(path.join(dir, 'job-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  appendStepSummary(summary);
  process.stdout.write(summary);
} else if (mode === 'verdict') {
  const result = loadJob(dir);
  if (!result.ok) {
    console.error(`${result.id}: not ok:\n${result.problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`${result.id}: ok`);
} else if (mode === 'combine') {
  const sha = option('sha');
  const event = option('event');
  const jobsText = option('jobs');
  if (!sha || !event || !jobsText) usage();
  const expected = JSON.parse(jobsText);
  const advisory = JSON.parse(option('advisory') || '[]');
  // Each downloaded artifact is a folder of its own; a single one may also have landed in <dir> itself
  const folders = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(dir, e.name));
  const results = [dir, ...folders].filter((d) => fs.existsSync(path.join(d, 'meta.json'))).map(loadJob);
  const outcome = combine({ results, expected, advisory, sha, event, knownFlakes: knownFlakes() });
  const summary = combinedSummary(outcome, results, baseline());
  fs.writeFileSync(path.join(dir, 'summary.md'), summary);
  fs.writeFileSync(
    path.join(dir, 'gate.json'),
    `${JSON.stringify({ ...outcome, jobs: results.map(({ id, ok, problems, tests, meta }) => ({ id, ok, problems, meta, tests: tests ? { ...tests, passedKeys: undefined } : null })) }, null, 2)}\n`,
  );
  appendStepSummary(summary);
  process.stdout.write(summary);
  process.exit(outcome.verdict === 'PASS' ? 0 : 1);
} else if (mode === 'baseline') {
  const meta = readJson(path.join(dir, 'meta.json'));
  const out = {
    source: `Juno job ${meta?.jobId ?? '?'}, commit ${String(meta?.commit ?? '?').slice(0, 10)}, ${String(meta?.startedAt ?? '?').slice(0, 10)}`,
    machine: 'exclusive 64-CPU node, headless Chromium, no display (software 60 Hz timer)',
    metrics: perfMetrics(perfLogs(dir)),
  };
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
} else {
  usage();
}
