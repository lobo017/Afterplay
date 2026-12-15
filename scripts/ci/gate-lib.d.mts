export const UBUNTU_RUNNER: string;
export const MACOS_RUNNER: string;
export const ALLOWED_RUNNERS: string[];
export const EXPECTED_STEPS: Record<'static-unit' | 'e2e' | 'perf', string[]>;
export const PERF_NOTE: string;

export interface MatrixEntry {
  id: string;
  project: 'chromium' | 'webkit' | 'webkit-iphone' | 'chromium-android';
  os: 'ubuntu' | 'macos';
  run: number;
  runner: string;
  browser: 'chromium' | 'webkit';
  advisory: boolean;
  jobMinutes: number;
  stepMinutes: number;
  globalTimeoutMs: number;
  /** The ubuntu container's docker options ('' on macOS). */
  containerOptions: string;
  /** 'roboto' for chromium-android (the gate installs it), else ''. */
  fonts: '' | 'roboto';
}
export const ANDROID_PROJECT: string;
export function configHasAndroid(configText: string | null | undefined): boolean;
export function buildMatrix(iphoneRunner?: string, options?: { android?: boolean }): { include: MatrixEntry[] };
export function splitMatrix(matrix: { include: MatrixEntry[] }): {
  ubuntu: { include: MatrixEntry[] };
  macos: { include: MatrixEntry[] };
};
export function expectedJobs(event: string, matrix: { include: MatrixEntry[] }): string[];
export function advisoryJobs(event: string, matrix: { include: MatrixEntry[] }): string[];

export function firstLine(text: unknown): string;
export function fmtSec(seconds: number): string;
export function table(head: string[], rows: unknown[][]): string;

export interface Step {
  name: string;
  rc: number;
  seconds: number;
}
export function parseSteps(text: string | null | undefined): Step[];

export interface Failure {
  file: string;
  line?: number;
  title: string;
  status?: string;
  message: string;
}
export interface TestCounts {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationSec?: number;
  failures: Failure[];
  passedKeys?: string[];
  runnerErrors?: string[];
}
export function summarizePlaywrightReport(report: unknown): Required<TestCounts>;
export function summarizeVitestReport(report: unknown): TestCounts;

export interface PerfMetric {
  key: string;
  label: string;
  value: string | number;
}
export function jsonAfter(text: string, header: string): Record<string, unknown> | null;
export function perfMetrics(logs: Partial<Record<'drag' | 'review' | 'tasks' | 'memory', string | null>>): PerfMetric[];
export function perfOutcome(step: Step | undefined, log: string | null | undefined): string;
export function perfSection(
  perf: { outcomes?: Record<string, string>; metrics: PerfMetric[] } | null,
  baseline: { metrics: PerfMetric[] } | null,
): string[];

export interface KnownFlake {
  file: string;
  line?: number;
  titleIncludes?: string;
  projects: string[];
  note?: string;
}
export function knownFlakeFor(failure: Failure, project: string, knownFlakes: KnownFlake[]): KnownFlake | null;

export interface JobMeta {
  job: string;
  kind: 'static-unit' | 'e2e' | 'perf';
  project?: string;
  os?: string;
  run?: number;
  runner?: string;
  imageVersion?: string;
  arch?: string;
  requestedSha?: string;
  testedSha?: string;
  [key: string]: unknown;
}
export interface JobResult {
  id: string;
  kind: string;
  meta: JobMeta | null;
  steps: Step[];
  missingSteps: string[];
  failedSteps: string[];
  trust: { commitMatches: boolean; repoUnchanged: boolean; privacyOk: boolean; privacyPhases: string[] };
  tests?: TestCounts | null;
  perf?: { outcomes: Record<string, string>; metrics: PerfMetric[] };
  problems: string[];
  ok: boolean;
}
export function jobResult(input: {
  meta: JobMeta | null;
  stepsText: string | null;
  repoChanges: string | null;
  privacyText: string | null;
  playwright?: unknown;
  vitest?: unknown;
  perfLogs?: Partial<Record<'drag' | 'review' | 'tasks' | 'memory', string | null>>;
}): JobResult;
export function parsePrivacy(text: string | null | undefined): { phases: string[]; problems: number };
export function jobSummary(
  result: JobResult,
  options?: { knownFlakes?: KnownFlake[]; baseline?: { metrics: PerfMetric[] } | null },
): string;

export interface Outcome {
  verdict: 'PASS' | 'FAIL' | 'INCOMPLETE';
  reason: string;
  sha: string;
  event: string;
  incomplete: string[];
  fail: string[];
  failures: Array<Failure & { group: string; run: number; id: string; tag: string; flake: boolean }>;
  expected: string[];
  advisory: { jobs: string[]; notes: string[]; failures: Outcome['failures'] };
}
export function combine(input: {
  results: JobResult[];
  expected: string[];
  advisory?: string[];
  sha: string;
  event: string;
  knownFlakes?: KnownFlake[];
}): Outcome;
export function combinedSummary(
  outcome: Outcome,
  results: JobResult[],
  baseline: { metrics: PerfMetric[] } | null,
): string;

export function pathProblems(paths: string[], allowedSlugs: string[]): Array<{ rule: string; count: number }>;
export function committedSlugs(trackedFiles: string[]): string[];
