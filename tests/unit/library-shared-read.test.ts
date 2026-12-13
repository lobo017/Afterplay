import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installIndexedDBPolyfill } from './helpers/indexeddb-polyfill';
installIndexedDBPolyfill();

import { GameLibrary, SHARED_LIST_WINDOW_MS } from '../../src/library/library';
import { WizardChessStorage, deleteWizardChessDB } from '../../src/storage/db';

const DB = 'wizards-chess-library-shared-read-test';

const PLAIN =
  '[Event "Casual"]\n[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n[Date "2026.01.02"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';

async function openLibrary() {
  const storage = await WizardChessStorage.create({ dbName: DB });
  let t = 10_000;
  const clock = {
    advance: (ms: number) => {
      t += ms;
    },
  };
  const library = new GameLibrary(storage, undefined, () => t);
  await library.init();
  const reads = vi.spyOn(storage, 'listGames');
  return { storage, library, clock, reads };
}

/** A game played here: a library change that adds one game. */
const play = (library: GameLibrary, startedAt: number) =>
  library.savePlayedGame({ startedAt, pgn: PLAIN, playerColor: 'w' });

describe('Gate 8: one shared read of the games per library change', () => {
  let storage: WizardChessStorage | null = null;

  beforeEach(async () => {
    await deleteWizardChessDB(DB);
  });

  afterEach(() => {
    storage?.close();
    storage = null;
  });

  it('list() reads the store on every call, also right after a change', async () => {
    const { library, reads, storage: s } = await openLibrary();
    storage = s;
    await library.list();
    await play(library, 1);
    await library.listShared();
    await library.list();
    await library.list();
    expect(reads).toHaveBeenCalledTimes(4);
  });

  it('list() sees a write made around the library while a shared read is held', async () => {
    const { library, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    const [game] = await library.listShared();
    // Like a test (or another tab) writing the store directly
    await s.deleteGame(game!.id);
    expect(await library.list()).toHaveLength(0);
  });

  it('listShared() reads the store on every call when no change is recent', async () => {
    const { library, reads, storage: s } = await openLibrary();
    storage = s;
    await library.listShared();
    await library.listShared();
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('listShared() shares one read among the calls that follow a change, in flight or delivered', async () => {
    const { library, clock, reads, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    // Like the games list (after its debounce) and Today's two reads, spread over a few hundred ms
    const [a, b] = await Promise.all([library.listShared(), library.listShared()]);
    clock.advance(50);
    const c = await library.listShared();
    clock.advance(200);
    const d = await library.listShared();
    expect(reads).toHaveBeenCalledTimes(1);
    for (const records of [a, b, c, d]) expect(records.map((r) => r.id)).toEqual([a[0]!.id]);
  });

  it('gives each caller of listShared() its own array', async () => {
    const { library, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    const first = await library.listShared();
    first.length = 0;
    expect(await library.listShared()).toHaveLength(1);
  });

  it('listShared() reads again once the window after the change is over', async () => {
    const { library, clock, reads, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    await library.listShared();
    clock.advance(SHARED_LIST_WINDOW_MS + 1);
    await library.listShared();
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('starts a new shared read for a newer change, which holds that change', async () => {
    const { library, clock, reads, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    expect(await library.listShared()).toHaveLength(1);
    clock.advance(100);
    await play(library, 2);
    expect(await library.listShared()).toHaveLength(2);
    expect(await library.listShared()).toHaveLength(2);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('does not share a read begun before the change', async () => {
    const { library, reads, storage: s } = await openLibrary();
    storage = s;
    const before = library.listShared();
    await play(library, 1);
    expect(await before).toHaveLength(0);
    expect(await library.listShared()).toHaveLength(1);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('stops sharing after init(), as after a restore rewrote the store', async () => {
    const { library, reads, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    await library.listShared();
    await library.init();
    await library.listShared();
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('does not hand out a failed read again', async () => {
    const { library, reads, storage: s } = await openLibrary();
    storage = s;
    await play(library, 1);
    reads.mockRejectedValueOnce(new Error('read failed'));
    await expect(library.listShared()).rejects.toThrow('read failed');
    expect(await library.listShared()).toHaveLength(1);
    expect(reads).toHaveBeenCalledTimes(2);
  });
});
