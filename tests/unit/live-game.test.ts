import { describe, expect, it } from 'vitest';
import {
  LIVE_GAME_KEY,
  clearLiveGame,
  parseLiveGame,
  readLiveGame,
  saveEndedGame,
  saveLiveGame,
  serializeLiveGame,
  type LiveGameRecord,
} from '../../src/ui/live-game';
import { DEFAULT_POSITION } from '../../src/core/rules';

/** An in-memory Storage (localStorage's interface). `failWrites`: setItem throws, as on a full or private store. */
class MemoryStorage implements Storage {
  [key: string]: unknown;
  private readonly map = new Map<string, string>();
  failWrites = false;
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.map.set(key, String(value));
  }
}

const ply = (uci: string, whiteMs: number, blackMs: number, evalText = '+0.00', evalCp = 0) => ({
  uci,
  whiteMs,
  blackMs,
  evalText,
  evalCp,
});

function sampleRecord(overrides: Partial<LiveGameRecord> = {}): LiveGameRecord {
  return {
    v: 1,
    savedAt: 1_765_600_000_000,
    startedAt: 1_765_599_000_000,
    startFen: DEFAULT_POSITION,
    timeControlId: '5+3',
    playerColor: 'w',
    bot: { name: 'Your Student', namedBot: 'Your Student', botClass: 'blitz', style: 'solid', rating: 1345 },
    hintsRemaining: 2,
    maxHints: 3,
    hintsLog: [
      {
        ply: 2,
        moveNumber: 2,
        color: 'w',
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        suggestedUci: 'g1f3',
        suggestedSan: 'Nf3',
        evalCp: 30,
        timestamp: '2026-12-13T10:00:00.000Z',
      },
    ],
    allowTakebacks: false,
    think: { minMs: 500, maxMs: 3000 },
    plies: [ply('e2e4', 303_000, 300_000), ply('e7e5', 303_000, 301_500, '+0.31', 31), ply('g1f3', 302_000, 301_500)],
    clock: { whiteMs: 302_000, blackMs: 297_250, active: 'b' },
    ...overrides,
  };
}

/** Stores `value` as the raw record text and reads it back. */
function readRaw(value: unknown): { storage: MemoryStorage; parsed: ReturnType<typeof readLiveGame> } {
  const storage = new MemoryStorage();
  storage.setItem(LIVE_GAME_KEY, typeof value === 'string' ? value : JSON.stringify(value));
  return { storage, parsed: readLiveGame(storage) };
}

