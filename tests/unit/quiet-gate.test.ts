import { describe, expect, it } from 'vitest';
import {
  AFTER_WAIT_RESERVE_MS,
  QUIET_TIMEOUT_MS,
  QUIET_TOTAL_MS,
  TRACE_PASS_MIN_REMAINING_MS,
  formatRereadLine,
  hardWindowName,
  quietTimeoutMs,
  rereadAttribution,
  tracePassDecision,
} from '../../scripts/lib/quiet-gate.mjs';

const only = <T>(list: T[]): T => {
  if (list.length !== 1 || list[0] === undefined) throw new Error('expected exactly one entry, got ' + list.length);
  return list[0];
};

const MAX = 600_000; // PERF_MAX_RUN_MS on Juno: the 12-minute step minus 2 minutes

describe('the time budget of the quiet waits', () => {
  it('gives each wait the full 60 s early in the run', () => {
    expect(quietTimeoutMs({ elapsedMs: 40_000, maxRunMs: MAX, waitedSoFarMs: 0 })).toBe(QUIET_TIMEOUT_MS);
  });

  it('gives both waits together at most two timeouts, whatever the first one used', () => {
    expect(QUIET_TOTAL_MS).toBe(2 * QUIET_TIMEOUT_MS);
    expect(quietTimeoutMs({ elapsedMs: 100_000, maxRunMs: MAX, waitedSoFarMs: 60_000 })).toBe(60_000);
    expect(quietTimeoutMs({ elapsedMs: 100_000, maxRunMs: MAX, waitedSoFarMs: 90_000 })).toBe(30_000);
    expect(quietTimeoutMs({ elapsedMs: 100_000, maxRunMs: MAX, waitedSoFarMs: 120_000 })).toBe(0);
  });

  it('keeps the reserve for the windows and the report inside the run limit', () => {
    const elapsed = MAX - AFTER_WAIT_RESERVE_MS - 10_000;
    expect(quietTimeoutMs({ elapsedMs: elapsed, maxRunMs: MAX, waitedSoFarMs: 0 })).toBe(10_000);
    expect(quietTimeoutMs({ elapsedMs: MAX - 100_000, maxRunMs: MAX, waitedSoFarMs: 0 })).toBe(0);
  });

  it('never goes below zero', () => {
    expect(quietTimeoutMs({ elapsedMs: MAX * 2, maxRunMs: MAX, waitedSoFarMs: 500_000 })).toBe(0);
  });

  it('worst case: two full waits, the tour and the pass end inside the 10-minute guard when the pass runs', () => {
    // the pass runs only with 240 s left, so it starts at 360 s or earlier; it is bounded by 100 s plus one repetition (35 s)
    const latestStart = MAX - TRACE_PASS_MIN_REMAINING_MS;
    expect(latestStart + 100_000 + 35_000).toBeLessThan(MAX);
    // and two full waits fit in front of it when the tour itself takes up to 240 s
    expect(240_000 + QUIET_TOTAL_MS).toBeLessThanOrEqual(latestStart);
  });
});

describe('the trace pass guard', () => {
  it('runs with 240 s or more left', () => {
    expect(tracePassDecision({ elapsedMs: 360_000, maxRunMs: MAX })).toMatchObject({ run: true, line: null });
  });

  it('is skipped, with one line, when less than 240 s are left', () => {
    const d = tracePassDecision({ elapsedMs: 361_000, maxRunMs: MAX });
    expect(d.run).toBe(false);
    expect(d.line).toBe(
      '[trace] pass skipped: 239 s of the 600 s run limit are left and the pass needs 240 s (not part of the audit)',
    );
    expect(d.line).not.toContain('\n');
  });

  it('is skipped when the limit has passed', () => {
    const d = tracePassDecision({ elapsedMs: 700_000, maxRunMs: MAX });
    expect(d.run).toBe(false);
    expect(d.line).toContain('0 s of the 600 s run limit');
  });

  it('runs on a laptop with the default 20-minute limit', () => {
    expect(tracePassDecision({ elapsedMs: 120_000, maxRunMs: 20 * 60_000 }).run).toBe(true);
  });
});

const windows = [
  {
    label: 'settings: choose a 16.0 MB backup file, until the dialog is shown [HARD]',
    kind: 'hard',
    start: 1000,
    end: 1500,
    eventAt: 1010,
  },
  {
    label: 'settings: restore a 16.0 MB backup, Restore pressed [HARD]',
    kind: 'hard',
    start: 3000,
    end: 3400,
    eventAt: 3020,
  },
  { label: 'settings: after the restore (afterRestore) [NOTE]', kind: 'note', start: 3400, end: 4000, eventAt: 3400 },
  { label: 'play: a game', start: 100, end: 600 },
];

