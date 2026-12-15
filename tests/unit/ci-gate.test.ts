import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_RUNNERS,
  advisoryJobs,
  ANDROID_PROJECT,
  buildMatrix,
  configHasAndroid,
  combine,
  combinedSummary,
  committedSlugs,
  expectedJobs,
  jobResult,
  jobSummary,
  pathProblems,
  perfMetrics,
  perfOutcome,
  perfSection,
  splitMatrix,
  summarizePlaywrightReport,
  type JobMeta,
  type JobResult,
  type KnownFlake,
} from '../../scripts/ci/gate-lib.mjs';

// The GitHub gate (.github/workflows/gate.yml, scripts/ci/). Every report below is invented.

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const WORKFLOW = fs.readFileSync('.github/workflows/gate.yml', 'utf8');

type Spec = { file: string; line: number; title: string; status: 'expected' | 'unexpected' | 'skipped' };
function playwrightReport(project: string, specs: Spec[]) {
  return {
    suites: [
      {
        title: 'x.spec.ts',
        file: 'x.spec.ts',
        specs: [],
        suites: [
          {
            title: 'a describe block',
            specs: specs.map((s) => ({
              file: s.file,
              line: s.line,
              title: s.title,
              tests: [
                {
                  projectName: project,
                  status: s.status,
                  results:
                    s.status === 'skipped'
                      ? []
                      : [
                          {
                            duration: 1000,
                            error:
                              s.status === 'unexpected'
                                ? { message: '\u001b[31mError: expected 1\u001b[39m\nmore' }
                                : undefined,
                          },
                        ],
                },
              ],
            })),
          },
        ],
      },
    ],
    stats: { duration: 90_000 },
    errors: [],
  };
}

const OK = (title: string, line = 10): Spec => ({ file: 'a.spec.ts', line, title, status: 'expected' });
const FAIL = (title: string, line = 10, file = 'a.spec.ts'): Spec => ({ file, line, title, status: 'unexpected' });

function e2eJob(project: string, os: string, run: number, specs: Spec[], meta: Partial<JobMeta> = {}): JobResult {
  const id = `e2e-${project}-${os}-${run}`;
  return jobResult({
    meta: { job: id, kind: 'e2e', project, os, run, requestedSha: SHA, testedSha: SHA, ...meta },
    stepsText: `build\t0\t20\ne2e\t${specs.some((s) => s.status === 'unexpected') ? 1 : 0}\t1500\n`,
    repoChanges: '',
    privacyText: 'checkout\t0\ndist\t0\nartifacts\t0\n',
    playwright: playwrightReport(project, specs),
  });
}

function unitJob(meta: Partial<JobMeta> = {}, failed = 0): JobResult {
  return jobResult({
    meta: { job: 'static-unit', kind: 'static-unit', requestedSha: SHA, testedSha: SHA, ...meta },
    stepsText: `typecheck\t0\t10\nlint\t0\t12\nformat\t0\t9\nbuild\t0\t24\nunit\t${failed ? 1 : 0}\t58\n`,
    repoChanges: '',
    privacyText: 'checkout\t0\ndist\t0\nartifacts\t0\n',
    vitest: {
      numTotalTests: 12,
      numPassedTests: 10 - failed,
      numFailedTests: failed,
      numPendingTests: 2,
      testResults: failed
        ? [
            {
              name: '/x/tests/unit/a.test.ts',
              status: 'failed',
              assertionResults: [{ status: 'failed', fullName: 'a b', failureMessages: ['boom'] }],
            },
          ]
        : [],
    },
  });
}

function perfJob(): JobResult {
  return jobResult({
    meta: { job: 'perf', kind: 'perf', requestedSha: SHA, testedSha: SHA },
    stepsText: 'build\t0\t20\nperf-drag\t4\t30\n',
    repoChanges: '',
    privacyText: 'checkout\t0\ndist\t0\nartifacts\t0\n',
    perfLogs: { drag: 'header\n[abort] the blank page runs at 19.2 ms, not at the display rate\n' },
  });
}

const FLAKES: KnownFlake[] = [
  { file: 'a.spec.ts', line: 20, titleIncludes: 'the flaky one', projects: ['webkit-iphone'] },
];
const ONE_PROJECT = {
  include: buildMatrix('ubuntu').include.filter((e) => e.project === 'webkit-iphone'),
};

