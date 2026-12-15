import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PHONE_SIZES, phoneSize, type PhoneSize } from './helpers/device';

// The game in progress survives a reload, or iOS closing the app (audit 2026-12-13, round 1, item 1). It is kept in one
// localStorage key, `wc.liveGame.v1`: after every move (off the move's frame), and at once when the page is hidden or
// left. A restored game opens paused, on Play, with "Paused · Resume" in the status header: my first move or Resume
// starts the clocks. A timed game also pauses while the page is hidden (a free pause against the bot); an untimed one
// does not. A finished game is kept as its PGN until the library has stored it, so a result whose save was cut off is
// stored at the next start, once. Premoves are not kept.

const SCREENSHOT_DIR = path.join('test-results', 'phone-live-game-screens');
// The phone sizes: 390x844 and 375x667, or 412x839 and 360x740 on chromium-android (tests/e2e/helpers/device.ts)
const KEY = 'wc.liveGame.v1';
const SAMPLE = '/start/sample/';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6??: White mates with Qxf7. */
const MATE_IN_ONE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

interface StoredRecord {
  startedAt: number;
  plies?: Array<{ uci: string }>;
  clock?: { whiteMs: number; blackMs: number; active: 'w' | 'b' | null };
  think?: { minMs: number; maxMs: number };
  ended?: { pgn: string };
}

const record = (page: Page) =>
  page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as StoredRecord);
  }, KEY);
const rawRecord = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

const mainLine = (page: Page) =>
  page.evaluate(() =>
    window
      .__wizardChessPlay!.controller.getGameTree()
      .getMainLine()
      .map((n) => n.san),
  );
const plies = async (page: Page) => (await mainLine(page)).length;
const clock = (page: Page) => page.evaluate(() => window.__wizardChessPlay!.controller.getClock().getSnapshot());
const state = (page: Page) =>
  page.evaluate(() => {
    const c = window.__wizardChessPlay!.controller;
    return {
      inProgress: c.isGameInProgress(),
      running: c.isGameRunning(),
      paused: c.isPaused(),
      over: c.isGameOver(),
      thinking: c.isBotCurrentlyThinking(),
    };
  });
const premoves = (page: Page) =>
  page.evaluate(() =>
    window
      .__wizardChessPlay!.controller.getBoard()
      .getPremoves()
      .map((p) => `${p.from}${p.to}`),
  );
const mode = (page: Page) => page.getByTestId('app-shell').getAttribute('data-mode');

/** A tap on a touch device, a click elsewhere. */
async function press(page: Page, testId: string): Promise<void> {
  const el = page.getByTestId(testId);
  if (test.info().project.use.hasTouch) await el.tap();
  else await el.click();
}

async function open(page: Page, size: { width: number; height: number }, url = '/'): Promise<void> {
  await page.setViewportSize(size);
  await page.goto(url);
  await expect(page.getByTestId('play-layout').getByTestId('chess-board')).toBeVisible();
}

async function reload(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByTestId('play-layout').getByTestId('chess-board')).toBeVisible();
}

/** A move by two clicks on the board; `pliesAfter` is the ply count to wait for (with the bot's reply, if any). */
async function play(page: Page, from: string, to: string, pliesAfter: number): Promise<void> {
  const layout = page.getByTestId('play-layout');
  await layout.getByTestId(`square-${from}`).click();
  await layout.getByTestId(`square-${to}`).click();
  await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(pliesAfter);
}

/** Waits until the stored game has `n` plies (the save runs just after the move). */
async function savedPlies(page: Page, n: number): Promise<void> {
  await expect.poll(async () => (await record(page))?.plies?.length ?? 0, { timeout: 10_000 }).toBe(n);
}

/** The page as the browser reports it when the app goes to the background (`visibilityState` overridden). */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

const pausedChip = (page: Page) => page.getByTestId('paused-chip');

