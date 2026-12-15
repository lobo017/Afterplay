import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PHONE_SIZES, phoneSize, type PhoneSize } from './helpers/device';

// Resign asks first (audit 2026-12-13, round 1, item 5). The ⋯ menu's Resign item puts an inline confirm
// ("Resign this game?", Keep playing focused, Resign) in place of the action row. Keep playing or Escape closes it and
// focus goes back to the ⋯ button; the clock keeps running while it is open; a game that ends while it is open (here a
// flag) hides it. `controller.resign()` stays immediate for the API.

const SCREENSHOT_DIR = path.join('test-results', 'phone-resign-confirm-screens');
// The phone sizes: 390x844 and 375x667, or 412x839 and 360x740 on chromium-android (tests/e2e/helpers/device.ts)

const plies = (page: Page) =>
  page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().getMainLine().length);
const isOver = (page: Page) => page.evaluate(() => window.__wizardChessPlay!.controller.isGameOver());
const whiteMs = (page: Page) =>
  page.evaluate(() => window.__wizardChessPlay!.controller.getClock().getSnapshot().whiteMs);

/** A tap on a touch device, a click elsewhere. */
async function press(page: Page, testId: string): Promise<void> {
  const el = page.getByTestId(testId);
  if (test.info().project.use.hasTouch) await el.tap();
  else await el.click();
}

async function openGame(page: Page, size: { width: number; height: number }, botDelayMs = 5): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.getByTestId('play-layout')).toBeVisible();
  await page.evaluate((ms) => window.__wizardChessPlay!.controller.setBotMoveDelayMs(ms), botDelayMs);
}

async function startGame(page: Page): Promise<void> {
  await press(page, 'btn-new-game');
  await expect(page.getByTestId('game-view')).toBeVisible();
  // I play White (the board is not flipped)
  expect(await page.evaluate(() => window.__wizardChessPlay!.controller.getBoard().isFlipped())).toBe(false);
}

/** My move by two taps; `pliesAfter` is the ply count to wait for (2 once the bot has replied). */
async function play(page: Page, from: string, to: string, pliesAfter: number): Promise<void> {
  const layout = page.getByTestId('play-layout');
  await layout.getByTestId(`square-${from}`).click();
  await layout.getByTestId(`square-${to}`).click();
  await expect.poll(() => plies(page), { timeout: 20_000 }).toBe(pliesAfter);
}

async function openConfirm(page: Page): Promise<void> {
  await press(page, 'play-menu');
  await press(page, 'btn-resign');
  await expect(page.getByTestId('resign-confirm')).toBeVisible();
}

/** The visible band: below the sticky top bar and above a fixed bottom nav. */
const band = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>('.wc-topbar');
    const nav = document.querySelector<HTMLElement>('.wc-nav');
    const navFixed = !!nav && getComputedStyle(nav).position === 'fixed';
    return {
      top: bar ? bar.getBoundingClientRect().bottom : 0,
      bottom: navFixed ? nav!.getBoundingClientRect().top : innerHeight,
      width: innerWidth,
    };
  });

const box = (page: Page, testId: string) =>
  page.evaluate((id) => {
    const r = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
  }, testId);

