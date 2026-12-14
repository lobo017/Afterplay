/**
 * The game in progress against the bot, kept on this device so a reload, or iOS closing the app, does not lose it.
 *
 * One localStorage key. localStorage is the only synchronous store: a write made in `pagehide` or on a hidden page has
 * finished before the browser suspends or ends the page (an IndexedDB write started there may never commit), and it can
 * be read before the first frame, so the restored game is drawn at once. It is not part of the JSON backup: a game in
 * progress does not travel to another device.
 *
 * A finished game becomes an `ended` record (its PGN) until the library has stored it, so a game whose result was shown
 * but whose save was cut off is stored at the next start.
 *
 * Everything here takes the Storage object as an argument (unit tests pass an in-memory one) and never throws.
 */
import { BOT_STYLE_PRESETS, clampBotRating, type BotStyleId } from '../engine/bot';
import { RulesAdapter, type Color } from '../core/rules';
import { TIME_CONTROL_PRESETS, type TimeControlBotClass, type TimeControlPresetId } from './clock';

export const LIVE_GAME_KEY = 'wc.liveGame.v1';

/** The most hints a game can have (the controller's own limit is lower). */
export const MAX_LIVE_GAME_HINTS = 20;

/** One ply as the controller keeps it: the move, both clocks after it, and the evaluation stored with it. */
export interface LiveGamePly {
  uci: string;
  whiteMs: number;
  blackMs: number;
  evalText: string;
  evalCp: number;
}

/** A hint asked for during the game (the controller's HintUsageRecord). */
export interface LiveGameHint {
  ply: number;
  moveNumber: number;
  color: Color;
  fen: string;
  suggestedUci: string;
  suggestedSan: string;
  evalCp: number;
  timestamp: string;
}

/** The bot as this game plays it: kept with the game, so a later change of the profile's bots does not change it. */
export interface LiveGameBot {
  /** The name the bars and the PGN show ("Your Student", "Stockfish Club"). */
  name: string;
  /** The profile's named bot this game plays, or null (its books are found by this name). */
  namedBot: string | null;
  botClass: TimeControlBotClass;
  style: BotStyleId;
  rating: number;
}

export interface LiveGameRecord {
  v: 1;
  /** When it was written (ms since the epoch). */
  savedAt: number;
  /** When the game started: the library id of the finished game is `play:<startedAt>`. */
  startedAt: number;
  startFen: string;
  timeControlId: TimeControlPresetId;
  playerColor: Color;
  bot: LiveGameBot;
  hintsRemaining: number;
  maxHints: number;
  hintsLog: LiveGameHint[];
  /** Takebacks are on or off for the game (the app has no count of takebacks left). */
  allowTakebacks: boolean;
  think: { minMs: number; maxMs: number };
  plies: LiveGamePly[];
  /** Both clocks at the moment of the save (the side to move already charged), and the side whose clock runs. */
  clock: { whiteMs: number; blackMs: number; active: Color | null };
}

export interface EndedGameRecord {
  v: 1;
  savedAt: number;
  startedAt: number;
  ended: { pgn: string; playerColor: Color };
}

export type ParsedLiveGame =
  ({ kind: 'live' } & LiveGameRecord) | { kind: 'ended'; startedAt: number; pgn: string; playerColor: Color };

/** What a save did: written, nothing to write (no move yet), or the browser refused it (quota, private mode). */
export type LiveGameSaveResult = 'saved' | 'skipped' | 'failed';

