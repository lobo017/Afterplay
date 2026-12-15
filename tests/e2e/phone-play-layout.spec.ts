import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PHONE_SIZES, phoneSize, type PhoneSize } from './helpers/device';

// Play on a phone (audit 2026-12-13, round 1, item 2): scroll, fit, Play reachable. Up to 760 px wide:
// - starting a game, or coming back to Play from another screen, shows the page from the top;
// - the New game card's Play button (and the "ends the game" confirm in its place) stays on screen above the bottom
//   nav while the card scrolls under it;
// - the game's action row (or the resign confirm, or the game-over row) sits right after my player bar, above the
//   Moves / Analysis tabs, in the page's order as well (Tab follows the screen); wider than 760 px it stays at the
//   panel's foot;
// - the board is capped by the screen's height, so both player bars, the status header and the action row fit between
//   the top bar and the bottom nav; the waiting board has the same cap, so it does not jump when Play is pressed.

const SCREENSHOT_DIR = path.join('test-results', 'phone-play-layout-screens');
// The phone sizes: 390x844 and 375x667, or 412x839 and 360x740 on chromium-android (tests/e2e/helpers/device.ts)
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ACTION_BUTTONS = ['btn-hint', 'btn-takeback', 'btn-flip-board', 'play-menu'];

const shot = (name: string, size: { width: number; height: number }) =>
  path.join(SCREENSHOT_DIR, `${test.info().project.name}-${size.width}x${size.height}-${name}.png`);

async function openPlay(page: Page, size: { width: number; height: number }, botDelayMs = 5): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.getByTestId('play-layout')).toBeVisible();
  await page.evaluate((ms) => window.__wizardChessPlay!.controller.setBotMoveDelayMs(ms), botDelayMs);
}

