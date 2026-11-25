// Pure helpers for scripts/perf-tasks.mjs: the time budget of the quiet precondition and of the trace pass, and what to say when a
// HARD window fails while the page was re-reading the library. No browser involved. Measurement only: nothing here decides a
// pass or a fail, and no limit, window or measured interval is defined here.

export const QUIET_PERIOD_MS = 2000;
/** One wait for the page to be quiet (the pick window's and the restore window's) is given at most this long. */
export const QUIET_TIMEOUT_MS = 60_000;
/** Both waits together are given at most this long: the worst case is two full timeouts. */
export const QUIET_TOTAL_MS = 2 * QUIET_TIMEOUT_MS;
/** What must still fit in the run's limit after a wait: the windows that follow it and the audit's report. */
export const AFTER_WAIT_RESERVE_MS = 180_000;
/** The trace pass runs only when at least this much of the run's limit is left (it is bounded by 100 s plus one repetition). */
export const TRACE_PASS_MIN_REMAINING_MS = 240_000;

/**
 * How long the next quiet wait may last: the per-wait timeout, what is left of the total for all waits, and what the run's
 * limit leaves once the rest of the tour's reserve is set aside. 0 means "do not wait" (the window then runs, and the result
 * says quiet was not reached).
 */
export function quietTimeoutMs({
  elapsedMs,
  maxRunMs,
  waitedSoFarMs,
  perWaitMs = QUIET_TIMEOUT_MS,
  totalMs = QUIET_TOTAL_MS,
  reserveMs = AFTER_WAIT_RESERVE_MS,
}) {
  const left = Math.min(perWaitMs, totalMs - waitedSoFarMs, maxRunMs - elapsedMs - reserveMs);
  return Math.max(0, Math.floor(left));
}

/** Whether the non-gating trace pass may run, and the one line to print when it may not. */
export function tracePassDecision({ elapsedMs, maxRunMs, minRemainingMs = TRACE_PASS_MIN_REMAINING_MS }) {
  const remainingMs = maxRunMs - elapsedMs;
  if (remainingMs >= minRemainingMs) return { run: true, line: null, remainingMs };
  return {
    run: false,
    remainingMs,
    line: `[trace] pass skipped: ${Math.max(0, Math.round(remainingMs / 1000))} s of the ${Math.round(maxRunMs / 1000)} s run limit are left and the pass needs ${Math.round(minRemainingMs / 1000)} s (not part of the audit)`,
  };
}

const round = (n) => Math.round(n);
const inWindow = (t, w) => t >= w.start - 1 && t <= w.end + 1;

/** "pick" or "restore" for the two HARD windows of the 16 MB restore flow (by their label), otherwise null. */
export function hardWindowName(window) {
  if (window.kind !== 'hard') return null;
  if (window.label.startsWith('settings: choose a')) return 'pick';
  if (window.label.startsWith('settings: restore a')) return 'restore';
  return null;
}

/**
 * For every HARD window that holds a failing task (the tasks counted against the budget): the page's reads of the games store
 * that were delivered inside the window, each with its call and delivery offset from the window's start event (the file chosen,
 * Restore pressed) and its duration; how many reviews were queued when the event happened; how long since the last library
 * change and the last read before it; and what the quiet wait before the window said. Empty when no HARD window failed.
 *
 *   windows: the tour's windows (label, kind, start, end, eventAt)       failing: tasks counted against the budget {start, dur}
 *   reads:   [{ call, done }] (done null while a read is open)           changes: times of the library's change events
 *   snaps:   { pick?: { at, pending }, restore?: { at, pending } }       quiet: [{ before, reached, waitedMs, reason? }]
 */
export function rereadAttribution({ windows, failing, reads, changes, snaps = {}, quiet = [] }) {
  const out = [];
  for (const w of windows) {
    const name = hardWindowName(w);
    if (!name) continue;
    const mine = failing.filter((t) => inWindow(t.start, w));
    if (mine.length === 0) continue;
    const origin = w.eventAt ?? w.start;
    const snap = snaps[name] ?? null;
    const at = snap?.at ?? origin;
    const delivered = reads
      .filter((r) => r.done !== null && r.done >= 0 && inWindow(r.done, w))
      .map((r) => ({
        callOffsetMs: round(r.call - origin),
        deliverOffsetMs: round(r.done - origin),
        durMs: round(r.done - r.call),
        // a delivery that falls inside a failing task (the task started at or before it and had not ended)
        inFailingTask: mine.some((t) => r.done >= t.start - 1 && r.done <= t.start + t.dur + 1),
      }));
    const lastChange = changes.filter((c) => c <= at).pop();
    const lastRead = reads
      .filter((r) => r.done !== null && r.done >= 0 && r.done <= at)
      .map((r) => r.done)
      .pop();
    const q = quiet.find((x) => x.before === name) ?? null;
    out.push({
      window: name,
      failingTasks: mine.map((t) => ({ offsetMs: round(t.start - origin), durMs: round(t.dur) })),
      pending: snap ? snap.pending : null,
      sinceLastChangeMs: lastChange === undefined ? null : round(at - lastChange),
      sinceLastReadDeliveredMs: lastRead === undefined ? null : round(at - lastRead),
      quiet: q
        ? q.reached
          ? `reached after ${q.waitedMs} ms`
          : `NOT reached after ${q.waitedMs} ms${q.reason ? ` (${q.reason})` : ''}`
        : 'no wait before this window',
      deliveries: delivered,
      rereadInFailingTask: delivered.some((d) => d.inFailingTask),
    });
  }
  return out;
}

/** The one `[reread]` line for one failed HARD window (counts and numbers only). */
export function formatRereadLine(r) {
  const tasks = r.failingTasks.map((t) => `${t.durMs} ms at +${t.offsetMs} ms`).join(', ');
  const reads = r.deliveries.length
    ? r.deliveries
        .map(
          (d) => `+${d.deliverOffsetMs} ms (took ${d.durMs} ms${d.inFailingTask ? ', inside the failing task' : ''})`,
        )
        .join(', ')
    : 'none';
  const num = (v) => (v === null ? 'unknown' : `${v} ms`);
  return [
    `[reread] ${r.window} window failed: task ${tasks}`,
    `games reads delivered inside the window: ${r.deliveries.length} (${reads})`,
    `reviews queued at the event: ${r.pending ?? 'unknown'}`,
    `since the last library change: ${num(r.sinceLastChangeMs)}`,
    `since the last games read was delivered: ${num(r.sinceLastReadDeliveredMs)}`,
    `quiet wait: ${r.quiet}`,
    `a read ${r.rereadInFailingTask ? 'was' : 'was not'} inside the failing task`,
  ].join('; ');
}
