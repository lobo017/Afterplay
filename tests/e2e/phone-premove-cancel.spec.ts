import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PHONE_SIZES, isTouchProject, phoneSize } from './helpers/device';

// Cancelling premoves on a touch screen (audit 2026-12-13, round 1, item 4). A touch screen has no right-click and no
// Escape, so:
// - a tap (or click) on a square that is not a premove target clears the queue and the selection;
// - a press that starts a drag does not;
// - tapping one of my pieces selects it and keeps the queue, tapping it again deselects it;
// - a premove square of the selected piece adds to the queue; with the queue full, a tap on one keeps the queue;
// - right-click arrows, right-click clear and Escape are unchanged.
// While premoves are queued a chip in the status header cancels them. Beside the banner it would squeeze "Thinking…"
// on a 375-390 px phone, so while the bot is to move it takes the banner's place and says "Thinking…" itself:
// "Thinking… · Cancel N" for every count: "Thinking… · Cancel 1" (the button's name is "Cancel 1 premove"),
// "Thinking… · Cancel 2" ("Cancel 2 premoves"). "Cancel premove" for one left 8.2 px under Android's Roboto at 360 px.
// Every count up to 20 leaves at least 8 px beside the eval pill. The banner stays a live region for screen readers.

const SCREENSHOT_DIR = path.join('test-results', 'phone-premove-cancel-screens');
// The phone sizes: 390x844 and 375x667, or 412x839 and 360x740 on chromium-android (tests/e2e/helpers/device.ts)
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Opens Play with me as Black and the bot (White) to move, thinking for `botDelayMs`: premoves are what I can play.
 */
async function openGame(page: Page, size: { width: number; height: number }, botDelayMs = 60_000): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.getByTestId('play-layout')).toBeVisible();
  await page.evaluate(
    ({ fen, ms }) => {
      const c = window.__wizardChessPlay!.controller;
      c.setBotDelayRangeMs(ms, ms);
      c.loadPosition(fen, 'b');
    },
    { fen: START_FEN, ms: botDelayMs },
  );
  await expect(page.getByTestId('game-view')).toBeVisible();
  await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
}