async function expectPausedView(page: Page, banner: string): Promise<void> {
  await expect(page.getByTestId('game-view')).toBeVisible();
  await expect(pausedChip(page)).toBeVisible();
  await expect(pausedChip(page)).toContainText('Paused');
  await expect(page.getByTestId('btn-resume-game')).toHaveText('Resume');
  await expect(page.getByTestId('game-status-banner')).toHaveText(banner);
  expect(await state(page)).toMatchObject({ inProgress: true, running: false, paused: true });
}

/** The start of a game with me as White against a bot that answers at once. */
async function startGame(page: Page): Promise<void> {
  await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(5));
  await press(page, 'btn-new-game');
  await expect(page.getByTestId('game-view')).toBeVisible();
}

for (const slot of PHONE_SIZES) {
  test.describe(`a game in progress survives a reload, at ${slot.title}`, () => {
    let size: PhoneSize = { ...slot.iphone };
    test.beforeEach(() => {
      size = phoneSize(slot);
    });
    test('the restored game is the same game, with its own bot, clocks, hints and options, paused on Play', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await open(page, size);
      // Takebacks off for this game
      await page.getByTestId('new-game-more').locator('summary').click();
      await page.getByTestId('toggle-takebacks').setChecked(false);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      // A hint, then the move after it (the hint is kept with that move)
      await press(page, 'btn-hint');
      await expect(page.getByTestId('btn-hint')).toContainText('Hint (2)', { timeout: 30_000 });
      await play(page, 'd2', 'd4', 4);
      await play(page, 'g1', 'f3', 6);
      await savedPlies(page, 6);

      // The card's choices change while the game goes on: they are for the next game, not this one
      await press(page, 'play-menu');
      await press(page, 'menu-new-game');
      await page.getByTestId('bot-style-aggressive').click();
      await page.getByTestId('time-control-10+0').click();
      await page.getByTestId('toggle-takebacks').setChecked(true);
      await page.getByTestId('input-bot-min-delay').fill('2');
      await page.getByTestId('input-bot-min-delay').dispatchEvent('change');
      await press(page, 'btn-back-to-game');

      const before = await page.evaluate(() => {
        const c = window.__wizardChessPlay!.controller;
        return {
          fen: c.getAdapter().fen(),
          flipped: c.getBoard().isFlipped(),
          top: document.querySelector('[data-testid="top-player-name"]')!.textContent,
          bottom: document.querySelector('[data-testid="bottom-player-name"]')!.textContent,
          topClock: document.querySelector('[data-testid="top-clock"]')!.textContent,
          hints: c.getHintsLog().length,
          pgn: c.getPgn(),
        };
      });
      const line = await mainLine(page);
      // Scrolled away from the top: the restored game shows from the top of the page again
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      await reload(page);
      expect(await mode(page)).toBe('play');
      await expectPausedView(page, 'Game restored · your move');
      expect(await mainLine(page)).toEqual(line);
      const after = await page.evaluate(() => {
        const c = window.__wizardChessPlay!.controller;
        return {
          fen: c.getAdapter().fen(),
          flipped: c.getBoard().isFlipped(),
          top: document.querySelector('[data-testid="top-player-name"]')!.textContent,
          bottom: document.querySelector('[data-testid="bottom-player-name"]')!.textContent,
          hints: c.getHintsLog().length,
          pgn: c.getPgn(),
          think: c.getBotDelayRangeMs(),
        };
      });
      expect(after).toMatchObject({
        fen: before.fen,
        flipped: before.flipped,
        top: before.top,
        bottom: before.bottom,
        hints: before.hints,
        pgn: before.pgn,
        think: { minMs: 5, maxMs: 5 },
      });
      expect(after.top).toContain('· Solid (1400)');
      await expect(page.getByTestId('btn-hint')).toContainText('Hint (2)');
      await expect(page.getByTestId('hints-used-badge')).toHaveText('1 hint used');
      await expect(page.getByTestId('btn-takeback')).toBeDisabled();
      // The game's own clock (5 + 3), not the card's 10 + 0: the bot's (not running then) as it was, mine as saved
      // when the page was left (it ran until then), both holding still
      await expect(page.getByTestId('top-clock')).toHaveText(before.topClock!);
      const held = await clock(page);
      const kept = (await record(page))!.clock!;
      expect(held).toMatchObject({ running: false, whiteMs: kept.whiteMs, blackMs: kept.blackMs });
      expect(kept.whiteMs).toBeLessThan(320_000); // 5 + 3 with three increments, not 10 + 0's 600 s
      await page.waitForTimeout(2000);
      expect(await clock(page)).toMatchObject({ whiteMs: held.whiteMs, blackMs: held.blackMs, running: false });
      await expect(page.getByTestId('top-clock')).toHaveText(before.topClock!);
      if (size.width <= 760) await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `restored-${size.width}x${size.height}-${test.info().project.name}.png`),
      });

      // My first move starts the clocks: the game goes on as before
      await play(page, 'b1', 'c3', 8);
      await expect(pausedChip(page)).toBeHidden();
      expect(await state(page)).toMatchObject({ inProgress: true, running: true, paused: false });
      expect((await clock(page)).running).toBe(true);
    });

    test('Resume starts the clock of the side to move; with the bot to move, it plays', async ({ page }) => {
      test.setTimeout(120_000);
      await open(page, size);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      await reload(page);
      await expectPausedView(page, 'Game restored · your move');
      await press(page, 'btn-resume-game');
      await expect(pausedChip(page)).toBeHidden();
      await expect(page.getByTestId('game-status-banner')).toHaveText('White to move');
      expect(await clock(page)).toMatchObject({ running: true, activeColor: 'w' });
      expect(await state(page)).toMatchObject({ running: true, paused: false });

      // The bot is thinking (a long think) when the page is reloaded: restored with the bot to move, it waits
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotDelayRangeMs(60_000, 60_000));
      await play(page, 'd2', 'd4', 3);
      await savedPlies(page, 3);
      await reload(page);
      await expectPausedView(page, 'Game restored · Black to move');
      await page.waitForTimeout(1000);
      expect(await plies(page)).toBe(3);
      expect((await state(page)).thinking).toBe(false);
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(5));
      await press(page, 'btn-resume-game');
      await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(4);
      expect(await clock(page)).toMatchObject({ running: true, activeColor: 'w' });
    });

    test('a premove queued before the reload is not kept', async ({ page }) => {
      await open(page, size);
      // Me Black: the bot (White) plays at once, then thinks for a minute after my reply
      await page.evaluate((fen) => {
        const c = window.__wizardChessPlay!.controller;
        c.setBotMoveDelayMs(5);
        c.loadPosition(fen, 'b');
      }, START_FEN);
      await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(1);
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotDelayRangeMs(60_000, 60_000));
      await play(page, 'e7', 'e5', 2);
      await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
      const layout = page.getByTestId('play-layout');
      await layout.getByTestId('square-g8').click();
      await layout.getByTestId('square-f6').click();
      await expect.poll(() => premoves(page)).toEqual(['g8f6']);
      await savedPlies(page, 2);
      expect((await rawRecord(page))!.toLowerCase()).not.toContain('premove');
      await reload(page);
      await expectPausedView(page, 'Game restored · White to move');
      expect(await page.evaluate(() => window.__wizardChessPlay!.controller.getBoard().isFlipped())).toBe(true);
      expect(await premoves(page)).toEqual([]);
      await expect(page.getByTestId('premove-chip')).toBeHidden();
    });

    test('a hidden page saves at once, charging the clock; a timed game pauses there and Resume goes on', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await open(page, size);
      await startGame(page);
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotDelayRangeMs(60_000, 60_000));
      await play(page, 'e2', 'e4', 1);
      await savedPlies(page, 1);
      const atMove = (await record(page))!.clock!;
      await page.waitForTimeout(1500);
      await setHidden(page, true);
      // The save made on hiding charged the bot's clock for its 1.5 s of thought
      const hidden = (await record(page))!.clock!;
      expect(hidden.active).toBe('b');
      expect(hidden.blackMs).toBeLessThanOrEqual(atMove.blackMs - 1400);
      expect(hidden.blackMs).toBeGreaterThan(atMove.blackMs - 10_000);
      const paused = await clock(page);
      expect(paused).toMatchObject({ running: false, blackMs: hidden.blackMs, whiteMs: hidden.whiteMs });
      expect(await state(page)).toMatchObject({ paused: true, running: false, thinking: false });

      // Five seconds away: both clocks unchanged
      await page.waitForTimeout(5000);
      await setHidden(page, false);
      await expectPausedView(page, 'Black to move');
      expect(await clock(page)).toMatchObject({ running: false, whiteMs: paused.whiteMs, blackMs: paused.blackMs });
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `hidden-paused-${size.width}x${size.height}-${test.info().project.name}.png`),
      });

      // Resume: the bot's clock runs again and it thinks again (its search was stopped by the pause)
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(300));
      await press(page, 'btn-resume-game');
      await expect(pausedChip(page)).toBeHidden();
      expect(await clock(page)).toMatchObject({ running: true, activeColor: 'b' });
      await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(2);
    });

    test('an untimed game does not pause on a hidden page', async ({ page }) => {
      test.setTimeout(90_000);
      await open(page, size);
      await press(page, 'time-control-unlimited');
      await startGame(page);
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotDelayRangeMs(60_000, 60_000));
      await play(page, 'e2', 'e4', 1);
      await setHidden(page, true);
      await savedPlies(page, 1);
      await page.waitForTimeout(5000);
      await setHidden(page, false);
      await expect(pausedChip(page)).toBeHidden();
      expect(await state(page)).toMatchObject({ paused: false, running: true, thinking: true });
      await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
    });

    test('a premove queued through a hidden-page pause plays in the bot’s frame after Resume', async ({ page }) => {
      test.setTimeout(120_000);
      await open(page, size);
      // Me Black: the bot (White) is to move and thinks for a minute
      await page.evaluate((fen) => {
        const c = window.__wizardChessPlay!.controller;
        c.setBotDelayRangeMs(60_000, 60_000);
        c.loadPosition(fen, 'b');
      }, START_FEN);
      await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
      const layout = page.getByTestId('play-layout');
      await layout.getByTestId('square-e7').click();
      await layout.getByTestId('square-e5').click();
      await expect.poll(() => premoves(page)).toEqual(['e7e5']);
      await expect(page.getByTestId('premove-chip')).toBeVisible();

      await setHidden(page, true);
      await page.waitForTimeout(3000);
      await setHidden(page, false);
      expect(await state(page)).toMatchObject({ paused: true, thinking: false });
      await expect(pausedChip(page)).toBeVisible();
      // The premove stays queued through the pause; its chip waits behind "Paused · Resume"
      expect(await premoves(page)).toEqual(['e7e5']);
      await expect(page.getByTestId('premove-chip')).toBeHidden();

      // Every change of the move list is seen at the end of its task: a premove played in a later task than the bot's
      // move would show the list with the bot's move alone
      await page.evaluate(() => {
        const w = window as unknown as { __lengths: number[] };
        w.__lengths = [];
        const list = document.querySelector('[data-testid="move-history-list"]')!;
        new MutationObserver(() => {
          w.__lengths.push(window.__wizardChessPlay!.controller.getGameTree().getMainLine().length);
        }).observe(list, { childList: true, subtree: true, characterData: true });
      });
      await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(1500));
      await press(page, 'btn-resume-game');
      await expect(pausedChip(page)).toBeHidden();
      // The bot searches again; while it thinks the premove chip is back
      await expect(page.getByTestId('premove-chip')).toBeVisible();
      await expect(page.getByTestId('premove-chip')).toContainText('Thinking…');
      await expect(page.getByTestId('btn-premove-cancel')).toHaveText('Cancel premove');
      await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(2);
      expect((await mainLine(page))[1]).toBe('e5');
      expect(await premoves(page)).toEqual([]);
      await expect(page.getByTestId('premove-chip')).toBeHidden();
      const lengths = await page.evaluate(() => (window as unknown as { __lengths: number[] }).__lengths);
      expect(lengths.length).toBeGreaterThan(0);
      expect(lengths).not.toContain(1);
    });

    test('a game that ends, is abandoned or is taken back to the start leaves nothing to restore', async ({ page }) => {
      test.setTimeout(180_000);
      await open(page, size);
      const expectNothingAfterReload = async (): Promise<void> => {
        await expect.poll(() => rawRecord(page), { timeout: 10_000 }).toBeNull();
        await reload(page);
        await expect(page.getByTestId('new-game-card')).toBeVisible();
        await expect(page.getByTestId('game-view')).toBeHidden();
        expect(await plies(page)).toBe(0);
      };

      // Resign (from the menu, confirmed)
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      await press(page, 'play-menu');
      await press(page, 'btn-resign');
      await press(page, 'btn-resign-confirm');
      await expect(page.getByTestId('game-status-banner')).toContainText('White resigned');
      await expectNothingAfterReload();

      // Checkmate
      await page.evaluate((fen) => {
        const c = window.__wizardChessPlay!.controller;
        c.setBotMoveDelayMs(5);
        c.loadPosition(fen, 'w');
      }, MATE_IN_ONE_FEN);
      await play(page, 'h5', 'f7', 1);
      await expect(page.getByTestId('game-status-banner')).toContainText('Checkmate');
      await expectNothingAfterReload();

      // A draw agreed
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      await page.evaluate(() => window.__wizardChessPlay!.controller.offerDraw(true));
      await expect(page.getByTestId('game-status-banner')).toContainText('drawn by agreement');
      await expectNothingAfterReload();

      // "End it and play": the old game is gone, the new one has no move yet
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      await press(page, 'play-menu');
      await press(page, 'menu-new-game');
      await press(page, 'btn-new-game');
      await press(page, 'btn-new-game-end');
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await plies(page)).toBe(0);
      await expectNothingAfterReload();

      // A takeback to the start
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      await press(page, 'btn-takeback');
      await expect.poll(() => plies(page)).toBe(0);
      await expectNothingAfterReload();
    });

    test('a finished game whose save was cut off is stored at the next start, once', async ({ page }) => {
      await open(page, size);
      const startedAt = 1_765_600_000_000;
      const pgn = [
        '[Event "Casual game vs Stockfish Club (1400)"]',
        '[Site "Afterplay"]',
        '[Date "2026.12.13"]',
        '[White "You"]',
        '[Black "Stockfish Club"]',
        '[Result "0-1"]',
        '',
        '1. f3 e5 2. g4 Qh4# 0-1',
      ].join('\n');
      await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
        key: KEY,
        value: JSON.stringify({ v: 1, savedAt: startedAt + 60_000, startedAt, ended: { pgn, playerColor: 'w' } }),
      });
      await reload(page);
      // Not a game to restore: the New game card
      await expect(page.getByTestId('new-game-card')).toBeVisible();
      const stored = (p: Page) =>
        p.evaluate(async (id) => {
          const api = await window.__wizardChessLibraryReady!;
          const all = await api.library.list();
          return { count: all.length, found: Boolean(await api.library.get(id)) };
        }, `play:${startedAt}`);
      await expect.poll(() => stored(page), { timeout: 15_000 }).toEqual({ count: 1, found: true });
      await expect.poll(() => rawRecord(page)).toBeNull();
      await reload(page);
      await page.waitForTimeout(1000);
      expect(await stored(page)).toEqual({ count: 1, found: true });
    });

    test('a damaged record opens the New game card and is removed', async ({ page }) => {
      await open(page, size);
      await page.evaluate((key) => localStorage.setItem(key, '{"v":1,"startedAt":5,"plies":[{"uci":"e2e5"'), KEY);
      await reload(page);
      await expect(page.getByTestId('new-game-card')).toBeVisible();
      expect(await rawRecord(page)).toBeNull();
      expect(await state(page)).toMatchObject({ inProgress: false });
    });

    test('a saved game opens on Play, also where the Story would open; a #link still wins', async ({ page }) => {
      test.setTimeout(90_000);
      await open(page, size);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      // Where the app would open without the game: the Story
      await page.evaluate(() => localStorage.setItem('wc.story.v1', 'ready'));
      await reload(page);
      expect(await mode(page)).toBe('play');
      await expectPausedView(page, 'Game restored · your move');

      // A link that names a screen opens it (a new load, not a change of the hash); the game waits on Play
      await page.goto('about:blank');
      await page.goto('/#games');
      await expect(page.getByTestId('app-shell')).toHaveAttribute('data-mode', 'games');
      await press(page, 'mode-tab-play');
      await expectPausedView(page, 'Game restored · your move');
      expect(await plies(page)).toBe(2);
    });

    test('the first-run link (the Home Screen app’s start page) opens on Play with the saved game', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      // The link's history load is held: the first request never answers, the next answers after 3 s
      let calls = 0;
      let released = false;
      await page.route('**/start/sample/history.json', async (route) => {
        calls++;
        if (calls === 1) return;
        await new Promise((r) => setTimeout(r, 3000));
        released = true;
        await route.continue();
      });
      await open(page, size, SAMPLE);
      await expect(page.getByTestId('app-shell')).toHaveAttribute('data-first-run', 'applied', { timeout: 15_000 });
      await expect.poll(() => calls).toBe(1);
      const welcome = page.getByTestId('welcome-sheet');
      await welcome.waitFor({ state: 'visible', timeout: 8000 }).catch(() => undefined);
      if (await welcome.isVisible()) await page.getByTestId('welcome-done').click();
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await savedPlies(page, 2);
      // The history is being imported: without a game the app would open on the Story
      await page.evaluate(() => localStorage.setItem('wc.story.v1', 'importing'));

      await reload(page);
      expect(page.url()).toContain(SAMPLE);
      await expect(page.getByTestId('app-shell')).toHaveAttribute('data-first-run', 'already');
      expect(await mode(page)).toBe('play');
      await expectPausedView(page, 'Game restored · your move');
      // The interrupted import goes on by itself while the game waits
      await expect.poll(() => calls, { timeout: 15_000 }).toBe(2);
      expect(released).toBe(false);
      await expect
        .poll(
          () => page.evaluate(async () => (await (await window.__wizardChessLibraryReady!).library.list()).length),
          { timeout: 30_000 },
        )
        .toBe(30);
      expect(await mode(page)).toBe('play');
      await expectPausedView(page, 'Game restored · your move');
    });

    test('a save the browser refuses keeps the game counted as running, even paused', async ({ page }) => {
      test.setTimeout(90_000);
      await open(page, size);
      await page.evaluate((key) => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k: string, v: string) {
          if (k === key) throw new DOMException('full', 'QuotaExceededError');
          original.call(this, k, v);
        };
      }, KEY);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      await page.waitForTimeout(300);
      expect(await rawRecord(page)).toBeNull();
      await setHidden(page, true);
      await setHidden(page, false);
      expect(await state(page)).toMatchObject({ paused: true, running: true });
      await expect(pausedChip(page)).toBeVisible();
    });
  });
}
