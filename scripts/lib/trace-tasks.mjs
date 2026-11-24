// Pure helpers for the non-gating trace pass of scripts/perf-tasks.mjs. A Chromium trace (Tracing.start, JSON) says,
// for every main-thread task, how long it took on the wall clock (`dur`) and how long the thread really ran (`tdur`,
// its CPU time). A task whose thread time is far below its wall time was descheduled or blocked, not working. Nothing
// here touches a browser or the file system: it takes the parsed events and returns numbers (tested in
// tests/unit/trace-tasks.test.ts). Times in the trace are microseconds; every result here is in milliseconds.

import { Buffer } from 'node:buffer';

export const KINDS = ['script', 'style', 'layout', 'paint', 'gc', 'other'];

const SCRIPT = new Set([
  'FunctionCall',
  'EvaluateScript',
  'RunMicrotasks',
  'TimerFire',
  'FireAnimationFrame',
  'FireIdleCallback',
  'EventDispatch',
  'HandlePostMessage',
  'BlinkScheduler_PerformMicrotaskCheckpoint',
]);
const STYLE = new Set(['UpdateLayoutTree', 'RecalculateStyles']);
const LAYOUT = new Set(['Layout', 'UpdateLayoutDocument', 'IntersectionObserverController::computeIntersections']);
const PAINT = new Set([
  'Paint',
  'PrePaint',
  'Layerize',
  'Commit',
  'UpdateLayer',
  'UpdateLayerTree',
  'CompositeLayers',
  'RasterTask',
  'ImageDecodeTask',
  'Decode Image',
]);

/** The kind of work an event name stands for, or null when it has none of its own (it then counts as its parent's). */
export function kindOf(name) {
  if (typeof name !== 'string') return null;
  if (name === 'MinorGC' || name === 'MajorGC' || /^V8\.GC/.test(name) || /^BlinkGC/.test(name)) return 'gc';
  if (SCRIPT.has(name) || /^v8\.(compile|run|callFunction|produceCache)/.test(name) || /^V8\./.test(name))
    return 'script';
  if (STYLE.has(name)) return 'style';
  if (LAYOUT.has(name)) return 'layout';
  if (PAINT.has(name)) return 'paint';
  return null;
}

/** The events of a trace file's text or buffer (`{traceEvents: [...]}` or a bare array), or of an object already parsed. */
export function parseTraceEvents(input) {
  let value = input;
  if (typeof input === 'string') value = JSON.parse(input);
  else if (Buffer.isBuffer(input)) value = JSON.parse(input.toString('utf8'));
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.traceEvents)) return value.traceEvents;
  return [];
}

const ms = (us) => us / 1000;
const round1 = (x) => Math.round(x * 10) / 10;
const emptyKinds = () => Object.fromEntries(KINDS.map((k) => [k, 0]));

/**
 * The time of every event of one task by kind, each event counting only for its own time (its duration minus its
 * children's), so the kinds add up to the task. An event with no kind of its own (a mojo message, a task wrapper) counts
 * as its parent's kind; the task's own uncovered time is "other". `field` is 'dur' (wall) or 'tdur' (thread time).
 * Returns null when an event lacks the field.
 */
function selfByKind(task, inside, field) {
  if (typeof task[field] !== 'number') return null;
  const nodes = inside.filter((e) => typeof e[field] === 'number').sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  if (nodes.length !== inside.length) return null;
  const out = emptyKinds();
  const root = { end: task.ts + task.dur, kind: 'other', total: task[field], children: 0 };
  const stack = [root];
  const all = [root];
  for (const e of nodes) {
    while (stack.length > 1 && e.ts >= stack[stack.length - 1].end) stack.pop();
    const parent = stack[stack.length - 1];
    const node = { end: e.ts + e.dur, kind: kindOf(e.name) ?? parent.kind, total: e[field], children: 0 };
    parent.children += e[field];
    all.push(node);
    stack.push(node);
  }
  for (const n of all) out[n.kind] += Math.max(0, n.total - n.children);
  return out;
}

const toMs = (kinds) => (kinds === null ? null : Object.fromEntries(KINDS.map((k) => [k, round1(ms(kinds[k]))])));

/**
 * The longest main-thread task between two marks of a trace, and what it was made of. The marks are instant events
 * (performance.mark with the blink.user_timing category): `startMark` is the user's event (the change event), `endMark`
 * the end of the measured window (without it, `fallbackMs` after the start). The main thread is the one that wrote the
 * start mark. Returns null when the start mark or the thread's tasks are missing.
 */
