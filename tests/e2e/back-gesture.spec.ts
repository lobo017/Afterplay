import { expect, test, type Page } from '@playwright/test';

// The phone's back gesture (audit round 2, item 3; src/ui/back-stack.ts). Overlays (sheets, menus, confirms, the
// promotion picker) each hold one history entry while open, so back closes them; the four tabs are flat (back from any
// tab goes to the screen the app opened on); sub-screens (a game opened into Review, a Train session) sit on their tab.
// Back never ends a game: on the start screen with a game running, the first back says the game is saved and only the
// second one leaves. That guard entry is pushed inside the tap or click that makes the game run. A close from the UI
// pops its own entry, and opens and closes are serialized, so no entry goes stale. `page.goBack()` is the browser's
// back; it does not model Chrome's rule that skips entries pushed without a user gesture (the real-phone check does).
//
// Runs on every project (chromium, webkit, webkit-iphone, chromium-android).

/** A page of its own before the app, so that back from the start screen has somewhere to go. */
const BEFORE = 'about:blank';
const SAMPLE = '/start/sample/';

interface BackState {
  keys: string[];
  kinds: string[];
  settled: boolean;
  entry: { keys?: string[]; k?: string } | null;
  path: string;
  length: number;
}

const backState = (page: Page): Promise<BackState> =>
  page.evaluate(() => {
    const api = window.__wizardChessBack!;
    return {
      keys: api.keys(),
      kinds: api.kinds(),
      settled: api.settled(),
      entry: history.state as { keys?: string[]; k?: string } | null,
      path: location.pathname,
      length: history.length,
    };
  });

/** Waits until the app has no history step of its own in flight (a close from the UI pops its entry a moment later). */
async function settled(page: Page): Promise<void> {
  await expect.poll(async () => (await backState(page)).settled, { timeout: 5000 }).toBe(true);
}

/** The browser's back, then the app's own reply to it. */
async function back(page: Page): Promise<void> {
  await settled(page);
  await page.goBack();
  if (page.url() !== BEFORE) await settled(page);
}

/** A tap on a touch device, a click elsewhere. */
async function press(page: Page, testId: string): Promise<void> {
  const el = page.getByTestId(testId).first();
  if (test.info().project.use.hasTouch) await el.tap();
  else await el.click();
}

const mode = (page: Page) => page.getByTestId('app-shell').getAttribute('data-mode');

/** Marks this document, so a later check can tell that back did not load the page again. */
const markDocument = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __backMark: number }).__backMark = 1));
const sameDocument = (page: Page) =>
  page.evaluate(() => (window as unknown as { __backMark?: number }).__backMark === 1);

async function openApp(page: Page, url = '/'): Promise<void> {
  await page.goto(BEFORE);
  await page.goto(url);
  await expect(page.getByTestId('app-shell')).toBeVisible();
  // (a #link opens its own screen; otherwise the app opens on Play)
  if (!url.includes('#')) await expect(page.getByTestId('play-layout').getByTestId('chess-board')).toBeVisible();
  await settled(page);
  await markDocument(page);
}

async function expectLeft(page: Page): Promise<void> {
  await expect(page).toHaveURL(BEFORE);
}

const gameState = (page: Page) =>
  page.evaluate(() => {
    const c = window.__wizardChessPlay!.controller;
    return { inProgress: c.isGameInProgress(), running: c.isGameRunning(), paused: c.isPaused(), over: c.isGameOver() };
  });
const plies = (page: Page) =>
  page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().getMainLine().length);

/** A new game as White against a bot that answers at once, and my first move (1. e4) by two taps or clicks. */
async function startRunningGame(page: Page): Promise<void> {
  await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(5));
  await press(page, 'btn-new-game');
  await expect(page.getByTestId('game-view')).toBeVisible();
  const layout = page.getByTestId('play-layout');
  await layout.getByTestId('square-e2').click();
  await layout.getByTestId('square-e4').click();
  await expect.poll(() => plies(page), { timeout: 30_000 }).toBe(2);
  await settled(page);
}

