import { expect, test, type Page } from '@playwright/test';
import { PHONE_SIZES, phoneSize, type PhoneSize } from './helpers/device';

// The eval pill and the Live evaluation setting (audit 2026-12-13, round 1, item 3). With Live evaluation off (the
// default) the pill shows "–" in its slot, never the bot's own search score; the score is still kept for takeback and the
// draw-offer rule. With it on, a takeback puts back the score stored with the ply it returns to (Legacy Bug #6).

// The phone sizes: 390x844 and 375x667, or 412x839 and 360x740 on chromium-android (tests/e2e/helpers/device.ts)
const OFF = '–';
const OFF_TITLE = 'Live evaluation is off';
const ON_TITLE = "Evaluation (White's point of view)";
/** What `formatScore` writes: pawns with two decimals and a sign when positive, or a mate count. */
const SCORE = /^(?:[+-]?\d+\.\d{2}|#-?\d+)$/;

const plies = (page: Page) =>
  page.evaluate(() => window.__wizardChessPlay!.controller.getGameTree().getMainLine().length);
const fromBook = (page: Page) => page.evaluate(() => window.__wizardChessPlay!.controller.wasLastBotMoveFromBook());

async function openGame(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.getByTestId('play-layout')).toBeVisible();
  // A quick bot, so tests don't wait on think time
  await page.evaluate(() => window.__wizardChessPlay!.controller.setBotMoveDelayMs(5));
  await page.getByTestId('btn-new-game').click();
  await expect(page.getByTestId('game-view')).toBeVisible();
}

/** My move by two taps, then the bot's reply. */
async function play(page: Page, from: string, to: string, pliesAfterReply: number): Promise<void> {
  const layout = page.getByTestId('play-layout');
  await layout.getByTestId(`square-${from}`).click();
  await layout.getByTestId(`square-${to}`).click();
  await expect.poll(() => plies(page), { timeout: 20_000 }).toBe(pliesAfterReply);
}

async function setLiveEval(page: Page, on: boolean): Promise<void> {
  await page.getByTestId('play-tab-analysis').click();
  const toggle = page.getByTestId('toggle-infinite-analysis');
  if (on) await toggle.check();
  else await toggle.uncheck();
}

for (const slot of PHONE_SIZES) {
  test.describe(`Play — the eval pill and Live evaluation (${slot.title})`, () => {
    let size: PhoneSize = { ...slot.iphone };
    test.beforeEach(() => {
      size = phoneSize(slot);
    });
    test('with Live evaluation off (the default) the pill shows no score after bot moves and a takeback', async ({
      page,
    }) => {
      await openGame(page, size);
      const pill = page.getByTestId('live-eval-score');
      await expect(page.getByTestId('toggle-infinite-analysis')).not.toBeChecked();
      await expect(pill).toHaveText(OFF);
      await expect(pill).toHaveAttribute('title', OFF_TITLE);

      // Three bot moves out of any book, each from its own search: the pill stays "–"
      const moves: Array<[string, string]> = [
        ['g1', 'f3'],
        ['b1', 'c3'],
        ['e2', 'e3'],
      ];
      for (const [i, [from, to]] of moves.entries()) {
        await play(page, from, to, 2 * (i + 1));
        expect(await fromBook(page)).toBe(false);
        await expect(pill).toHaveText(OFF);
        await expect(pill).toHaveAttribute('title', OFF_TITLE);
        // The bot's score is still kept (takeback and the draw-offer rule use it)
        expect(await page.evaluate(() => window.__wizardChessPlay!.controller.getLatestEvalText())).toMatch(SCORE);
      }

      // A takeback restores the stored score internally, and the pill still shows none
      await page.getByTestId('btn-takeback').click();
      await expect.poll(() => plies(page)).toBe(4);
      const kept = await page.evaluate(() => {
        const controller = window.__wizardChessPlay!.controller;
        return { latest: controller.getLatestEvalText(), stored: controller.getPlyEvalTexts() };
      });
      expect(kept.stored).toHaveLength(4);
      expect(kept.latest).toBe(kept.stored[3]);
      await expect(pill).toHaveText(OFF);
      await expect(pill).toHaveAttribute('title', OFF_TITLE);
    });

    test('turning Live evaluation on shows a score; turning it off shows "–" again', async ({ page }) => {
      await openGame(page, size);
      const pill = page.getByTestId('live-eval-score');
      await play(page, 'e2', 'e4', 2);
      await expect(pill).toHaveText(OFF);

      await setLiveEval(page, true);
      await expect(pill).toHaveText(SCORE);
      await expect(pill).toHaveAttribute('title', ON_TITLE);

      await setLiveEval(page, false);
      await expect(pill).toHaveText(OFF);
      await expect(pill).toHaveAttribute('title', OFF_TITLE);

      // The setting is kept: a reload opens with it off and the pill empty
      await page.reload();
      await expect(page.getByTestId('play-layout')).toBeVisible();
      await expect(pill).toHaveText(OFF);
    });

    test('with Live evaluation on, a takeback puts back the score stored with the ply it returns to', async ({
      page,
    }) => {
      await openGame(page, size);
      await setLiveEval(page, true);
      await page.getByTestId('play-tab-moves').click();
      await play(page, 'e2', 'e4', 2);
      await play(page, 'd2', 'd4', 4);

      // The takeback and the read in one evaluate, so live analysis restarting after it cannot change the pill first.
      // The pill is set to a stale value first, so the read shows that the takeback wrote it.
      const read = () =>
        page.evaluate(() => {
          const controller = window.__wizardChessPlay!.controller;
          const pill = document.querySelector('[data-testid="live-eval-score"]')!;
          const stored = controller.getPlyEvalTexts();
          pill.textContent = 'stale';
          const took = controller.takeback();
          return { took, stored, shown: pill.textContent, title: pill.getAttribute('title') };
        });

      const back = await read();
      expect(back.took).toBe(true);
      expect(back.stored).toHaveLength(4);
      for (const text of back.stored) expect(text).toMatch(SCORE);
      expect(back.shown).toBe(back.stored[1]);
      expect(back.title).toBe(ON_TITLE);

      // Back to the start: the start's +0.00
      const start = await read();
      expect(start.took).toBe(true);
      expect(start.stored).toHaveLength(2);
      expect(start.shown).toBe('+0.00');
    });
  });
}