export function analyzeWindow({ events, startMark, endMark, fallbackMs = 600 }) {
  const start = events.find((e) => e.name === startMark && e.ph !== 'M');
  if (!start) return null;
  const end = endMark ? events.find((e) => e.name === endMark && e.pid === start.pid && e.tid === start.tid) : null;
  const windowEnd = end ? end.ts : start.ts + fallbackMs * 1000;
  const onThread = events.filter((e) => e.pid === start.pid && e.tid === start.tid && e.ph === 'X');
  // a task is in the window when it overlaps it (the task that carries the user's event begins just before the mark)
  const tasks = onThread.filter((e) => e.name === 'RunTask' && e.ts + e.dur >= start.ts && e.ts <= windowEnd);
  if (tasks.length === 0) return null;
  const longest = tasks.reduce((a, b) => (b.dur > a.dur ? b : a));
  const inside = onThread.filter(
    (e) => e !== longest && e.ts >= longest.ts && e.ts + e.dur <= longest.ts + longest.dur + 1 && e.name !== 'RunTask',
  );
  const wall = selfByKind(longest, inside, 'dur');
  const cpu = selfByKind(longest, inside, 'tdur');
  const cpuMs = typeof longest.tdur === 'number' ? round1(ms(longest.tdur)) : null;
  return {
    offsetMs: round1(ms(longest.ts - start.ts)),
    wallMs: round1(ms(longest.dur)),
    cpuMs,
    blockedMs: cpuMs === null ? null : Math.max(0, round1(ms(longest.dur) - cpuMs)),
    wallByKind: toMs(wall),
    cpuByKind: toMs(cpu),
    tasks: tasks.length,
    windowMs: round1(ms(windowEnd - start.ts)),
  };
}

const num = (x) => (x === null || x === undefined ? '-' : x.toFixed(1));
const signed = (x) => (x >= 0 ? `+${x.toFixed(1)}` : x.toFixed(1));

/** One printed line per repetition. */
export function formatRepLine(rep, index, total) {
  if (!rep.analysis) return `[trace] rep ${index}/${total}: no trace of the window (${rep.problem ?? 'unknown'})`;
  const a = rep.analysis;
  const kinds = KINDS.map((k) => `${k} ${num(a.wallByKind?.[k] ?? null)}`).join(', ');
  const thread = a.cpuMs === null ? 'thread time unknown' : `thread ${num(a.cpuMs)} ms, blocked ${num(a.blockedMs)} ms`;
  const over = rep.observerOver50 === undefined ? '' : `; longtask observer: ${rep.observerOver50} of 50 ms or more`;
  return `[trace] rep ${index}/${total}: longest ${num(a.wallMs)} ms at ${signed(a.offsetMs)} ms (${thread}) | ${kinds}${over}`;
}

/** The longest values of the repetitions, longest first. */
export function topLongest(reps, count = 5) {
  return reps
    .filter((r) => r.analysis)
    .map((r) => r.analysis.wallMs)
    .sort((a, b) => b - a)
    .slice(0, count);
}

/** A short table of the repetitions and their summary: one array of lines. */
export function formatTraceTable(reps, rateLabel = '1x') {
  const header = ['rep', 'wall ms', 'at ms', 'thread ms', 'blocked ms', ...KINDS];
  const rows = reps.map((r, i) =>
    r.analysis
      ? [
          String(i + 1),
          num(r.analysis.wallMs),
          num(r.analysis.offsetMs),
          num(r.analysis.cpuMs),
          num(r.analysis.blockedMs),
          ...KINDS.map((k) => num(r.analysis.wallByKind?.[k] ?? null)),
        ]
      : [String(i + 1), '-', '-', '-', '-', ...KINDS.map(() => '-')],
  );
  const line = (cells) => `| ${cells.join(' | ')} |`;
  const lines = [line(header), line(header.map(() => '---')), ...rows.map(line)];
  const top = topLongest(reps, 5);
  lines.push(
    `TRACE_SUMMARY cpu=${rateLabel} reps=${reps.length} traced=${reps.filter((r) => r.analysis).length} top=${top.map((t) => num(t)).join('/') || 'none'} over40=${reps.filter((r) => r.analysis && r.analysis.wallMs >= 40).length} over50=${reps.filter((r) => r.analysis && r.analysis.wallMs >= 50).length}`,
  );
  return lines;
}

/** Which repetitions keep their raw trace: those whose longest task is `thresholdMs` or more, the longest `maxFiles`. */
export function repsToKeep(reps, { thresholdMs = 40, maxFiles = 3 } = {}) {
  return reps
    .map((r, i) => ({ i, wall: r.analysis?.wallMs ?? 0 }))
    .filter((x) => x.wall >= thresholdMs)
    .sort((a, b) => b.wall - a.wall)
    .slice(0, maxFiles)
    .map((x) => x.i)
    .sort((a, b) => a - b);
}