async function squareCenter(page: Page, sq: string): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('play-layout').getByTestId(`square-${sq}`).boundingBox();
  if (!box) throw new Error(`square-${sq} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A finger tap on a square (real touch input: pointerType "touch"). */
async function tap(page: Page, sq: string): Promise<void> {
  const c = await squareCenter(page, sq);
  await page.touchscreen.tap(c.x, c.y);
}

const premoves = (page: Page) =>
  page.evaluate(() =>
    window
      .__wizardChessPlay!.controller.getBoard()
      .getPremoves()
      .map((p) => `${p.from}${p.to}`),
  );

const selected = (page: Page) =>
  page.evaluate(
    () =>
      document
        .querySelector('[data-testid="play-layout"] [data-testid="overlay-selected-square"]')
        ?.getAttribute('data-square') ?? null,
  );

const mainLine = (page: Page) =>
  page.evaluate(() =>
    window
      .__wizardChessPlay!.controller.getGameTree()
      .getMainLine()
      .map((n) => n.san),
  );

/** Queues premoves by taps, checking each one went in. */
async function queueByTaps(page: Page, moves: Array<[string, string]>): Promise<void> {
  for (const [from, to] of moves) {
    const before = (await premoves(page)).length;
    await tap(page, from);
    await expect.poll(() => selected(page)).toBe(from);
    await tap(page, to);
    await expect.poll(async () => (await premoves(page)).length).toBe(before + 1);
  }
}

/** The status header, its chip and "Thinking…" as laid out now. */
const headerLayout = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector<HTMLElement>('[data-testid="game-view"]')!;
    const header = view.querySelector<HTMLElement>('.wc-status-header')!;
    const banner = view.querySelector<HTMLElement>('[data-testid="game-status-banner"]')!;
    const chip = view.querySelector<HTMLElement>('[data-testid="premove-chip"]')!;
    const chipText = chip.querySelector<HTMLElement>('.wc-status-chip-text')!;
    const pill = view.querySelector<HTMLElement>('[data-testid="live-eval-score"]')!;
    const button = view.querySelector<HTMLElement>('[data-testid="btn-premove-cancel"]')!;
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const chipShown = !chip.hidden;
    const gap = parseFloat(getComputedStyle(header).columnGap) || 0;
    // The header's place in the page (a screenshot scrolls it into view)
    const headerPageTop = header.getBoundingClientRect().top + window.scrollY;
    // Where "Thinking…" is on screen: in the chip while it shows, else in the banner
    const thinkingEl = chipShown && chipText.textContent === 'Thinking…' ? chipText : banner;
    return {
      header: box(header),
      headerPageTop,
      chipShown,
      chip: box(chip),
      pill: box(pill),
      // What the row has left beside the chip: from its right edge to the eval pill, less the header's gap
      chipFree: pill.getBoundingClientRect().left - gap - chip.getBoundingClientRect().right,
      button: box(button),
      thinkingText: thinkingEl.textContent,
      thinking: box(thinkingEl),
      thinkingCut: thinkingEl.scrollWidth > thinkingEl.clientWidth + 0.5,
      bannerText: banner.textContent,
      bannerLive: banner.getAttribute('aria-live'),
      bannerRole: banner.getAttribute('role'),
    };
  });

/** "Thinking…" is fully in view: not cut, inside the header, clear of the chip's button and the eval pill. */
async function expectThinkingInFull(page: Page): Promise<void> {
  const l = await headerLayout(page);
  expect(l.thinkingText).toBe('Thinking…');
  expect(l.thinkingCut, '"Thinking…" is not cut off').toBe(false);
  expect(l.thinking.width).toBeGreaterThan(40);
  expect(l.thinking.left).toBeGreaterThanOrEqual(l.header.left);
  expect(l.thinking.right).toBeLessThanOrEqual(l.pill.left);
  if (l.chipShown) {
    expect(l.thinking.right).toBeLessThanOrEqual(l.button.left);
    // The chip itself stays clear of the pill and inside the header
    expect(l.chip.right).toBeLessThanOrEqual(l.pill.left);
    expect(l.chip.left).toBeGreaterThanOrEqual(l.header.left);
  }
  // The banner still says it, as a live region (visually hidden while the chip says it)
  expect(l.bannerText).toBe('Thinking…');
  expect(l.bannerLive).toBe('polite');
  expect(l.bannerRole).toBe('status');
}

/** A screenshot with the status header in view (at 375x667 it sits under the bottom nav until item 2's layout). */
async function screenshot(page: Page, name: string): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() =>
    document
      .querySelector('[data-testid="game-view"] .wc-status-header')!
      .scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${test.info().project.name}-${width}x${height}-${name}.png`),
  });
}

