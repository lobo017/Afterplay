// The gate's privacy guard (.github/workflows/gate.yml). The repo is public, and so are a run's logs and artifacts:
// a gate needs nothing personal, and this fails the job if anything personal is present anyway. It prints the rule
// and a count, never a path, since a personal first-run link's name is itself personal.
//
//   node scripts/ci/privacy-guard.mjs checkout  --app <checkout> --results <dir>
//       no gift.local/ in the checkout; no tracked gift.local/, *.local.json, restore file or uncommitted start link;
//       WC_RESTORE_FILE not set
//   node scripts/ci/privacy-guard.mjs dist      --app <checkout> --results <dir>
//       dist/ holds only the committed first-run links (a build:local would add personal ones) and no restore file
//   node scripts/ci/privacy-guard.mjs artifacts --app <checkout> --results <dir> [--include <dir>]...
//       the same rules over every file that is about to be uploaded
//
// Each run appends "<phase><TAB><number of problems>" to <results>/privacy.tsv; exit 1 if there is a problem.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { committedSlugs, pathProblems } from './gate-lib.mjs';

const args = process.argv.slice(2);
const phase = args[0];
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const includes = args.flatMap((a, i) => (a === '--include' && args[i + 1] ? [args[i + 1]] : []));
const app = option('app');
const results = option('results');
if (!['checkout', 'dist', 'artifacts'].includes(phase) || !app || !results) {
  console.error('usage: node scripts/ci/privacy-guard.mjs checkout|dist|artifacts --app <dir> --results <dir>');
  process.exit(2);
}

/** Every file under `dir`, as paths relative to `base` with forward slashes; links are not followed. */
function walk(dir, base) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

const git = spawnSync('git', ['-C', app, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (git.status !== 0) {
  console.error(`privacy guard: git ls-files failed in the checkout (${git.stderr.trim()})`);
  process.exit(2);
}
const tracked = git.stdout.split('\0').filter(Boolean);
const slugs = committedSlugs(tracked);

const problems = [];
if (phase === 'checkout') {
  if (fs.existsSync(path.join(app, 'gift.local')))
    problems.push({ rule: 'gift.local/ exists in the checkout', count: 1 });
  problems.push(...pathProblems(tracked, slugs));
  if (process.env.WC_RESTORE_FILE) problems.push({ rule: 'WC_RESTORE_FILE is set', count: 1 });
} else if (phase === 'dist') {
  const files = walk(path.join(app, 'dist'), app);
  if (files.length === 0) problems.push({ rule: 'dist/ is missing or empty (the build did not run)', count: 1 });
  problems.push(...pathProblems(files, slugs));
} else {
  const dirs = [results, ...includes];
  problems.push(
    ...pathProblems(
      dirs.flatMap((d) => walk(d, d)),
      slugs,
    ),
  );
}

const count = problems.reduce((n, p) => n + p.count, 0);
fs.mkdirSync(results, { recursive: true });
fs.appendFileSync(path.join(results, 'privacy.tsv'), `${phase}\t${count}\n`);
if (count) {
  console.error(`privacy guard (${phase}): ${count} problem(s); paths are not shown, since they may be personal:`);
  for (const p of problems) console.error(`- ${p.rule}: ${p.count}`);
  console.error(`committed first-run links: ${slugs.join(', ') || 'none'}`);
  process.exit(1);
}
console.log(`privacy guard (${phase}): ok (committed first-run links: ${slugs.join(', ') || 'none'})`);