/** A tap on a touch device, a click elsewhere. */
async function press(page: Page, testId: string): Promise<void> {
  const el = page.getByTestId(testId);
  if (test.info().project.use.hasTouch) await el.tap();
  else await el.click();
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

async function scrollToBottom(page: Page): Promise<number> {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  const y = await scrollY(page);
  expect(y, 'the page can scroll').toBeGreaterThan(0);
  return y;
}

/** The band the page shows: below the sticky top bar, above the fixed bottom nav. */
const band = (page: Page) =>
  page.evaluate(() => ({
    top: document.querySelector<HTMLElement>('.wc-topbar')!.getBoundingClientRect().bottom,
    bottom: document.querySelector<HTMLElement>('.wc-nav')!.getBoundingClientRect().top,
  }));

/** The element's box on screen. A selector starting with "." or "[" is a CSS selector, anything else a test id. */
const boxOf = (page: Page, target: string) =>
  page.evaluate((t) => {
    const sel = /^[.[]/.test(t) ? t : `[data-testid="${t}"]`;
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
  }, target);

/** Every target is shown and lies fully between the top bar's bottom and the nav's top. */
async function expectInBand(page: Page, targets: string[]): Promise<void> {
  const b = await band(page);
  for (const t of targets) {
    const r = await boxOf(page, t);
    expect(r, `${t} exists`).not.toBeNull();
    expect(r!.height, `${t} is shown`).toBeGreaterThan(0);
    expect(r!.top, `${t} top (${r!.top.toFixed(1)}) below the top bar (${b.top.toFixed(1)})`).toBeGreaterThanOrEqual(
      b.top - 0.5,
    );
    expect(
      r!.bottom,
      `${t} bottom (${r!.bottom.toFixed(1)}) above the nav (${b.bottom.toFixed(1)})`,
    ).toBeLessThanOrEqual(b.bottom + 0.5);
  }
}

/** Each control is at least 44 px tall; with soft, every one is measured and reported in the same run. */
async function expectTouchSize(page: Page, ids: string[], { soft = false } = {}): Promise<void> {
  for (const id of ids) {
    const r = await boxOf(page, id);
    (soft ? expect.soft : expect)(r!.height, `${id} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
  }
}

const GAME_FRAME = ['player-bar-top', 'player-bar-bottom', '[data-testid="game-view"] .wc-status-header'];

/** The board frame and one square, as laid out now. */
const boardSize = (page: Page) =>
  page.evaluate(() => {
    const layout = document.querySelector<HTMLElement>('[data-testid="play-layout"]')!;
    const frame = layout.querySelector<HTMLElement>('[data-testid="chess-board-frame"]')!.getBoundingClientRect();
    const square = layout.querySelector<HTMLElement>('[data-testid="square-a1"]')!.getBoundingClientRect();
    return { frame: frame.width, frameLeft: frame.left, square: square.width, layout: layout.clientWidth };
  });

/** Where the three action rows are in the page: the test id of the element just before each. */
const actionOrder = (page: Page) =>
  page.evaluate(() => {
    const prev = (id: string) => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.previousElementSibling as HTMLElement;
      return el.dataset.testid ?? el.className;
    };
    const actions = document.querySelector<HTMLElement>('[data-testid="play-actions"]')!;
    const tabs = document.querySelector<HTMLElement>('[data-testid="play-tab-moves"]')!;
    return {
      actions: prev('play-actions'),
      confirm: prev('resign-confirm'),
      gameOver: prev('game-over-actions'),
      // Document (and so Tab) order: the action row before the tabs?
      actionsBeforeTabs: !!(actions.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });

const PHONE_ORDER = {
  actions: 'player-bar-bottom',
  confirm: 'play-actions',
  gameOver: 'resign-confirm',
  actionsBeforeTabs: true,
};
const DESKTOP_ORDER = {
  actions: 'wc-panel-body',
  confirm: 'play-actions',
  gameOver: 'resign-confirm',
  actionsBeforeTabs: false,
};

for (const slot of PHONE_SIZES) {
  test.describe(`Play on a phone: scroll and fit (${slot.title})`, () => {
    let size: PhoneSize = { ...slot.iphone };
    test.beforeEach(() => {
      size = phoneSize(slot);
    });
    test('a fresh Play tab shows Play between the top bar and the nav, at the top of the page', async ({ page }) => {
      await openPlay(page, size);
      await expect(page.getByTestId('new-game-card')).toBeVisible();
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, ['btn-new-game']);
      await page.screenshot({ path: shot('setup', size) });

      // Scrolled to the card's end, Play is still in the band (and still the only primary action there)
      await scrollToBottom(page);
      await expectInBand(page, ['btn-new-game']);
    });

    test('scrolled down, Play starts the game at the top: bars, status and actions all on screen', async ({ page }) => {
      await openPlay(page, size);
      const setup = await boardSize(page);
      await scrollToBottom(page);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, [...GAME_FRAME, 'play-actions', ...ACTION_BUTTONS]);
      await expectTouchSize(page, ACTION_BUTTONS);
      // The board did not jump when Play was pressed
      const game = await boardSize(page);
      expect(game.frame).toBeCloseTo(setup.frame, 1);
      expect(game.frameLeft).toBeCloseTo(setup.frameLeft, 1);
      test.info().annotations.push({
        type: 'board size',
        description: `${test.info().project.name} ${size.width}x${size.height}: frame ${game.frame.toFixed(1)} px, square ${game.square.toFixed(2)} px (layout ${game.layout} px)`,
      });
      await page.screenshot({ path: shot('game', size) });
    });

    test('the premove chip, the resign confirm and the game-over row keep everything on screen', async ({ page }) => {
      await openPlay(page, size, 60_000);
      await scrollToBottom(page);
      // Me as Black, the bot (White) thinking for a minute: a premove can be queued
      await page.evaluate((fen) => window.__wizardChessPlay!.controller.loadPosition(fen, 'b'), START_FEN);
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await scrollY(page)).toBe(0);
      await page.evaluate(() => window.__wizardChessPlay!.controller.getBoard().setPremove({ from: 'e7', to: 'e5' }));
      await expect(page.getByTestId('premove-chip')).toBeVisible();
      await expectInBand(page, [
        ...GAME_FRAME,
        'premove-chip',
        'btn-premove-cancel',
        'play-actions',
        ...ACTION_BUTTONS,
      ]);
      await expectTouchSize(page, ['btn-premove-cancel', ...ACTION_BUTTONS]);
      await page.screenshot({ path: shot('game-premove-chip', size) });

      // The resign confirm, in the action row's place
      await press(page, 'play-menu');
      await press(page, 'btn-resign');
      await expect(page.getByTestId('resign-confirm')).toBeVisible();
      await expect(page.getByTestId('play-actions')).toBeHidden();
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, [...GAME_FRAME, 'resign-confirm', 'btn-resign-keep', 'btn-resign-confirm']);
      await expectTouchSize(page, ['btn-resign-keep', 'btn-resign-confirm']);
      await page.screenshot({ path: shot('game-resign-confirm', size) });

      // Resign: the game-over row
      await press(page, 'btn-resign-confirm');
      await expect(page.getByTestId('game-over-actions')).toBeVisible();
      await expect(page.getByTestId('game-status-banner')).toContainText('resigned');
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, [...GAME_FRAME, 'game-over-actions', 'btn-review-game', 'btn-game-over-new']);
      await expectTouchSize(page, ['btn-review-game', 'btn-game-over-new']);
      await page.screenshot({ path: shot('game-over', size) });
    });

    test('with a game in progress, Play on the card asks in the sticky foot; ending it starts at the top', async ({
      page,
    }) => {
      await openPlay(page, size);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('game-view')).toBeVisible();
      // My first move and the bot's reply: a game in progress
      const layout = page.getByTestId('play-layout');
      await layout.getByTestId('square-e2').click();
      await layout.getByTestId('square-e4').click();
      await expect
        .poll(() => page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().getMainLine().length), {
          timeout: 20_000,
        })
        .toBe(2);
      expect(await page.evaluate(() => window.__wizardChessPlay!.controller.isGameInProgress())).toBe(true);

      // ⋯ › New game…, scrolled to the card's end: Play asks first, in the foot above the nav
      await press(page, 'play-menu');
      await press(page, 'menu-new-game');
      await expect(page.getByTestId('new-game-card')).toBeVisible();
      await scrollToBottom(page);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('new-game-confirm')).toBeVisible();
      await expect(page.getByTestId('btn-new-game')).toBeHidden();
      // Both buttons measured (Keep playing, End it and play), then the fit
      await expectTouchSize(page, ['btn-new-game-keep', 'btn-new-game-end'], { soft: true });
      await expectInBand(page, ['new-game-confirm', 'btn-new-game-keep', 'btn-new-game-end']);
      await page.screenshot({ path: shot('setup-confirm-end', size) });

      // End it and play: a new game, shown from the top
      await press(page, 'btn-new-game-end');
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().getMainLine().length)).toBe(
        0,
      );
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, [...GAME_FRAME, 'play-actions']);
    });

    test('back on Play from Games: the top of the page', async ({ page }) => {
      await openPlay(page, size);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('game-view')).toBeVisible();
      await scrollToBottom(page);
      await press(page, 'mode-tab-games');
      await expect(page.getByTestId('mode-tab-games')).toHaveAttribute('aria-current', 'page');
      // Games scrolled as far as it goes (it may be short; the scroll kept from Play is then clamped to it)
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await press(page, 'mode-tab-play');
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await scrollY(page)).toBe(0);
      await expectInBand(page, [...GAME_FRAME, 'play-actions']);
    });

    test('the action row is right after my player bar, above the tabs, in the page order too', async ({ page }) => {
      await openPlay(page, size);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('game-view')).toBeVisible();
      expect(await actionOrder(page)).toEqual(PHONE_ORDER);
      // On screen: the action row is below my bar and above the tabs
      const bar = (await boxOf(page, 'player-bar-bottom'))!;
      const actions = (await boxOf(page, 'play-actions'))!;
      const tabs = (await boxOf(page, 'play-tab-moves'))!;
      expect(actions.top).toBeGreaterThanOrEqual(bar.bottom);
      expect(actions.bottom).toBeLessThanOrEqual(tabs.top);
    });

    test('the Moves tab is reachable by scrolling', async ({ page }) => {
      await openPlay(page, size);
      await press(page, 'btn-new-game');
      await expect(page.getByTestId('game-view')).toBeVisible();
      const tab = page.getByTestId('play-tab-moves');
      await tab.scrollIntoViewIfNeeded();
      await expectInBand(page, ['play-tab-moves', 'play-tab-analysis']);
      await press(page, 'play-tab-analysis');
      await expect(page.getByTestId('play-tab-analysis')).toHaveAttribute('aria-selected', 'true');
      await press(page, 'play-tab-moves');
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('move-history-list')).toBeVisible();
    });

    if (slot === PHONE_SIZES[1]) {
      // the short phone (375x667; 360x740 on Android)
      test('a board square is at least 40 px', async ({ page }) => {
        await openPlay(page, size);
        const setup = await boardSize(page);
        expect(setup.square).toBeGreaterThanOrEqual(40);
        await press(page, 'btn-new-game');
        await expect(page.getByTestId('game-view')).toBeVisible();
        expect((await boardSize(page)).square).toBeGreaterThanOrEqual(40);
      });
    } else {
      test('a tall phone keeps the board as wide as the screen', async ({ page }) => {
        await openPlay(page, size);
        const b = await boardSize(page);
        // The layout's whole width (the board column is not capped at this height)
        expect(b.frame).toBeCloseTo(b.layout, 0);
        expect(b.frame).toBeGreaterThanOrEqual(370);
      });
    }
  });
}

test.describe('Play: the action row on a wide screen', () => {
  test('at 1440x900 the actions stay at the panel foot, and a phone-to-desktop resize puts them back', async ({
    page,
  }) => {
    await openPlay(page, { width: 1440, height: 900 });
    await page.getByTestId('btn-new-game').click();
    await expect(page.getByTestId('game-view')).toBeVisible();
    expect(await actionOrder(page)).toEqual(DESKTOP_ORDER);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => actionOrder(page)).toEqual(PHONE_ORDER);
    // Focus inside the moved row stays where it was
    await page.getByTestId('btn-flip-board').focus();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(() => actionOrder(page)).toEqual(DESKTOP_ORDER);
    await expect(page.getByTestId('btn-flip-board')).toBeFocused();
  });
});