test.describe('Premove cancel on a touch screen', () => {
  // Chromium as a touch device; the iPhone project is one already
  test.use({ hasTouch: true });

  for (const slot of PHONE_SIZES) {
    const at = slot.title;

    test(`${at}: the chip counts the queue, keeps "Thinking…" in view and the header's height, and Cancel clears`, async ({
      page,
    }) => {
      const size = phoneSize(slot);
      await openGame(page, size);
      const chip = page.getByTestId('premove-chip');
      await expect(chip).toBeHidden();
      await expectThinkingInFull(page);
      const without = await headerLayout(page);

      await queueByTaps(page, [['e7', 'e5']]);
      await expect(chip).toBeVisible();
      await expect(chip).toHaveText('Thinking… · Cancel 1');
      await expectThinkingInFull(page);
      const one = await headerLayout(page);
      expect(one.header.height).toBe(without.header.height);
      expect(one.headerPageTop).toBe(without.headerPageTop);
      expect(one.button.height).toBeGreaterThanOrEqual(44);
      // Screen readers: the button says what it cancels, and the banner is still announced
      await expect(page.getByRole('button', { name: 'Cancel 1 premove' })).toBeVisible();
      await expect(page.getByTestId('game-view').getByRole('status')).toHaveText('Thinking…');

      await queueByTaps(page, [['g8', 'f6']]);
      await expect(chip).toHaveText('Thinking… · Cancel 2');
      await expect(page.getByRole('button', { name: 'Cancel 2 premoves' })).toBeVisible();
      await expectThinkingInFull(page);
      const two = await headerLayout(page);
      expect(two.header.height).toBe(without.header.height);
      expect(two.button.height).toBeGreaterThanOrEqual(44);
      await screenshot(page, 'chip-2-premoves-thinking');

      // Queues `count` premoves at once (the knight out and back), above the default Max premoves of 10
      const queueKnightShuffle = (count: number) =>
        page.evaluate((n) => {
          const c = window.__wizardChessPlay!.controller;
          c.setMaxPremoves(20);
          const board = c.getBoard();
          board.setPremove(null);
          for (let i = 0; i < n; i++)
            board.addPremove(i % 2 === 0 ? { from: 'g8', to: 'f6' } : { from: 'f6', to: 'g8' });
        }, count);

      await queueKnightShuffle(10);
      await expect(chip).toHaveText('Thinking… · Cancel 10');
      await expect(page.getByRole('button', { name: 'Cancel 10 premoves' })).toBeVisible();
      await expectThinkingInFull(page);

      // Every count the Max premoves setting allows (1 to 20) fits beside the eval pill with 8 px to spare
      const free: string[] = [];
      for (let n = 1; n <= 20; n++) {
        await queueKnightShuffle(n);
        await expect(chip).toHaveText(`Thinking… · Cancel ${n}`);
        await expect(page.getByTestId('btn-premove-cancel')).toHaveAccessibleName(
          n === 1 ? 'Cancel 1 premove' : `Cancel ${n} premoves`,
        );
        const l = await headerLayout(page);
        expect(l.chipFree, `room left beside the chip with ${n} queued at ${at}`).toBeGreaterThanOrEqual(8);
        expect(l.header.height).toBe(without.header.height);
        free.push(`${n}: ${l.chip.width.toFixed(1)} px wide, ${l.chipFree.toFixed(1)} px free`);
      }
      test.info().annotations.push({ type: 'chip widths', description: free.join('; ') });
      await expectThinkingInFull(page);
      await screenshot(page, 'chip-20-premoves-thinking');

      // Cancel clears the whole queue; the banner is back, the header has not moved
      const cancel = (await page.getByTestId('btn-premove-cancel').boundingBox())!;
      await page.touchscreen.tap(cancel.x + cancel.width / 2, cancel.y + cancel.height / 2);
      await expect.poll(() => premoves(page)).toEqual([]);
      await expect(chip).toBeHidden();
      await expect(page.getByTestId('overlay-premove-order')).toHaveCount(0);
      await expectThinkingInFull(page);
      const after = await headerLayout(page);
      expect(after.header.height).toBe(without.header.height);
      expect(after.headerPageTop).toBe(without.headerPageTop);
      await screenshot(page, 'chip-cancelled');
    });

    test(`${at}: a tap on a square that is not a premove target clears the queue and the selection`, async ({
      page,
    }) => {
      const size = phoneSize(slot);
      await openGame(page, size);
      const chip = page.getByTestId('premove-chip');

      // With a piece selected: a tap on an empty square it cannot go to
      await queueByTaps(page, [
        ['e7', 'e5'],
        ['g8', 'f6'],
      ]);
      await tap(page, 'd7');
      await expect.poll(() => selected(page)).toBe('d7');
      await tap(page, 'a4');
      await expect.poll(() => premoves(page)).toEqual([]);
      expect(await selected(page)).toBeNull();
      await expect(chip).toBeHidden();
      await expect(page.getByTestId('overlay-premove-order')).toHaveCount(0);

      // With nothing selected: a tap on an empty square
      await queueByTaps(page, [['e7', 'e5']]);
      await expect(chip).toBeVisible();
      expect(await selected(page)).toBeNull();
      await tap(page, 'h4');
      await expect.poll(() => premoves(page)).toEqual([]);
      await expect(chip).toBeHidden();

      // A tap on one of the opponent's pieces that is not a target
      await queueByTaps(page, [['e7', 'e5']]);
      await tap(page, 'd2');
      await expect.poll(() => premoves(page)).toEqual([]);
      expect(await selected(page)).toBeNull();
      await expect(chip).toBeHidden();

      // None of this played a move or ended the bot's turn
      expect(await mainLine(page)).toEqual([]);
      await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
    });

    test(`${at}: tapping my own piece selects it and keeps the queue; tapping it again deselects it; a premove square adds`, async ({
      page,
    }) => {
      const size = phoneSize(slot);
      await openGame(page, size);
      await queueByTaps(page, [['e7', 'e5']]);

      await tap(page, 'b8');
      await expect.poll(() => selected(page)).toBe('b8');
      expect(await premoves(page)).toEqual(['e7e5']);

      // The selected piece again: put down, the queue stays
      await tap(page, 'b8');
      await expect.poll(() => selected(page)).toBeNull();
      expect(await premoves(page)).toEqual(['e7e5']);

      // Another of my pieces while one is selected: that one is selected instead
      await tap(page, 'b8');
      await expect.poll(() => selected(page)).toBe('b8');
      await tap(page, 'f8');
      await expect.poll(() => selected(page)).toBe('f8');
      expect(await premoves(page)).toEqual(['e7e5']);

      // A premove square of the selected piece adds to the queue (here a bishop through the square e7 left)
      await tap(page, 'c5');
      await expect.poll(() => premoves(page)).toEqual(['e7e5', 'f8c5']);
      await expect(page.getByTestId('premove-chip')).toHaveText('Thinking… · Cancel 2');
    });

    test(`${at}: a press that starts a drag does not clear the queue`, async ({ page }) => {
      const size = phoneSize(slot);
      await openGame(page, size);
      await queueByTaps(page, [['e7', 'e5']]);

      // The b8 knight picked up and dropped on a square it cannot go to: it slides back, the queue stays
      const from = await squareCenter(page, 'b8');
      const to = await squareCenter(page, 'b4');
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.mouse.up();
      expect(await premoves(page)).toEqual(['e7e5']);
      await expect(page.getByTestId('premove-chip')).toHaveText('Thinking… · Cancel 1');

      // And dropped on one of its premove squares it is queued
      const c6 = await squareCenter(page, 'c6');
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(c6.x, c6.y, { steps: 6 });
      await page.mouse.up();
      await expect.poll(() => premoves(page)).toEqual(['e7e5', 'b8c6']);
      await expect(page.getByTestId('premove-chip')).toHaveText('Thinking… · Cancel 2');
    });

    test(`${at}: with the queue full, a tap on the selected piece's premove square keeps the queue`, async ({
      page,
    }) => {
      const size = phoneSize(slot);
      await openGame(page, size);
      await page.evaluate(() => window.__wizardChessPlay!.controller.setMaxPremoves(1));
      await queueByTaps(page, [['e7', 'e5']]);

      await tap(page, 'g8');
      await expect.poll(() => selected(page)).toBe('g8');
      // f6 is a knight's square from g8, but the queue is full: the premove is refused and the queue stays
      await tap(page, 'f6');
      expect(await premoves(page)).toEqual(['e7e5']);
      await expect(page.getByTestId('premove-chip')).toHaveText('Thinking… · Cancel 1');

      // A square that is not one of its premove squares still clears
      await tap(page, 'g8');
      await expect.poll(() => selected(page)).toBe('g8');
      await tap(page, 'h5');
      await expect.poll(() => premoves(page)).toEqual([]);
      await expect(page.getByTestId('premove-chip')).toBeHidden();
    });

    test(`${at}: the chip leaves once the queue has played`, async ({ page }) => {
      const size = phoneSize(slot);
      test.setTimeout(90_000);
      await openGame(page, size, 6_000);
      await queueByTaps(page, [
        ['e7', 'e5'],
        ['g8', 'f6'],
      ]);
      const chip = page.getByTestId('premove-chip');
      await expect(chip).toHaveText('Thinking… · Cancel 2');

      // The bot's first move: e5 plays at once and the bot thinks again, one premove left
      await expect.poll(async () => (await mainLine(page)).length, { timeout: 30_000 }).toBe(2);
      expect((await mainLine(page))[1]).toBe('e5');
      await expect(chip).toHaveText('Thinking… · Cancel 1');
      await expectThinkingInFull(page);

      // Its second: Nf6 plays and the chip goes, the banner reads "Thinking…" again
      await expect.poll(async () => (await mainLine(page)).length, { timeout: 30_000 }).toBe(4);
      expect((await mainLine(page))[3]).toBe('Nf6');
      expect(await premoves(page)).toEqual([]);
      await expect(chip).toBeHidden();
      await expect(page.getByTestId('game-status-banner')).toHaveText('Thinking…');
      await expectThinkingInFull(page);
    });
  }
});