function gamesPgn(n: number): string {
  const games: string[] = [];
  for (let i = 0; i < n; i++) {
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String(Math.floor(i / 28) + 1).padStart(2, '0');
    games.push(
      `[Event "Back test"]\n[Site "local"]\n[Date "2024.${month}.${day}"]\n[White "Me"]\n[Black "Opponent ${i}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0\n`,
    );
  }
  return games.join('\n');
}

/** Where the Library is scrolled: the window and every scrolled ancestor of the rows. */
const libraryScroll = (page: Page) =>
  page.evaluate(() => {
    const out: number[] = [Math.round(window.scrollY)];
    let el: HTMLElement | null = document.querySelector<HTMLElement>('[data-testid="games-rows"]');
    while (el) {
      out.push(Math.round(el.scrollTop));
      el = el.parentElement;
    }
    return out;
  });

test.describe('the back gesture', () => {
  test('1. Settings open: back closes it, the URL is unchanged and the page is still the app', async ({ page }) => {
    await openApp(page);
    const before = await backState(page);
    await press(page, 'btn-settings');
    await expect(page.getByTestId('settings-sheet')).toBeVisible();
    await settled(page);
    expect((await backState(page)).kinds).toEqual(['layer']);
    const url = page.url();
    await back(page);
    await expect(page.getByTestId('settings-sheet')).toBeHidden();
    expect(page.url()).toBe(url);
    expect(await sameDocument(page)).toBe(true);
    await expect(page.getByTestId('play-layout')).toBeVisible();
    const after = await backState(page);
    expect(after.keys).toEqual([]);
    expect(after.length).toBe(before.length + 1);
  });

  test('2. a ⋯ menu: back closes it and stays on its screen', async ({ page }) => {
    await openApp(page);
    await press(page, 'mode-tab-games');
    await page.evaluate(() => window.__wizardChessLibraryReady);
    await expect(page.getByTestId('games-list')).toBeVisible();
    await press(page, 'btn-games-import');
    await expect(page.getByTestId('btn-games-import-popup')).toBeVisible();
    await back(page);
    await expect(page.getByTestId('btn-games-import-popup')).toBeHidden();
    expect(await mode(page)).toBe('games');
    expect(await sameDocument(page)).toBe(true);
  });

  test('3. tabs are flat: Play → Games → Train, back → Play (the start screen), back → leaves', async ({ page }) => {
    await openApp(page);
    await press(page, 'mode-tab-games');
    expect(page.url()).toMatch(/#games$/);
    await press(page, 'mode-tab-train');
    expect(page.url()).toMatch(/#train$/);
    await settled(page);
    expect((await backState(page)).kinds).toEqual(['screen']);
    await back(page);
    expect(await mode(page)).toBe('play');
    await expect(page.getByTestId('mode-tab-play')).toHaveAttribute('aria-current', 'page');
    expect(await sameDocument(page)).toBe(true);
    await back(page);
    await expectLeft(page);
  });

  test('4. Games › Library → a game in Review → back → the Library, its tab and scroll kept', async ({ page }) => {
    test.setTimeout(90_000);
    await openApp(page);
    await page.evaluate(async (pgn) => {
      const api = await window.__wizardChessLibraryReady!;
      await api.library.importPgnText(pgn);
    }, gamesPgn(40));
    await press(page, 'mode-tab-games');
    await expect(page.getByTestId('games-row')).toHaveCount(40);
    // The list draws again once the import's changes settle: wait until a row holds still for 300 ms
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const at = () => document.querySelectorAll<HTMLElement>('[data-testid="games-row"]')[30];
          const first = at();
          if (!first) return false;
          await new Promise((resolve) => setTimeout(resolve, 300));
          return at() === first;
        }),
      )
      .toBe(true);
    const row = page.getByTestId('games-row').nth(30);
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const scrolled = await libraryScroll(page);
    expect(scrolled.some((v) => v > 0)).toBe(true);
    await row.click();
    await expect.poll(() => mode(page)).toBe('review');
    expect(page.url()).toMatch(/#review$/);
    await back(page);
    expect(await mode(page)).toBe('games');
    await expect(page.getByTestId('games-tab-library')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('games-list')).toBeVisible();
    await expect.poll(() => libraryScroll(page)).toEqual(scrolled);
    expect(await sameDocument(page)).toBe(true);
  });

  test('5. the Train hub → a session → back → the hub', async ({ page }) => {
    test.setTimeout(90_000);
    await openApp(page, '/#train');
    await page.evaluate(() => window.__wizardChessPuzzlesReady);
    await expect(page.getByTestId('today-screen')).toHaveAttribute('data-state', 'ready');
    await press(page, 'btn-train-start');
    await expect(page.getByTestId('train-session')).toBeVisible();
    await back(page);
    await expect(page.getByTestId('train-hub')).toBeVisible();
    await expect(page.getByTestId('train-session')).toBeHidden();
    expect(await mode(page)).toBe('train');
    expect(await sameDocument(page)).toBe(true);
  });

  test('6. a running game: Resign asks first, and back means Keep playing', async ({ page }) => {
    test.setTimeout(90_000);
    await openApp(page);
    await startRunningGame(page);
    await press(page, 'play-menu');
    await press(page, 'btn-resign');
    await expect(page.getByTestId('resign-confirm')).toBeVisible();
    await back(page);
    await expect(page.getByTestId('resign-confirm')).toBeHidden();
    await expect(page.getByTestId('play-actions')).toBeVisible();
    expect(await gameState(page)).toMatchObject({ inProgress: true, over: false });
    expect(await mode(page)).toBe('play');
  });

  test('7. a running game on the start screen: back says it is saved, back again leaves, and it comes back paused', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openApp(page);
    await startRunningGame(page);
    await back(page);
    await expect(page.getByTestId('back-notice')).toBeVisible();
    await expect(page.getByTestId('back-notice')).toHaveText('Your game is saved · press back again to leave');
    expect(await gameState(page)).toMatchObject({ inProgress: true, running: true });
    expect(await sameDocument(page)).toBe(true);
    await back(page);
    await expectLeft(page);
    await page.goto('/');
    await expect(page.getByTestId('paused-chip')).toBeVisible();
    expect(await gameState(page)).toMatchObject({ inProgress: true, running: false, paused: true });
    expect(await plies(page)).toBe(2);
  });

  test('8. the promotion picker: back cancels it and the board is unchanged', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() =>
      window.__wizardChessPlay!.controller.loadPosition('2r1kbnr/Pppppppp/8/8/8/8/1PPPPPPP/RNBQKBNR w KQk - 0 1', 'w'),
    );
    const fen = () => page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().currentNode.fen);
    const before = await fen();
    const layout = page.getByTestId('play-layout');
    await layout.getByTestId('square-a7').click();
    await layout.getByTestId('square-a8').click();
    await expect(page.getByTestId('promotion-picker')).toBeVisible();
    await back(page);
    await expect(page.getByTestId('promotion-picker')).toBeHidden();
    expect(await fen()).toBe(before);
    await expect(layout.getByTestId('piece-a7')).toBeVisible();
    expect(await plies(page)).toBe(0);
    expect(await sameDocument(page)).toBe(true);
  });

  test('9. a first-run link keeps its path through sheets, tabs and back', async ({ page }) => {
    await openApp(page, SAMPLE);
    const paths: string[] = [(await backState(page)).path];
    // The link's welcome opens by itself, a moment after the page (the Add to Home Screen guide counts as seen in this
    // run): back closes it like any sheet
    const welcome = page.getByTestId('welcome-sheet');
    await expect(welcome).toBeVisible();
    await back(page);
    await expect(welcome).toBeHidden();
    paths.push((await backState(page)).path);
    await press(page, 'btn-settings');
    await expect(page.getByTestId('settings-sheet')).toBeVisible();
    paths.push((await backState(page)).path);
    await back(page);
    await expect(page.getByTestId('settings-sheet')).toBeHidden();
    paths.push((await backState(page)).path);
    await press(page, 'mode-tab-games');
    paths.push((await backState(page)).path);
    expect(page.url()).toMatch(/\/start\/sample\/#games$/);
    await back(page);
    expect(await mode(page)).toBe('play');
    paths.push((await backState(page)).path);
    expect(new Set(paths)).toEqual(new Set([SAMPLE]));
    expect(await sameDocument(page)).toBe(true);
  });

  test('10. a close by the X leaves no stale entry: back then goes to the screen before', async ({ page }) => {
    await openApp(page);
    await press(page, 'mode-tab-games');
    await press(page, 'btn-settings');
    await expect(page.getByTestId('settings-sheet')).toBeVisible();
    await press(page, 'settings-sheet-close');
    await expect(page.getByTestId('settings-sheet')).toBeHidden();
    await back(page);
    expect(await mode(page)).toBe('play');
    expect(await sameDocument(page)).toBe(true);
    await back(page);
    await expectLeft(page);
  });

  test('11. the close race: an overlay closed and another opened in one task keeps its entry', async ({ page }) => {
    await openApp(page);
    await press(page, 'mode-tab-games');
    await page.evaluate(() => window.__wizardChessLibraryReady);
    await expect(page.getByTestId('games-list')).toBeVisible();
    await settled(page);
    const lengthBefore = (await backState(page)).length;
    await press(page, 'btn-settings');
    await expect(page.getByTestId('settings-sheet')).toBeVisible();
    await settled(page);
    // No await between the close and the open: the menu opens while the sheet's pop is still on its way
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-testid="settings-sheet-close"]')!.click();
      document.querySelector<HTMLElement>('[data-testid="btn-games-import"]')!.click();
    });
    await settled(page);
    await page.waitForTimeout(300);
    await expect(page.getByTestId('settings-sheet')).toBeHidden();
    await expect(page.getByTestId('btn-games-import-popup')).toBeVisible();
    const after = await backState(page);
    expect(after.length).toBe(lengthBefore + 1);
    expect(after.kinds).toEqual(['screen', 'layer']);
    await back(page);
    await expect(page.getByTestId('btn-games-import-popup')).toBeHidden();
    expect(await mode(page)).toBe('games');
    await back(page);
    expect(await mode(page)).toBe('play');
    await back(page);
    await expectLeft(page);
  });

  test('12. the guard comes from the gesture: the first move, Resume and Play with the bot first; not a restore', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const isGuard = async () => (await backState(page)).entry?.k === 'guard';
    await openApp(page);
    expect(await isGuard()).toBe(false);
    // The first move of a new game
    await startRunningGame(page);
    expect(await isGuard()).toBe(true);
    // A reload of the game (restored paused): no guard until a tap
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId('paused-chip')).toBeVisible();
    await settled(page);
    expect(await gameState(page)).toMatchObject({ inProgress: true, paused: true, running: false });
    expect(await isGuard()).toBe(false);
    expect((await backState(page)).keys).toEqual([]);
    // Resume
    await press(page, 'btn-resume-game');
    await settled(page);
    expect(await gameState(page)).toMatchObject({ running: true });
    expect(await isGuard()).toBe(true);
    // The game ends: the guard goes, with no navigation (the same entry, replaced)
    const guardKeys = (await backState(page)).entry?.keys;
    await press(page, 'play-menu');
    await press(page, 'btn-resign');
    await press(page, 'btn-resign-confirm');
    await expect(page.getByTestId('game-over-actions')).toBeVisible();
    await settled(page);
    expect(await isGuard()).toBe(false);
    expect((await backState(page)).entry?.keys).toEqual(guardKeys);
    // Play with the bot moving first
    await press(page, 'btn-game-over-new');
    await press(page, 'play-as-b');
    await press(page, 'btn-new-game');
    await settled(page);
    expect(await isGuard()).toBe(true);
  });
});