const STYLE_IDS = Object.keys(BOT_STYLE_PRESETS) as BotStyleId[];
const TIME_IDS = Object.keys(TIME_CONTROL_PRESETS) as TimeControlPresetId[];
const CLASSES: readonly TimeControlBotClass[] = ['bullet', 'blitz', 'rapid'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isColor = (v: unknown): v is Color => v === 'w' || v === 'b';
const isClockMs = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isShortString = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** The record as stored (no premoves: they are never saved). */
export function serializeLiveGame(record: LiveGameRecord | EndedGameRecord): string {
  return JSON.stringify(record);
}

function parsePly(v: unknown): LiveGamePly | null {
  if (!isObject(v)) return null;
  const { uci, whiteMs, blackMs, evalText, evalCp } = v;
  if (!isShortString(uci, 5) || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  if (!isClockMs(whiteMs) || !isClockMs(blackMs)) return null;
  if (!isShortString(evalText, 16) || !isFiniteNumber(evalCp)) return null;
  return { uci, whiteMs, blackMs, evalText, evalCp };
}

function parseHint(v: unknown): LiveGameHint | null {
  if (!isObject(v)) return null;
  const { ply, moveNumber, color, fen, suggestedUci, suggestedSan, evalCp, timestamp } = v;
  if (!isFiniteNumber(ply) || ply < 0 || !Number.isInteger(ply)) return null;
  if (!isFiniteNumber(moveNumber) || !isColor(color)) return null;
  if (!isShortString(fen, 120) || !isShortString(suggestedUci, 8) || !isShortString(suggestedSan, 16)) return null;
  if (!isFiniteNumber(evalCp) || !isShortString(timestamp, 40)) return null;
  return { ply, moveNumber, color, fen, suggestedUci, suggestedSan, evalCp, timestamp };
}

/**
 * Reads a stored record: a game in progress, a finished game waiting for the library, or null for anything that is
 * not a whole, playable game (bad JSON, another version, an unknown time control or style, a clock that is not a time,
 * a ply without its clocks, a move that does not replay, or a replay that ends the game). Ratings, hints and think
 * times are clamped to what the app allows.
 */
export function parseLiveGame(raw: string | null): ParsedLiveGame | null {
  if (raw === null) return null;
  let src: unknown;
  try {
    src = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(src) || src.v !== 1) return null;
  const startedAt = src.startedAt;
  if (!isFiniteNumber(startedAt)) return null;

  if (src.ended !== undefined) {
    const ended = src.ended;
    if (!isObject(ended) || typeof ended.pgn !== 'string' || ended.pgn.length === 0 || !isColor(ended.playerColor)) {
      return null;
    }
    return { kind: 'ended', startedAt, pgn: ended.pgn, playerColor: ended.playerColor };
  }

  const { startFen, timeControlId, playerColor, bot, hintsLog, think, plies, clock } = src;
  if (typeof startFen !== 'string' || startFen.length > 120) return null;
  if (typeof timeControlId !== 'string' || !(TIME_IDS as string[]).includes(timeControlId)) return null;
  if (!isColor(playerColor)) return null;
  if (!isObject(bot)) return null;
  if (!isShortString(bot.name, 80) || bot.name.length === 0) return null;
  if (bot.namedBot !== null && !isShortString(bot.namedBot, 80)) return null;
  if (typeof bot.style !== 'string' || !(STYLE_IDS as string[]).includes(bot.style)) return null;
  if (typeof bot.botClass !== 'string' || !(CLASSES as readonly string[]).includes(bot.botClass)) return null;
  if (!isFiniteNumber(bot.rating)) return null;
  if (!isObject(clock) || !isClockMs(clock.whiteMs) || !isClockMs(clock.blackMs)) return null;
  if (clock.active !== null && !isColor(clock.active)) return null;
  if (!Array.isArray(plies) || plies.length === 0) return null;
  if (!Array.isArray(hintsLog)) return null;
  if (!isObject(think)) return null;

  const parsedPlies: LiveGamePly[] = [];
  for (const p of plies) {
    const ply = parsePly(p);
    if (!ply) return null;
    parsedPlies.push(ply);
  }
  const parsedHints: LiveGameHint[] = [];
  for (const h of hintsLog) {
    const hint = parseHint(h);
    if (!hint) return null;
    parsedHints.push(hint);
  }

  // The moves must replay from the start position, and the game must still be going
  try {
    const adapter = new RulesAdapter(startFen);
    for (const p of parsedPlies) adapter.move(p.uci);
    if (adapter.isGameOver()) return null;
  } catch {
    return null;
  }

  const maxHints = Math.floor(clamp(isFiniteNumber(src.maxHints) ? src.maxHints : 3, 0, MAX_LIVE_GAME_HINTS));
  const hintsRemaining = Math.floor(clamp(isFiniteNumber(src.hintsRemaining) ? src.hintsRemaining : 0, 0, maxHints));
  const minMs = Math.round(clamp(isFiniteNumber(think.minMs) ? think.minMs : 500, 0, 10_000));
  const maxMs = Math.max(minMs, Math.round(clamp(isFiniteNumber(think.maxMs) ? think.maxMs : 3000, 0, 15_000)));

  return {
    kind: 'live',
    v: 1,
    savedAt: isFiniteNumber(src.savedAt) ? src.savedAt : 0,
    startedAt,
    startFen,
    timeControlId: timeControlId as TimeControlPresetId,
    playerColor,
    bot: {
      name: bot.name,
      namedBot: bot.namedBot,
      botClass: bot.botClass as TimeControlBotClass,
      style: bot.style as BotStyleId,
      rating: clampBotRating(bot.rating),
    },
    hintsRemaining,
    maxHints,
    hintsLog: parsedHints,
    allowTakebacks: typeof src.allowTakebacks === 'boolean' ? src.allowTakebacks : true,
    think: { minMs, maxMs },
    plies: parsedPlies,
    clock: { whiteMs: clock.whiteMs, blackMs: clock.blackMs, active: clock.active },
  };
}

function getRaw(storage: Storage): string | null {
  try {
    return storage.getItem(LIVE_GAME_KEY);
  } catch {
    return null;
  }
}

function remove(storage: Storage): void {
  try {
    storage.removeItem(LIVE_GAME_KEY);
  } catch {
    // A storage that cannot be written cannot hold a damaged record either
  }
}

/** The stored game, or null. A record that is there but cannot be used is removed. */
export function readLiveGame(storage: Storage): ParsedLiveGame | null {
  const raw = getRaw(storage);
  if (raw === null) return null;
  const parsed = parseLiveGame(raw);
  if (!parsed) remove(storage);
  return parsed;
}

/** Writes the game in progress. A game with no move is not written. */
export function saveLiveGame(storage: Storage, record: LiveGameRecord): LiveGameSaveResult {
  if (record.plies.length === 0) return 'skipped';
  try {
    storage.setItem(LIVE_GAME_KEY, serializeLiveGame(record));
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Writes a finished game that the library has not stored yet (replaces the game in progress). */
export function saveEndedGame(
  storage: Storage,
  game: { startedAt: number; pgn: string; playerColor: Color },
  savedAt = Date.now(),
): LiveGameSaveResult {
  const record: EndedGameRecord = {
    v: 1,
    savedAt,
    startedAt: game.startedAt,
    ended: { pgn: game.pgn, playerColor: game.playerColor },
  };
  try {
    storage.setItem(LIVE_GAME_KEY, serializeLiveGame(record));
    return 'saved';
  } catch {
    return 'failed';
  }
}

/**
 * Removes the stored game. With `match`, only a record of that game (and of that kind, if given): a game started later
 * (in another tab, or after this one ended) is never removed by mistake.
 */
export function clearLiveGame(storage: Storage, match?: { startedAt: number; kind?: 'live' | 'ended' }): void {
  if (!match) {
    remove(storage);
    return;
  }
  const raw = getRaw(storage);
  if (raw === null) return;
  let src: unknown;
  try {
    src = JSON.parse(raw);
  } catch {
    return;
  }
  if (!isObject(src) || src.startedAt !== match.startedAt) return;
  const kind = src.ended !== undefined ? 'ended' : 'live';
  if (match.kind && match.kind !== kind) return;
  remove(storage);
}

/** localStorage, or null where the page may not use it (some private modes throw on access). */
export function liveGameStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