describe('which window is which', () => {
  it('names the two HARD windows by their label and nothing else', () => {
    expect(windows.map(hardWindowName)).toEqual(['pick', 'restore', null, null]);
  });
});

describe('what a failed HARD window says about the page re-reading the library', () => {
  const reads = [
    { call: 500, done: 560 },
    { call: 1062, done: 1118 }, // delivered inside the pick window, inside the failing task
    { call: 1400, done: 1410 }, // delivered inside the pick window, a short one
    { call: 3100, done: 3105 },
  ];
  const changes = [200, 1030];
  const snaps = { pick: { at: 1010, pending: 7 }, restore: { at: 3020, pending: 0 } };
  const quiet = [
    { before: 'pick', reached: true, waitedMs: 24_800 },
    { before: 'restore', reached: false, waitedMs: 60_000, reason: '2 reviews still queued or running' },
  ];

  it('is empty when no HARD window failed', () => {
    expect(rereadAttribution({ windows, failing: [], reads, changes, snaps, quiet })).toEqual([]);
  });

  it('is empty when only a NOTE window or a flow has the long task', () => {
    expect(
      rereadAttribution({
        windows,
        failing: [
          { start: 3500, dur: 60 },
          { start: 200, dur: 70 },
        ],
        reads,
        changes,
        snaps,
        quiet,
      }),
    ).toEqual([]);
  });

  it('lists the deliveries inside the failing window with offsets from its start event, and the page state', () => {
    const r = only(rereadAttribution({ windows, failing: [{ start: 1062, dur: 56 }], reads, changes, snaps, quiet }));
    expect(r).toMatchObject({
      window: 'pick',
      failingTasks: [{ offsetMs: 52, durMs: 56 }],
      pending: 7,
      sinceLastChangeMs: 0 + (1010 - 200),
      sinceLastReadDeliveredMs: 1010 - 560,
      quiet: 'reached after 24800 ms',
      rereadInFailingTask: true,
    });
    expect(r.deliveries).toEqual([
      { callOffsetMs: 52, deliverOffsetMs: 108, durMs: 56, inFailingTask: true },
      { callOffsetMs: 390, deliverOffsetMs: 400, durMs: 10, inFailingTask: false },
    ]);
  });

  it('says so when no read was inside the failing task, and says that quiet was not reached', () => {
    const r = only(rereadAttribution({ windows, failing: [{ start: 3200, dur: 51 }], reads, changes, snaps, quiet }));
    expect(r.window).toBe('restore');
    expect(r.quiet).toBe('NOT reached after 60000 ms (2 reviews still queued or running)');
    expect(r.rereadInFailingTask).toBe(false);
    expect(formatRereadLine(r)).toContain('a read was not inside the failing task');
  });

  it('does not count a read still open (no delivery yet)', () => {
    const r = only(
      rereadAttribution({
        windows,
        failing: [{ start: 1100, dur: 55 }],
        reads: [{ call: 1050, done: null }],
        changes: [],
        snaps,
        quiet,
      }),
    );
    expect(r.deliveries).toEqual([]);
    expect(r.sinceLastChangeMs).toBeNull();
  });

  it('prints one line with numbers only', () => {
    const r = only(rereadAttribution({ windows, failing: [{ start: 1062, dur: 56 }], reads, changes, snaps, quiet }));
    const line = formatRereadLine(r);
    expect(line).toBe(
      '[reread] pick window failed: task 56 ms at +52 ms; games reads delivered inside the window: 2 (+108 ms (took 56 ms, inside the failing task), +400 ms (took 10 ms)); reviews queued at the event: 7; since the last library change: 810 ms; since the last games read was delivered: 450 ms; quiet wait: reached after 24800 ms; a read was inside the failing task',
    );
    expect(line.split('\n')).toHaveLength(1);
  });

  it('works without a snapshot or a quiet result', () => {
    const r = only(rereadAttribution({ windows, failing: [{ start: 1062, dur: 56 }], reads, changes }));
    expect(r.pending).toBeNull();
    expect(r.quiet).toBe('no wait before this window');
    expect(formatRereadLine(r)).toContain('reviews queued at the event: unknown');
  });
});
