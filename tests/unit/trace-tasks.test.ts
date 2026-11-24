import { describe, expect, it } from 'vitest';
import {
  analyzeWindow,
  formatRepLine,
  formatTraceTable,
  kindOf,
  parseTraceEvents,
  repsToKeep,
  topLongest,
  type TraceEvent,
  type TraceRep,
} from '../../scripts/lib/trace-tasks.mjs';

// Times are in microseconds, as in a Chromium trace. The main thread is pid 1, tid 2.
const T = { pid: 1, tid: 2 };
const x = (name: string, ts: number, dur: number, tdur?: number): TraceEvent => ({
  name,
  ph: 'X',
  ts,
  dur,
  ...(tdur === undefined ? {} : { tdur }),
  ...T,
});
const mark = (name: string, ts: number): TraceEvent => ({ name, ph: 'I', ts, ...T });

// One 52 ms task that began 0.1 ms before the user's event: 30 ms of script (of which 5 ms is a GC), 8 ms of style, 4 ms
// of layout and 10 ms of its own. Its thread ran for 20 ms of those 52 ms.
const task = (): TraceEvent[] => [
  x('RunTask', 999_900, 52_000, 20_000),
  x('FunctionCall', 1_000_000, 30_000, 12_000),
  x('v8.callFunction', 1_000_100, 29_000, 11_000),
  x('MinorGC', 1_010_000, 5_000, 4_000),
  x('UpdateLayoutTree', 1_031_000, 8_000, 3_000),
  x('Layout', 1_040_000, 4_000, 2_000),
];

describe('the trace of a window, task by task', () => {
  it('finds the longest task of the window and where it began, from the event that started it', () => {
    const events = [
      mark('start', 1_000_000),
      mark('end', 1_500_000),
      ...task(),
      x('RunTask', 1_100_000, 12_000, 12_000),
      // later than the window, and on another thread: neither counts
      x('RunTask', 1_600_000, 90_000, 90_000),
      { ...x('RunTask', 1_050_000, 80_000, 80_000), tid: 9 },
    ];
    const a = analyzeWindow({ events, startMark: 'start', endMark: 'end' });
    expect(a).toMatchObject({ offsetMs: -0.1, wallMs: 52, cpuMs: 20, blockedMs: 32, tasks: 2, windowMs: 500 });
  });

  it('adds the kinds up to the task, each event counting only for its own time', () => {
    const a = analyzeWindow({ events: [mark('start', 1_000_000), ...task()], startMark: 'start' });
    expect(a?.wallByKind).toEqual({ script: 25, style: 8, layout: 4, paint: 0, gc: 5, other: 10 });
    expect(a?.cpuByKind).toEqual({ script: 8, style: 3, layout: 2, paint: 0, gc: 4, other: 3 });
    const sum = Object.values(a?.wallByKind ?? {}).reduce((s, v) => s + v, 0);
    expect(sum).toBe(a?.wallMs);
  });

  it('gives an event with no kind of its own the kind of its parent', () => {
    const events = [
      mark('start', 1_000_000),
      x('RunTask', 1_000_000, 10_000, 10_000),
      x('FunctionCall', 1_000_000, 8_000, 8_000),
      x('Receive mojo message', 1_001_000, 3_000, 3_000),
    ];
    const a = analyzeWindow({ events, startMark: 'start' });
    expect(a?.wallByKind).toMatchObject({ script: 8, other: 2 });
  });

  it('says the thread time is unknown when the trace has none, and says nothing without the start mark', () => {
    const noThread = task().map(({ tdur: _t, ...rest }) => rest as TraceEvent);
    const a = analyzeWindow({ events: [mark('start', 1_000_000), ...noThread], startMark: 'start' });
    expect(a).toMatchObject({ wallMs: 52, cpuMs: null, blockedMs: null, cpuByKind: null });
    expect(analyzeWindow({ events: task(), startMark: 'start' })).toBeNull();
    expect(analyzeWindow({ events: [mark('start', 5_000_000), ...task()], startMark: 'start' })).toBeNull();
  });

  it('sorts event names into kinds', () => {
    expect(kindOf('FunctionCall')).toBe('script');
    expect(kindOf('V8.BytecodeBudgetInterrupt')).toBe('script');
    expect(kindOf('V8.GC_MC_BACKGROUND_MARKING')).toBe('gc');
    expect(kindOf('MajorGC')).toBe('gc');
    expect(kindOf('UpdateLayoutTree')).toBe('style');
    expect(kindOf('Layout')).toBe('layout');
    expect(kindOf('PrePaint')).toBe('paint');
    expect(kindOf('Receive mojo message')).toBeNull();
  });

  it('reads the events of a trace given as a buffer, text, object or bare array', () => {
    const events = [mark('start', 1)];
    expect(parseTraceEvents(Buffer.from(JSON.stringify({ traceEvents: events })))).toEqual(events);
    expect(parseTraceEvents(JSON.stringify(events))).toEqual(events);
    expect(parseTraceEvents({ traceEvents: events })).toEqual(events);
    expect(parseTraceEvents({})).toEqual([]);
  });
});

describe('the lines and the table of the repetitions', () => {
  const rep = (wallMs: number, offsetMs = 100): TraceRep => ({
    analysis: {
      offsetMs,
      wallMs,
      cpuMs: wallMs - 2,
      blockedMs: 2,
      wallByKind: { script: wallMs - 6, style: 2, layout: 2, paint: 0, gc: 0, other: 2 },
      cpuByKind: null,
      tasks: 3,
      windowMs: 500,
    },
    observerOver50: wallMs >= 50 ? 1 : 0,
  });
  const reps = [rep(31), rep(44.2), rep(52), { analysis: null, problem: 'no mark' }, rep(40)];

  it('prints one line per repetition, with the thread time and the kinds', () => {
    expect(formatRepLine(rep(44.2, 105.3), 2, 8)).toBe(
      '[trace] rep 2/8: longest 44.2 ms at +105.3 ms (thread 42.2 ms, blocked 2.0 ms) | script 38.2, style 2.0, layout 2.0, paint 0.0, gc 0.0, other 2.0; longtask observer: 0 of 50 ms or more',
    );
    expect(formatRepLine(reps[3] as TraceRep, 4, 8)).toBe('[trace] rep 4/8: no trace of the window (no mark)');
    // a task that began just before the change event has a negative offset, written with its sign
    expect(formatRepLine(rep(2.5, -0.9), 1, 8)).toContain('at -0.9 ms');
  });

  it('lists the longest values, longest first, and counts the repetitions at 40 and 50 ms', () => {
    expect(topLongest(reps, 3)).toEqual([52, 44.2, 40]);
    const lines = formatTraceTable(reps, '2x');
    expect(lines).toHaveLength(2 + 5 + 1);
    expect(lines[lines.length - 1]).toBe(
      'TRACE_SUMMARY cpu=2x reps=5 traced=4 top=52.0/44.2/40.0/31.0 over40=3 over50=1',
    );
  });

  it('keeps the raw trace only of the repetitions of 40 ms or more, the longest three', () => {
    expect(repsToKeep(reps)).toEqual([1, 2, 4]);
    expect(repsToKeep([...reps, rep(60), rep(47)])).toEqual([2, 5, 6]);
    expect(repsToKeep([rep(10), rep(20)])).toEqual([]);
  });
});
