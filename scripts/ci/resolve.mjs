// The gate's first job (.github/workflows/gate.yml): which commit the run tests, its Playwright version and the e2e
// matrix. Run in a full clone (fetch-depth 0) of the repo. Reads the inputs from the environment (never from the
// command line, so an input cannot become shell code):
//   GATE_EVENT      workflow_dispatch or push
//   GATE_COMMIT     dispatch input: a commit id (7-40 hex digits) or empty for the head of main
//   GATE_IPHONE     dispatch input: both (ubuntu gating + macOS advisory) or ubuntu
//   GITHUB_SHA      the pushed commit (push)
// Writes sha, short, android, pw, matrix_ubuntu, matrix_macos, has_macos, jobs (gating) and advisory to $GITHUB_OUTPUT (and
// prints them).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';
import { advisoryJobs, buildMatrix, configHasAndroid, expectedJobs, splitMatrix } from './gate-lib.mjs';

const git = (...args) => {
  const res = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: res.status === 0, out: res.stdout.trim(), err: res.stderr.trim() };
};
const fail = (message) => {
  console.error(`resolve: ${message}`);
  process.exit(1);
};

const event = process.env.GATE_EVENT ?? '';
const input = (process.env.GATE_COMMIT ?? '').trim();
const iphone = (process.env.GATE_IPHONE ?? '').trim() || 'both';

let sha;
if (event === 'workflow_dispatch') {
  if (input && !/^[0-9a-f]{7,40}$/i.test(input)) fail('the commit input must be 7 to 40 hex digits, or empty for main');
  const found = git('rev-parse', '--verify', '--quiet', `${input || 'origin/main'}^{commit}`);
  if (!found.ok) fail(`no commit ${input || 'origin/main'} in the repo`);
  sha = found.out;
  if (!git('merge-base', '--is-ancestor', sha, 'origin/main').ok) fail(`${sha} is not on main`);
} else if (event === 'push') {
  sha = process.env.GITHUB_SHA ?? '';
  if (!/^[0-9a-f]{40}$/.test(sha)) fail('GITHUB_SHA is missing');
} else {
  fail(`unsupported event ${JSON.stringify(event)}`);
}

const lock = git('show', `${sha}:package-lock.json`);
if (!lock.ok) fail('the commit has no package-lock.json');
const pw = JSON.parse(lock.out).packages?.['node_modules/@playwright/test']?.version;
if (!pw || !/^\d+\.\d+\.\d+$/.test(pw)) fail('no @playwright/test version in package-lock.json');

// chromium-android only where the tested commit's Playwright config has it (gates on older commits keep working)
const config = git('show', `${sha}:playwright.config.ts`);
if (!config.ok) fail('the commit has no playwright.config.ts');
const android = configHasAndroid(config.out);

let matrix;
try {
  matrix = buildMatrix(iphone, { android });
} catch (err) {
  fail(err.message);
}
const outputs = {
  sha,
  short: sha.slice(0, 10),
  android: String(android),
  pw,
  matrix_ubuntu: JSON.stringify(splitMatrix(matrix).ubuntu),
  matrix_macos: JSON.stringify(splitMatrix(matrix).macos),
  has_macos: String(event === 'workflow_dispatch' && splitMatrix(matrix).macos.include.length > 0),
  jobs: JSON.stringify(expectedJobs(event, matrix)),
  advisory: JSON.stringify(advisoryJobs(event, matrix)),
};
for (const [k, v] of Object.entries(outputs)) console.log(`${k}=${v}`);
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(outputs)
      .map(([k, v]) => `${k}=${v}\n`)
      .join(''),
  );
}