describe('gate matrix', () => {
  it('runs every project twice on ubuntu, and webkit-iphone twice on macOS as advisory by default', () => {
    const ubuntu = [
      'e2e-chromium-ubuntu-1',
      'e2e-chromium-ubuntu-2',
      'e2e-webkit-ubuntu-1',
      'e2e-webkit-ubuntu-2',
      'e2e-webkit-iphone-ubuntu-1',
      'e2e-webkit-iphone-ubuntu-2',
      'e2e-chromium-android-ubuntu-1',
      'e2e-chromium-android-ubuntu-2',
    ];
    const macos = ['e2e-webkit-iphone-macos-1', 'e2e-webkit-iphone-macos-2'];
    const both = buildMatrix();
    expect(both.include.map((e) => e.id)).toEqual([...ubuntu, ...macos]);
    expect(both.include.filter((e) => e.advisory).map((e) => e.id)).toEqual(macos);
    expect(splitMatrix(both).ubuntu.include.map((e) => e.id)).toEqual(ubuntu);
    expect(splitMatrix(both).macos.include.map((e) => e.id)).toEqual(macos);
    expect(buildMatrix('ubuntu').include.map((e) => e.id)).toEqual(ubuntu);
    expect(() => buildMatrix('macos')).toThrow(/both or ubuntu/);
    expect(() => buildMatrix('windows')).toThrow(/both or ubuntu/);
  });

  it('leaves chromium-android out for a commit whose Playwright config does not name it', () => {
    const old = buildMatrix('both', { android: false }).include.map((e) => e.id);
    expect(old).toEqual([
      'e2e-chromium-ubuntu-1',
      'e2e-chromium-ubuntu-2',
      'e2e-webkit-ubuntu-1',
      'e2e-webkit-ubuntu-2',
      'e2e-webkit-iphone-ubuntu-1',
      'e2e-webkit-iphone-ubuntu-2',
      'e2e-webkit-iphone-macos-1',
      'e2e-webkit-iphone-macos-2',
    ]);
    expect(configHasAndroid("projects: [{ name: 'chromium' }, { name: 'chromium-android', use: {} }]")).toBe(true);
    expect(configHasAndroid('projects: [{ name: "chromium-android" }]')).toBe(true);
    expect(configHasAndroid("projects: [{ name: 'chromium' }, { name: 'webkit-iphone' }]")).toBe(false);
    expect(configHasAndroid(fs.readFileSync('playwright.config.ts', 'utf8'))).toBe(true);
  });

  it('runs chromium-android in Chromium as root only to install Roboto; every other container job as user 1001', () => {
    expect(ANDROID_PROJECT).toBe('chromium-android');
    for (const e of buildMatrix('both').include) {
      expect(e.browser, e.id).toBe(e.project.startsWith('chromium') ? 'chromium' : 'webkit');
      if (e.project === ANDROID_PROJECT) {
        expect(e.containerOptions, e.id).toBe('--user 0 --ipc=host');
        expect(e.fonts, e.id).toBe('roboto');
        expect(e.advisory, e.id).toBe(false);
        expect(e.os, e.id).toBe('ubuntu');
      } else {
        expect(e.fonts, e.id).toBe('');
        if (e.os === 'ubuntu') expect(e.containerOptions, e.id).toBe('--user 1001 --ipc=host');
      }
    }
  });

  it('uses only the standard runners, with limits under the 6-hour job limit', () => {
    for (const e of buildMatrix('both').include) {
      expect(ALLOWED_RUNNERS).toContain(e.runner);
      expect(e.stepMinutes).toBeLessThan(e.jobMinutes);
      expect(e.globalTimeoutMs).toBeLessThan(e.stepMinutes * 60_000);
      expect(e.jobMinutes).toBeLessThanOrEqual(360);
    }
    expect(ALLOWED_RUNNERS.some((r) => /large|xlarge|-arm$|intel/.test(r))).toBe(false);
  });

  it('expects static-unit on a push, and every gating job on a gate, with macOS apart as advisory', () => {
    expect(expectedJobs('push', buildMatrix())).toEqual(['static-unit']);
    expect(advisoryJobs('push', buildMatrix())).toEqual([]);
    expect(expectedJobs('workflow_dispatch', buildMatrix())).toEqual([
      'static-unit',
      ...buildMatrix('ubuntu').include.map((e) => e.id),
      'perf',
    ]);
    expect(advisoryJobs('workflow_dispatch', buildMatrix())).toEqual([
      'e2e-webkit-iphone-macos-1',
      'e2e-webkit-iphone-macos-2',
    ]);
    expect(advisoryJobs('workflow_dispatch', buildMatrix('ubuntu'))).toEqual([]);
  });
});

