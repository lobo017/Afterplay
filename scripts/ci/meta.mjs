// The gate's trust check at the start of a job (.github/workflows/gate.yml), in place of Juno's meta.json: records
// which commit this job tests and fails if the checkout is not the commit the run asked for.
//
//   node scripts/ci/meta.mjs <checkout dir> <results dir>
//
// From the environment: GATE_JOB, GATE_KIND (static-unit | e2e | perf), GATE_SHA (the commit the run tests), and for
// an e2e job GATE_PROJECT, GATE_OS, GATE_RUN, GATE_RUNNER; plus the runner's own GITHUB_* / RUNNER_* / Image* values.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const [app, results] = process.argv.slice(2);
if (!app || !results) {
  console.error('usage: node scripts/ci/meta.mjs <checkout dir> <results dir>');
  process.exit(2);
}
const env = process.env;
const git = spawnSync('git', ['-C', app, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
const testedSha = git.status === 0 ? git.stdout.trim() : '';
const subject = spawnSync('git', ['-C', app, 'log', '-1', '--format=%s'], { encoding: 'utf8' }).stdout?.trim() ?? '';
let playwright = '';
try {
  const lock = JSON.parse(fs.readFileSync(path.join(app, 'package-lock.json'), 'utf8'));
  playwright = lock.packages?.['node_modules/@playwright/test']?.version ?? '';
} catch {
  // no lockfile: left empty, and the build steps fail on their own
}

const meta = {
  job: env.GATE_JOB ?? '',
  kind: env.GATE_KIND ?? '',
  ...(env.GATE_PROJECT ? { project: env.GATE_PROJECT, os: env.GATE_OS, run: Number(env.GATE_RUN) } : {}),
  runner: env.GATE_RUNNER || env.ImageOS || env.RUNNER_OS || '',
  imageOS: env.ImageOS ?? '',
  imageVersion: env.ImageVersion ?? '',
  arch: env.RUNNER_ARCH ?? '',
  requestedSha: env.GATE_SHA ?? '',
  testedSha,
  commitSubject: subject,
  event: env.GITHUB_EVENT_NAME ?? '',
  runId: env.GITHUB_RUN_ID ?? '',
  runAttempt: env.GITHUB_RUN_ATTEMPT ?? '',
  node: process.version,
  playwright,
  startedAt: new Date().toISOString(),
};
fs.mkdirSync(results, { recursive: true });
fs.writeFileSync(path.join(results, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
console.log(JSON.stringify(meta, null, 2));
if (!meta.requestedSha || meta.requestedSha !== testedSha) {
  console.error(
    `trust check: the checkout is ${testedSha || '(none)'}, not the requested ${meta.requestedSha || '(none)'}`,
  );
  process.exit(1);
}