test.describe('Premove cancel with a mouse', () => {
  test.beforeEach(() => {
    test.skip(isTouchProject(), 'a desktop mouse: the desktop projects');
  });

  test('1440x900: a click on an empty square clears the queue', async ({ page }) => {
    await openGame(page, { width: 1440, height: 900 });
    const click = async (sq: string) => {
      const c = await squareCenter(page, sq);
      await page.mouse.click(c.x, c.y);
    };
    await click('e7');
    await click('e5');
    await click('g8');
    await click('f6');
    await expect.poll(() => premoves(page)).toEqual(['e7e5', 'g8f6']);
    await expect(page.getByTestId('premove-chip')).toHaveText('Thinking… · Cancel 2');
    await expectThinkingInFull(page);
    await screenshot(page, 'chip-2-premoves-thinking');

    await click('a4');
    await expect.poll(() => premoves(page)).toEqual([]);
    await expect(page.getByTestId('premove-chip')).toBeHidden();
    await expect(page.getByTestId('overlay-premove-order')).toHaveCount(0);
  });

  test('1440x900: right-click arrows, right-click clear and Escape are unchanged', async ({ page }) => {
    await openGame(page, { width: 1440, height: 900 });
    const click = async (sq: string) => {
      const c = await squareCenter(page, sq);
      await page.mouse.click(c.x, c.y);
    };
    await click('e7');
    await click('e5');
    await expect.poll(() => premoves(page)).toEqual(['e7e5']);

    // Right-click clears the queue and draws nothing
    const h5 = await squareCenter(page, 'h5');
    await page.mouse.click(h5.x, h5.y, { button: 'right' });
    await expect.poll(() => premoves(page)).toEqual([]);
    await expect(page.getByTestId('premove-chip')).toBeHidden();
    await expect(page.getByTestId('overlay-user-circle')).toHaveCount(0);

    // With nothing queued, right-click draws a circle and a right-drag an arrow
    await page.mouse.click(h5.x, h5.y, { button: 'right' });
    await expect(page.getByTestId('overlay-user-circle')).toHaveCount(1);
    const a6 = await squareCenter(page, 'a6');
    const c4 = await squareCenter(page, 'c4');
    await page.mouse.move(a6.x, a6.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(c4.x, c4.y, { steps: 5 });
    await page.mouse.up({ button: 'right' });
    await expect(page.getByTestId('overlay-user-arrow')).toHaveCount(1);
    expect(await premoves(page)).toEqual([]);

    // Escape clears the queue
    await click('e7');
    await click('e5');
    await expect.poll(() => premoves(page)).toEqual(['e7e5']);
    await page.keyboard.press('Escape');
    await expect.poll(() => premoves(page)).toEqual([]);
    await expect(page.getByTestId('premove-chip')).toBeHidden();
  });
});
