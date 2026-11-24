export type TraceKind = 'script' | 'style' | 'layout' | 'paint' | 'gc' | 'other';
export const KINDS: readonly TraceKind[];

export interface TraceEvent {
  name?: string;
  ph?: string;
  ts: number;
  dur?: number;
  tdur?: number;
  pid?: number;
  tid?: number;
  [key: string]: unknown;
}

export type KindMs = Record<TraceKind, number>;

export interface WindowAnalysis {
  offsetMs: number;
  wallMs: number;
  cpuMs: number | null;
  blockedMs: number | null;
  wallByKind: KindMs | null;
  cpuByKind: KindMs | null;
  tasks: number;
  windowMs: number;
}

export interface TraceRep {
  analysis: WindowAnalysis | null;
  problem?: string;
  observerOver50?: number;
}

export function kindOf(name: unknown): TraceKind | null;
export function parseTraceEvents(input: unknown): TraceEvent[];
export function analyzeWindow(options: {
  events: TraceEvent[];
  startMark: string;
  endMark?: string;
  fallbackMs?: number;
}): WindowAnalysis | null;
export function formatRepLine(rep: TraceRep, index: number, total: number): string;
export function topLongest(reps: TraceRep[], count?: number): number[];
export function formatTraceTable(reps: TraceRep[], rateLabel?: string): string[];
export function repsToKeep(reps: TraceRep[], options?: { thresholdMs?: number; maxFiles?: number }): number[];