describe('gate reports', () => {
  it('counts a Playwright report and gives each failure as spec:line with its first error line', () => {
    const s = summarizePlaywrightReport(
      playwrightReport('chromium', [OK('one'), FAIL('two', 42), { ...OK('three'), status: 'skipped' }]),
    );
    expect([s.total, s.passed, s.failed, s.skipped, s.durationSec]).toEqual([3, 1, 1, 1, 90]);
    expect(s.failures).toEqual([
      {
        file: 'a.spec.ts',
        line: 42,
        title: 'a describe block › two',
        status: 'unexpected',
        message: 'Error: expected 1',
      },
    ]);
  });

  it('tags a job summary failure as a known flake or as new', () => {
    const job = e2eJob('webkit-iphone', 'macos', 1, [FAIL('the flaky one', 20), FAIL('another', 30)]);
    const md = jobSummary(job, { knownFlakes: FLAKES });
    expect(md).toContain('`a.spec.ts:20` › a describe block › the flaky one: Error: expected 1 [known flake]');
    expect(md).toContain('`a.spec.ts:30` › a describe block › another: Error: expected 1 [NEW]');
    expect(md).toContain('0 passed, 2 failed, 0 skipped (2 tests');
    expect(job.ok).toBe(false);
  });
});

describe('gate verdict', () => {
  const run = (results: JobResult[], expected: string[]) =>
    combine({ results, expected, sha: SHA, event: 'workflow_dispatch', knownFlakes: FLAKES });
  const ids = ['e2e-webkit-iphone-ubuntu-1', 'e2e-webkit-iphone-ubuntu-2'];

  it('passes when every job passed, and perf never counts', () => {
    const out = run(
      [
        unitJob(),
        e2eJob('webkit-iphone', 'ubuntu', 1, [OK('x')]),
        e2eJob('webkit-iphone', 'ubuntu', 2, [OK('x')]),
        perfJob(),
      ],
      expectedJobs('workflow_dispatch', ONE_PROJECT),
    );
    expect(out.verdict).toBe('PASS');
    const md = combinedSummary(out, [unitJob(), perfJob()], { metrics: [] });
    expect(md).toContain('## Gate on `aaaaaaaaaa`: PASS');
    expect(md).toContain('aborted: the blank page runs at 19.2 ms');
  });

  it('calls a known flake that passed in the other run "only known flakes; owner\'s call"', () => {
    const out = run(
      [
        unitJob(),
        e2eJob('webkit-iphone', 'ubuntu', 1, [OK('the flaky one', 20)]),
        e2eJob('webkit-iphone', 'ubuntu', 2, [FAIL('the flaky one', 20)]),
      ],
      ['static-unit', ...ids],
    );
    expect(out.verdict).toBe('FAIL');
    expect(out.reason).toMatch(/only known flakes.*owner's call/);
    expect(out.failures[0]?.tag).toBe('known flake, passed in run 1');
  });

  it('fails a known flake that failed in both runs, and a new failure', () => {
    const both = run(
      [
        unitJob(),
        e2eJob('webkit-iphone', 'ubuntu', 1, [FAIL('the flaky one', 20)]),
        e2eJob('webkit-iphone', 'ubuntu', 2, [FAIL('the flaky one', 20)]),
      ],
      ['static-unit', ...ids],
    );
    expect(both.reason).toBe('new failures');
    expect(both.failures.map((f) => f.tag)).toEqual([
      'known flake, but it failed in every run',
      'known flake, but it failed in every run',
    ]);
    const fresh = run(
      [
        unitJob(),
        e2eJob('webkit-iphone', 'ubuntu', 1, [OK('x'), OK('y', 30)]),
        e2eJob('webkit-iphone', 'ubuntu', 2, [OK('x'), FAIL('y', 30)]),
      ],
      ['static-unit', ...ids],
    );
    expect(fresh.reason).toBe('new failures');
    expect(fresh.failures[0]?.tag).toBe('NEW');
    expect(run([unitJob({}, 1)], ['static-unit']).fail).toEqual(['static-unit: 1 unit test(s) failed']);
  });

  it('a known flake counts only on its own project', () => {
    const out = run(
      [
        unitJob(),
        e2eJob('webkit', 'ubuntu', 1, [OK('the flaky one', 20)]),
        e2eJob('webkit', 'ubuntu', 2, [FAIL('the flaky one', 20)]),
      ],
      ['static-unit', 'e2e-webkit-ubuntu-1', 'e2e-webkit-ubuntu-2'],
    );
    expect(out.reason).toBe('new failures');
  });

  it('is INCOMPLETE when a job is missing, tested another commit or changed the repo', () => {
    const base = [unitJob(), e2eJob('webkit-iphone', 'ubuntu', 1, [OK('x')])];
    expect(run(base, ['static-unit', ...ids]).verdict).toBe('INCOMPLETE');
    const other = run([unitJob({ testedSha: OTHER })], ['static-unit']);
    expect(other.verdict).toBe('INCOMPLETE');
    expect(other.incomplete.join('\n')).toMatch(/not the commit requested/);
    const changed = unitJob();
    changed.trust.repoUnchanged = false;
    expect(run([changed], ['static-unit']).verdict).toBe('INCOMPLETE');
  });

  it('fails on a privacy guard problem, and on a push it is a push check, not a gate', () => {
    const leaked = jobResult({
      meta: { job: 'static-unit', kind: 'static-unit', requestedSha: SHA, testedSha: SHA },
      stepsText: 'typecheck\t0\t1\nlint\t0\t1\nformat\t0\t1\nbuild\t0\t1\nunit\t0\t1\n',
      repoChanges: '',
      privacyText: 'checkout\t1\n',
      vitest: { numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, testResults: [] },
    });
    expect(run([leaked], ['static-unit']).verdict).toBe('FAIL');
    const push = combine({ results: [unitJob()], expected: ['static-unit'], sha: SHA, event: 'push' });
    expect(push.verdict).toBe('PASS');
    expect(combinedSummary(push, [unitJob()], null)).toContain('## Push check (not a gate)');
  });

  it('reports the macOS jobs under "macOS (advisory)" and keeps their failures out of the verdict', () => {
    const gating = [
      unitJob(),
      e2eJob('webkit-iphone', 'ubuntu', 1, [OK('x'), OK('y', 30)]),
      e2eJob('webkit-iphone', 'ubuntu', 2, [OK('x'), OK('y', 30)]),
    ];
    const mac = [
      e2eJob('webkit-iphone', 'macos', 1, [OK('x'), FAIL('y', 30)]),
      e2eJob('webkit-iphone', 'macos', 2, [OK('x'), FAIL('y', 30)]),
    ];
    const advisory = ['e2e-webkit-iphone-macos-1', 'e2e-webkit-iphone-macos-2'];
    const out = combine({
      results: [...gating, ...mac],
      expected: ['static-unit', ...ids],
      advisory,
      sha: SHA,
      event: 'workflow_dispatch',
      knownFlakes: FLAKES,
    });
    expect(out.verdict).toBe('PASS');
    expect(out.failures).toEqual([]);
    expect(out.advisory.failures.map((f) => [f.group, f.run, f.line, f.tag])).toEqual([
      ['webkit-iphone on macos', 1, 30, 'NEW'],
      ['webkit-iphone on macos', 2, 30, 'NEW'],
    ]);
    const md = combinedSummary(out, [...gating, ...mac], null);
    const [main, adv] = md.split('### macOS (advisory)');
    expect(main).not.toContain('macos');
    expect(adv).toContain('not part of the verdict');
    expect(adv).toContain('| e2e-webkit-iphone-macos-1 | not ok | 1 | 0 | 1 |');
    expect(adv).toContain(
      'webkit-iphone on macos, run 1: `a.spec.ts:30` › a describe block › y: Error: expected 1 [NEW]',
    );

    // A missing macOS job is a note, not INCOMPLETE; a privacy problem there still fails the run
    const missing = combine({
      results: gating,
      expected: ['static-unit', ...ids],
      advisory,
      sha: SHA,
      event: 'workflow_dispatch',
    });
    expect(missing.verdict).toBe('PASS');
    expect(missing.advisory.notes).toHaveLength(2);
    const leaked = e2eJob('webkit-iphone', 'macos', 1, [OK('x')]);
    leaked.trust.privacyOk = false;
    const out2 = combine({
      results: [...gating, leaked],
      expected: ['static-unit', ...ids],
      advisory: ['e2e-webkit-iphone-macos-1'],
      sha: SHA,
      event: 'workflow_dispatch',
    });
    expect(out2.verdict).toBe('FAIL');
    expect(out2.fail).toEqual(['e2e-webkit-iphone-macos-1: privacy guard found a problem (or did not run)']);
  });
});

describe('gate perf report', () => {
  it('shows outcomes and numbers beside the Juno baseline without passing or failing anything', () => {
    const drag = `=== Afterplay Perf Report (perf:drag) ===\n${JSON.stringify({
      environmentFloor: { p50FrameMs: 16.9, p95FrameMs: 18 },
      startupInteractiveMs: 300,
      idleRafCallbacksIn500Ms: 0,
      budgetPassed: false,
      s1: {
        p95FrameMs: 17.5,
        p99FrameMs: 20,
        droppedFrames: 3,
        longTaskCount: 1,
        mainThread: { busyMsPerFrame: 2 },
        inputLatencyMs: 0.5,
      },
    })}\nbudgetPassed: false\n`;
    const metrics = perfMetrics({
      drag,
      tasks:
        'LONG review: open the Review screen → 58 ms\ntasks of 50 ms or more after page load: 1\nbudgetPassed: false\n',
    });
    expect(metrics.find((m) => m.key === 'drag.s1.frames')?.value).toBe('17.5 / 20');
    expect(metrics.find((m) => m.key === 'tasks.count')?.value).toBe(1);
    const md = perfSection(
      { outcomes: { drag: 'completed', review: 'did not finish', tasks: 'completed', memory: 'completed' }, metrics },
      {
        metrics: [
          { key: 'drag.s1.frames', label: 'x', value: '16.67 / 16.67' },
          { key: 'memory.slope', label: 'memory: heap KB per game', value: 7.1 },
        ],
      },
    ).join('\n');
    expect(md).toContain('report only, not part of the verdict');
    expect(md).toContain('| drag s1: p95 / p99 ms | 17.5 / 20 | 16.67 / 16.67 |');
    expect(md).toContain('| memory: heap KB per game | (not measured) | 7.1 |');
    expect(md).not.toMatch(/PASS|FAIL|✅|❌|budget/i);
    expect(perfOutcome({ name: 'perf-tasks', rc: 1, seconds: 3 }, 'x')).toBe('ended with exit code 1');
    expect(perfOutcome(undefined, null)).toBe('did not finish');
  });

  it('has a Juno baseline made from job 581395', () => {
    const baseline = JSON.parse(fs.readFileSync('scripts/ci/juno-perf-baseline.json', 'utf8'));
    expect(baseline.source).toMatch(/^Juno job 581395, commit 4e218304ce/);
    expect(baseline.metrics.length).toBeGreaterThan(30);
  });
});

describe('gate privacy guard', () => {
  it('finds personal paths and names the rule, never the path', () => {
    const problems = pathProblems(
      [
        'gift.local/start/abc/preset.json',
        'tests/x.local.json',
        'out/restore-reviewed.json',
        'dist/start/private-link-name/index.html',
        'dist/start/sample/index.html',
        'public/start/sample/preset.json',
        'data/puzzles.json',
        'src/storage/backup-restore.ts',
      ],
      ['sample'],
    );
    expect(problems).toEqual([
      { rule: 'a path inside gift.local/', count: 1 },
      { rule: 'a file of a first-run link that is not committed', count: 2 },
      { rule: 'a *.local.json file', count: 1 },
      { rule: 'a restore file (restore*.json)', count: 1 },
    ]);
    expect(JSON.stringify(problems)).not.toMatch(/private-link-name|abc/);
    expect(committedSlugs(['public/start/sample/preset.json', 'public/start/sample/history.json', 'src/a.ts'])).toEqual(
      ['sample'],
    );
  });

  it('passes the files tracked in this repo (what the checkout phase reads)', () => {
    const git = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(git.status).toBe(0);
    const tracked = git.stdout.split('\0').filter(Boolean);
    expect(committedSlugs(tracked)).toEqual(['sample']);
    expect(pathProblems(tracked, committedSlugs(tracked))).toEqual([]);
  });
});

describe('gate workflow file', () => {
  const jobs = () => {
    const body = WORKFLOW.slice(WORKFLOW.indexOf('\njobs:\n'));
    return body
      .split(/\n(?= {2}[a-z][a-z0-9-]*:\n)/)
      .slice(1)
      .map((block) => ({ name: block.trim().split(':')[0] ?? '', block }));
  };

  it('has no fork-triggered runs and runs only on a manual start or a push to main', () => {
    expect(WORKFLOW).not.toMatch(/pull_request/);
    expect(WORKFLOW).not.toMatch(/pull_request_target/);
    expect(WORKFLOW).toMatch(/\non:\n {2}workflow_dispatch:\n/);
    expect(WORKFLOW).toMatch(
      /\n {2}push:\n {4}branches: \[main\]\n {4}paths-ignore: \['docs\/\*\*', '\*\*\/\*\.md'\]\n/,
    );
    expect(WORKFLOW).not.toMatch(/\n {2}(schedule|workflow_run|repository_dispatch|issue_comment):/);
  });

  it('has a read-only token, no secrets and no personal build or deploy', () => {
    expect(WORKFLOW).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    expect(WORKFLOW).not.toMatch(/: write\b|write-all/);
    expect(WORKFLOW).not.toMatch(/secrets\.[A-Za-z_]/);
    expect(WORKFLOW).not.toMatch(/build:local|--local|--with-local-presets|check-hosted|check:hosted|deploy/);
    expect(WORKFLOW).not.toMatch(/WC_RESTORE_FILE|gift\.local/);
  });

  it('uses only the standard runners, and every job has a time limit', () => {
    const list = jobs();
    expect(list.map((j) => j.name)).toEqual(['resolve', 'static-unit', 'e2e-ubuntu', 'e2e-macos', 'perf', 'report']);
    for (const { name, block } of list) {
      const runsOn = block.match(/\n {4}runs-on: (.+)\n/)?.[1];
      expect(
        runsOn === '${{ matrix.runner }}' || ALLOWED_RUNNERS.includes(runsOn ?? ''),
        `${name}: runs-on ${runsOn}`,
      ).toBe(true);
      expect(block, `${name}: timeout-minutes`).toMatch(/\n {4}timeout-minutes: /);
    }
  });

  it('keeps artifacts for 30 days and pins every action to a commit of GitHub’s own actions', () => {
    const uploads = WORKFLOW.split('actions/upload-artifact@').slice(1);
    expect(uploads.length).toBeGreaterThan(0);
    for (const u of uploads) expect(u.split('\n      - ')[0]).toMatch(/\n {10}retention-days: 30\n/);
    const uses = [...WORKFLOW.matchAll(/uses: (\S+)/g)].map((m) => m[1] ?? '');
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/^actions\/[a-z-]+(\/[a-z]+)?@[0-9a-f]{40}$/);
  });

  it('runs the ubuntu e2e jobs and perf in the Playwright image of the tested commit, with no browser install', () => {
    for (const name of ['e2e-ubuntu', 'perf']) {
      const block = jobs().find((j) => j.name === name)?.block ?? '';
      expect(block, name).toMatch(
        /\n {4}runs-on: ubuntu-24\.04\n {4}container:\n {6}image: mcr\.microsoft\.com\/playwright:v\$\{\{ needs\.resolve\.outputs\.pw \}\}-noble\n/,
      );
      expect(block, name).not.toMatch(/playwright install|setup-node/);
    }
    const unit = jobs().find((j) => j.name === 'static-unit')?.block ?? '';
    expect(unit).not.toMatch(/container:/);
  });

  it('takes the e2e container user from the matrix, keeps perf as user 1001, and installs Roboto only for Android', () => {
    const e2e = jobs().find((j) => j.name === 'e2e-ubuntu')?.block ?? '';
    expect(e2e).toMatch(/\n {4}container:\n {6}image: .+\n {6}options: \$\{\{ matrix\.containerOptions \}\}\n/);
    const perf = jobs().find((j) => j.name === 'perf')?.block ?? '';
    expect(perf).toMatch(/\n {4}container:\n {6}image: .+\n {6}options: --user 1001 --ipc=host\n/);
    const steps = e2e.split('\n      - name: ');
    const fonts = steps.find((s) => /fonts-roboto/.test(s)) ?? '';
    expect(fonts).toMatch(/\n {8}if: matrix\.fonts == 'roboto'\n/);
    expect(fonts).toMatch(/\n {8}timeout-minutes: \d+\n/);
    expect(fonts).toMatch(/apt-get install -y --no-install-recommends fonts-roboto/);
    expect(fonts).toMatch(/FONTCONFIG_FILE=\$GITHUB_WORKSPACE\/gate\/scripts\/ci\/fonts-android\.conf/);
    expect(fonts).toMatch(/GATE_FONTS=roboto/);
    // after the gate's tooling is checked out (the fontconfig file comes from it), before the tests
    const at = (re: RegExp) => steps.findIndex((s) => re.test(s));
    expect(at(/fonts-roboto/)).toBeGreaterThan(at(/^Check out the gate's tooling/));
    expect(at(/fonts-roboto/)).toBeLessThan(at(/^e2e tests/));
    // nothing else in the workflow installs packages
    expect(WORKFLOW.match(/apt-get install/g)).toHaveLength(1);
  });

  it('has a fontconfig file that gives Roboto to sans-serif, system-ui, Arial and Helvetica and nothing else', () => {
    const conf = fs.readFileSync('scripts/ci/fonts-android.conf', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    expect(conf).toMatch(/<include ignore_missing="no">\/etc\/fonts\/fonts\.conf<\/include>/);
    const squeeze = (s: string) => s.replace(/\s+/g, '');
    // sans-serif and system-ui prefer Roboto (on Linux, Chrome's system-ui follows fontconfig's default sans-serif)
    const aliases = [...conf.matchAll(/<alias\b[\s\S]*?<\/alias>/g)].map((m) => squeeze(m[0]));
    expect(aliases).toEqual(
      ['sans-serif', 'system-ui'].map((family) =>
        squeeze(`<alias binding="strong"><family>${family}</family><prefer><family>Roboto</family></prefer></alias>`),
      ),
    );
    // Chrome asks for Arial for CSS sans-serif (Liberation Sans without the rule: gate run 49559907500); real Android
    // maps Arial and Helvetica to Roboto. qual="first": a request that names another family first keeps it, although
    // fontconfig appends sans-serif to every request (with qual="any" every family became Roboto: gate run 49542514514)
    const rules = [...conf.matchAll(/<match\b[\s\S]*?<\/match>/g)].map((m) => squeeze(m[0]));
    expect(rules).toEqual(
      ['Arial', 'Helvetica'].map((family) =>
        squeeze(
          `<match target="pattern"><test qual="first" name="family"><string>${family}</string></test>` +
            '<edit name="family" mode="prepend" binding="strong"><string>Roboto</string></edit></match>',
        ),
      ),
    );
    expect(conf).not.toMatch(/qual="any"/);
  });

  it('makes the macOS jobs advisory: on by default, never failing the run', () => {
    expect(WORKFLOW).toMatch(/\n {6}iphone_runner:\n(?: {8}.+\n)*? {8}default: both\n/);
    const mac = jobs().find((j) => j.name === 'e2e-macos')?.block ?? '';
    expect(mac).toMatch(/\n {4}continue-on-error: true\n/);
    expect(mac).toMatch(/matrix: \$\{\{ fromJSON\(needs\.resolve\.outputs\.matrix_macos\) \}\}/);
    expect(WORKFLOW).toMatch(/--advisory "\$GATE_ADVISORY"/);
  });

  it('keeps perf out of the verdict', () => {
    const perf = jobs().find((j) => j.name === 'perf')?.block ?? '';
    expect(perf).toMatch(/\n {4}continue-on-error: true\n/);
    expect(perf).not.toMatch(/gate-report\.mjs verdict/);
  });
});

describe('gate known flakes', () => {
  it('lists each flake with a file and projects the gate runs', () => {
    const { flakes } = JSON.parse(fs.readFileSync('scripts/ci/known-flakes.json', 'utf8')) as { flakes: KnownFlake[] };
    expect(flakes.length).toBeGreaterThan(0);
    for (const f of flakes) {
      expect(f.file).toMatch(/\.spec\.ts$/);
      expect(f.projects.length).toBeGreaterThan(0);
      for (const p of f.projects) expect(['chromium', 'webkit', 'webkit-iphone', 'chromium-android']).toContain(p);
    }
  });
});