for (const slot of PHONE_SIZES) {
  test.describe(`Play — resign asks first (${slot.title})`, () => {
    let size: PhoneSize = { ...slot.iphone };
    test.beforeEach(() => {
      size = phoneSize(slot);
    });
    test('Resign opens the confirm: the game goes on, the clock runs, focus is on Keep playing', async ({ page }) => {
      await openGame(page, size);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);
      const rowHeight = (await box(page, 'play-actions')).height;

      await openConfirm(page);
      const confirm = page.getByTestId('resign-confirm');
      await expect(confirm).toHaveAttribute('role', 'alertdialog');
      await expect(confirm).toHaveAccessibleName('Resign this game?');
      await expect(confirm).toContainText('Resign this game?');
      await expect(page.getByTestId('btn-resign-keep')).toHaveText('Keep playing');
      await expect(page.getByTestId('btn-resign-confirm')).toHaveText('Resign');
      await expect(page.getByTestId('btn-resign-keep')).toBeFocused();
      await expect(page.getByTestId('play-actions')).toBeHidden();
      await expect(page.getByTestId('play-menu-list')).toBeHidden();

      // Not over: no result, and my clock is still running (White to move)
      expect(await isOver(page)).toBe(false);
      await expect(page.getByTestId('game-status-banner')).not.toContainText('resigned');
      expect(await page.evaluate(() => window.__wizardChessPlay!.controller.getClock().isRunning())).toBe(true);
      const before = await whiteMs(page);
      await expect.poll(() => whiteMs(page), { timeout: 5_000 }).toBeLessThan(before - 300);

      // In the action row's box, and fully on screen between the top bar and the nav
      const b = await box(page, 'resign-confirm');
      const area = await band(page);
      expect(b.height).toBeLessThanOrEqual(rowHeight + 0.5);
      expect(b.top).toBeGreaterThanOrEqual(area.top - 0.5);
      expect(b.bottom).toBeLessThanOrEqual(area.bottom + 0.5);
      expect(b.left).toBeGreaterThanOrEqual(-0.5);
      expect(b.right).toBeLessThanOrEqual(area.width + 0.5);
      for (const id of ['btn-resign-keep', 'btn-resign-confirm']) {
        const btn = await box(page, id);
        expect(btn.height).toBeGreaterThanOrEqual(44);
        expect(btn.right).toBeLessThanOrEqual(b.right + 0.5);
      }
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `resign-confirm-${test.info().project.name}-${size.width}x${size.height}.png`),
      });
    });

    test('Keep playing and Escape both close it and the game goes on', async ({ page }) => {
      await openGame(page, size);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);

      await openConfirm(page);
      await press(page, 'btn-resign-keep');
      await expect(page.getByTestId('resign-confirm')).toBeHidden();
      await expect(page.getByTestId('play-actions')).toBeVisible();
      await expect(page.getByTestId('play-menu')).toBeFocused();
      expect(await isOver(page)).toBe(false);
      await play(page, 'd2', 'd4', 4);

      await openConfirm(page);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('resign-confirm')).toBeHidden();
      await expect(page.getByTestId('play-actions')).toBeVisible();
      await expect(page.getByTestId('play-menu')).toBeFocused();
      expect(await isOver(page)).toBe(false);
      await play(page, 'g1', 'f3', 6);
      expect(await isOver(page)).toBe(false);
    });

    test('Resign ends the game with "White resigned"', async ({ page }) => {
      await openGame(page, size);
      await startGame(page);
      await play(page, 'e2', 'e4', 2);

      await openConfirm(page);
      await press(page, 'btn-resign-confirm');
      await expect(page.getByTestId('game-status-banner')).toContainText('White resigned');
      expect(await isOver(page)).toBe(true);
      await expect(page.getByTestId('resign-confirm')).toBeHidden();
      await expect(page.getByTestId('play-actions')).toBeHidden();
      await expect(page.getByTestId('game-over-actions')).toBeVisible();
      // Focus was in the confirm: it moves to the row that replaced it
      await expect(page.getByTestId('btn-review-game')).toBeFocused();
    });

    test('a flag while it is open hides it', async ({ page }) => {
      // 1+0, and a bot that takes 10 s (the settings' longest; with min = max the think time ignores the clock), so its
      // clock runs out while it is to move
      await openGame(page, size, 10_000);
      await press(page, 'time-control-1+0');
      await startGame(page);
      await play(page, 'e2', 'e4', 1);
      await page.evaluate(() => {
        const clock = window.__wizardChessPlay!.controller.getClock();
        clock.setTimes(clock.getSnapshot().whiteMs, 4_000);
      });

      await openConfirm(page);
      expect(await isOver(page)).toBe(false);
      await expect(page.getByTestId('game-status-banner')).toContainText('White wins on time', { timeout: 10_000 });
      await expect(page.getByTestId('resign-confirm')).toBeHidden();
      await expect(page.getByTestId('play-actions')).toBeHidden();
      await expect(page.getByTestId('game-over-actions')).toBeVisible();
      // Focus was in the confirm: it moves to the row that replaced it
      await expect(page.getByTestId('btn-review-game')).toBeFocused();
    });
  });
}
