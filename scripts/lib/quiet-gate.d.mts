export const QUIET_PERIOD_MS: number;
export const QUIET_TIMEOUT_MS: number;
export const QUIET_TOTAL_MS: number;
export const AFTER_WAIT_RESERVE_MS: number;
export const TRACE_PASS_MIN_REMAINING_MS: number;

export function quietTimeoutMs(input: {
  elapsedMs: number;
  maxRunMs: number;
  waitedSoFarMs: number;
  perWaitMs?: number;
  totalMs?: number;
  reserveMs?: number;
}): number;

export function tracePassDecision(input: { elapsedMs: number; maxRunMs: number; minRemainingMs?: number }): {
  run: boolean;
  line: string | null;
  remainingMs: number;
};

export interface QuietWindow {
  label: string;
  kind?: string;
  start: number;
  end: number;
  eventAt?: number;
}
export interface GamesRead {
  call: number;
  done: number | null;
}
export interface QuietResult {
  before: string;
  reached: boolean;
  waitedMs: number;
  reason?: string;
}
export interface Reread {
  window: 'pick' | 'restore';
  failingTasks: { offsetMs: number; durMs: number }[];
  pending: number | null;
  sinceLastChangeMs: number | null;
  sinceLastReadDeliveredMs: number | null;
  quiet: string;
  deliveries: { callOffsetMs: number; deliverOffsetMs: number; durMs: number; inFailingTask: boolean }[];
  rereadInFailingTask: boolean;
}

export function hardWindowName(window: QuietWindow): 'pick' | 'restore' | null;
export function rereadAttribution(input: {
  windows: QuietWindow[];
  failing: { start: number; dur: number }[];
  reads: GamesRead[];
  changes: number[];
  snaps?: Partial<Record<'pick' | 'restore', { at: number; pending: number }>>;
  quiet?: QuietResult[];
}): Reread[];
export function formatRereadLine(r: Reread): string;