describe('live game record (wc.liveGame.v1)', () => {
  it('round-trips a game in progress, with every field the restore needs', () => {
    const storage = new MemoryStorage();
    const record = sampleRecord();
    expect(saveLiveGame(storage, record)).toBe('saved');
    expect(readLiveGame(storage)).toEqual({ kind: 'live', ...record });
  });

  it('stores no premove: the record has only the moves played', () => {
    const text = serializeLiveGame(sampleRecord());
    expect(text.toLowerCase()).not.toContain('premove');
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual(
      [
        'allowTakebacks',
        'bot',
        'clock',
        'hintsLog',
        'hintsRemaining',
        'maxHints',
        'playerColor',
        'plies',
        'savedAt',
        'startFen',
        'startedAt',
        'think',
        'timeControlId',
        'v',
      ].sort(),
    );
  });

  it('does not write a game with no move yet', () => {
    const storage = new MemoryStorage();
    expect(saveLiveGame(storage, sampleRecord({ plies: [] }))).toBe('skipped');
    expect(storage.getItem(LIVE_GAME_KEY)).toBeNull();
  });

  it('reports a write the browser refuses (quota, private mode) and leaves the old record', () => {
    const storage = new MemoryStorage();
    expect(saveLiveGame(storage, sampleRecord())).toBe('saved');
    storage.failWrites = true;
    expect(saveLiveGame(storage, sampleRecord({ savedAt: 2 }))).toBe('failed');
    expect(saveEndedGame(storage, { startedAt: 1, pgn: '1. e4 *', playerColor: 'w' })).toBe('failed');
    expect(readLiveGame(storage)).toMatchObject({ kind: 'live', savedAt: sampleRecord().savedAt });
  });

  it('accepts a clock at 0 (resuming then ends the game on time)', () => {
    const { parsed } = readRaw(sampleRecord({ clock: { whiteMs: 302_000, blackMs: 0, active: 'b' } }));
    expect(parsed).toMatchObject({ kind: 'live', clock: { whiteMs: 302_000, blackMs: 0, active: 'b' } });
  });

  it('accepts a game from a position, and a clock that is not running', () => {
    const fen = '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1';
    const { parsed } = readRaw(
      sampleRecord({ startFen: fen, plies: [ply('e2e4', 1, 1)], clock: { whiteMs: 1, blackMs: 1, active: null } }),
    );
    expect(parsed).toMatchObject({ kind: 'live', startFen: fen, clock: { active: null } });
  });

  describe('a record that is not a whole, playable game is null and its key is removed', () => {
    const base = sampleRecord();
    const cases: [string, unknown][] = [
      ['bad JSON', '{"v":1,'],
      ['not an object', '[1,2]'],
      ['an unknown version', { ...base, v: 2 }],
      ['no startedAt', { ...base, startedAt: 'yesterday' }],
      ['an unknown time control', { ...base, timeControlId: '7+7' }],
      ['an unknown style', { ...base, bot: { ...base.bot, style: 'reckless' } }],
      ['an unknown class', { ...base, bot: { ...base.bot, botClass: 'classical' } }],
      ['a bot with no name', { ...base, bot: { ...base.bot, name: '' } }],
      ['an unknown side', { ...base, playerColor: 'red' }],
      ['a clock below 0', { ...base, clock: { ...base.clock, whiteMs: -1 } }],
      ['a clock that is not finite (stored as null by JSON)', { ...base, clock: { ...base.clock, blackMs: null } }],
      ['a clock that is a string', { ...base, clock: { ...base.clock, blackMs: '5:00' } }],
      ['an unknown active side', { ...base, clock: { ...base.clock, active: 'x' } }],
      ['no plies', { ...base, plies: [] }],
      [
        'a ply without its clocks (moves and snapshots do not match)',
        { ...base, plies: [...base.plies, { uci: 'b8c6' }] },
      ],
      ['a ply clock below 0', { ...base, plies: [ply('e2e4', -5, 300_000)] }],
      ['a move that is not UCI', { ...base, plies: [ply('e4', 1, 1)] }],
      ['an illegal move', { ...base, plies: [ply('e2e5', 1, 1)] }],
      ['a move for the wrong side', { ...base, plies: [ply('e7e5', 1, 1)] }],
      ['a start position that is not a FEN', { ...base, startFen: 'not a fen' }],
      [
        'a replay that ends the game (fool’s mate)',
        {
          ...base,
          plies: [ply('f2f3', 1, 1), ply('e7e5', 1, 1), ply('g2g4', 1, 1), ply('d8h4', 1, 1)],
        },
      ],
      ['a hint that is not a hint', { ...base, hintsLog: [{ ply: 'two' }] }],
      ['an ended game without its PGN', { v: 1, startedAt: 5, ended: { playerColor: 'w' } }],
      ['an ended game with an unknown side', { v: 1, startedAt: 5, ended: { pgn: '1. e4 *', playerColor: 'x' } }],
    ];
    for (const [name, value] of cases) {
      it(name, () => {
        const { storage, parsed } = readRaw(value);
        expect(parsed).toBeNull();
        expect(storage.getItem(LIVE_GAME_KEY)).toBeNull();
      });
    }
    it('parseLiveGame alone returns null for no record', () => {
      expect(parseLiveGame(null)).toBeNull();
    });
  });

  it('clamps the rating, the hints and the think time to what the app allows', () => {
    const { parsed } = readRaw({
      ...sampleRecord(),
      bot: { ...sampleRecord().bot, rating: 99_999 },
      maxHints: 500,
      hintsRemaining: 900,
      think: { minMs: -40, maxMs: 1e9 },
    });
    expect(parsed).toMatchObject({
      kind: 'live',
      bot: { rating: 2400 },
      maxHints: 20,
      hintsRemaining: 20,
      think: { minMs: 0, maxMs: 15_000 },
    });
    const low = readRaw({ ...sampleRecord(), bot: { ...sampleRecord().bot, rating: 3 }, hintsRemaining: -2 });
    expect(low.parsed).toMatchObject({ bot: { rating: 400 }, hintsRemaining: 0 });
    const crossed = readRaw({ ...sampleRecord(), think: { minMs: 4000, maxMs: 1000 } });
    expect(crossed.parsed).toMatchObject({ think: { minMs: 4000, maxMs: 4000 } });
  });

  it('round-trips a finished game waiting for the library', () => {
    const storage = new MemoryStorage();
    expect(saveEndedGame(storage, { startedAt: 42, pgn: '[Result "1-0"]\n\n1. e4 1-0', playerColor: 'b' }, 7)).toBe(
      'saved',
    );
    expect(readLiveGame(storage)).toEqual({
      kind: 'ended',
      startedAt: 42,
      pgn: '[Result "1-0"]\n\n1. e4 1-0',
      playerColor: 'b',
    });
  });

  it('clearLiveGame with a start time removes only that game, and only of the kind asked for', () => {
    const storage = new MemoryStorage();
    saveLiveGame(storage, sampleRecord({ startedAt: 200 }));
    clearLiveGame(storage, { startedAt: 100 }); // an older game: the newer one stays
    expect(readLiveGame(storage)).toMatchObject({ kind: 'live', startedAt: 200 });
    clearLiveGame(storage, { startedAt: 200, kind: 'ended' }); // the library's clear never removes a live game
    expect(readLiveGame(storage)).toMatchObject({ kind: 'live', startedAt: 200 });
    clearLiveGame(storage, { startedAt: 200 });
    expect(storage.getItem(LIVE_GAME_KEY)).toBeNull();

    saveEndedGame(storage, { startedAt: 300, pgn: '1. e4 *', playerColor: 'w' });
    clearLiveGame(storage, { startedAt: 300, kind: 'live' });
    expect(readLiveGame(storage)).toMatchObject({ kind: 'ended', startedAt: 300 });
    clearLiveGame(storage, { startedAt: 300, kind: 'ended' });
    expect(storage.getItem(LIVE_GAME_KEY)).toBeNull();

    saveEndedGame(storage, { startedAt: 400, pgn: '1. e4 *', playerColor: 'w' });
    clearLiveGame(storage);
    expect(storage.getItem(LIVE_GAME_KEY)).toBeNull();
  });
});
