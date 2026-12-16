import { expect, test, type Page } from '@playwright/test';
import { isTouchProject } from './helpers/device';

// Probe (audit round 2, item 6 (a); decision D1): not a test of the app. It runs only when WC_PROBE=1 (the probe
// workflow, .github/workflows/probe.yml) and asserts nothing about the app. phase11-overlays.spec.ts, "The info popup
// opens where it has room", failed on macOS WebKit (webkit-iphone, advisory) in one trial run once and in three of the
// four runs of trial 2: the formulas popup's X moved 1 px while the body scrolled (limit 0.5). The plan's suspicion is a
// re-fit that is not idempotent, run on a synthetic `pointerenter` after the scroll. This replays that test's six
// passes and, from the moment the popup opens, records what the page sees: every style or data-place change on the
// popup (with the old value), every pointer or mouse event on its wrapper, the body's scroll events, and the popup's
// and the X's boxes before and after the body is scrolled to its end. Each pass logs a line "PROBE <json>".

const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
] as const;
const touch = isTouchProject;
const PGN = `[Event "Review sign check"]
[White "White"]
[Black "Black"]
[Result "0-1"]

1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 0-1`;

async function press(page: Page, testId: string): Promise<void> {
  const el = page.getByTestId(testId);
  if (touch()) await el.tap();
  else await el.click();
}

const band = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>('.wc-topbar');
    const nav = document.querySelector<HTMLElement>('.wc-nav');
    const navFixed = !!nav && getComputedStyle(nav).position === 'fixed';
    return {
      top: bar ? bar.getBoundingClientRect().bottom : 0,
      bottom: navFixed ? nav!.getBoundingClientRect().top : innerHeight,
    };
  });

/** The popup's state: place, maxHeight, boxes of the popup and its X, the body's scroll position and size. */
const state = (page: Page) =>
  page.evaluate(() => {
    const p = document.querySelector<HTMLElement>('[data-testid="review-formulas-tooltip"]')!;
    const body = p.querySelector<HTMLElement>('.wc-popup-body')!;
    const x = document.querySelector('[data-testid="review-formulas-close"]')!.getBoundingClientRect();
    const r = p.getBoundingClientRect();
    return {
      place: p.getAttribute('data-place') ?? 'below',
      maxHeight: p.style.maxHeight,
      popup: { top: r.top, bottom: r.bottom, height: r.height },
      closeY: x.y,
      bodyScrollTop: body.scrollTop,
      bodyClient: body.clientHeight,
      bodyScrollHeight: body.scrollHeight,
      scrollY: window.scrollY,
      iTop: document.querySelector('[data-testid="btn-review-formulas"]')!.getBoundingClientRect().top,
    };
  });

test.describe('probe: popup fit', () => {
  for (const size of SIZES) {
    test(`the formulas popup's X while its body scrolls, at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(size);
      await page.goto('/');
      await press(page, 'mode-tab-review');
      await page.evaluate((pgn) => window.__wizardChessAnalysis!.controller.importPgn(pgn), PGN);
      await press(page, 'btn-review-start');
      await expect(page.getByTestId('review-panel')).toHaveAttribute('data-state', 'done', { timeout: 60_000 });
      // The recorder: everything is stamped with performance.now() relative to the opening
      await page.evaluate(() => {
        const w = window as unknown as { __fitLog: unknown[]; __fitT0: number };
        w.__fitLog = [];
        w.__fitT0 = performance.now();
        const popup = document.querySelector<HTMLElement>('[data-testid="review-formulas-tooltip"]')!;
        const wrap = popup.closest<HTMLElement>('[data-tip]')!;
        const t = () => Math.round((performance.now() - w.__fitT0) * 10) / 10;
        new MutationObserver((records) => {
          for (const r of records)
            w.__fitLog.push({
              t: t(),
              kind: 'attr',
              name: r.attributeName,
              old: r.oldValue,
              now: r.attributeName === 'style' ? popup.style.maxHeight : popup.getAttribute('data-place'),
            });
        }).observe(popup, { attributes: true, attributeFilter: ['style', 'data-place'], attributeOldValue: true });
        for (const type of ['pointerenter', 'pointerover', 'pointermove', 'mouseenter', 'mouseover', 'focusin'])
          wrap.addEventListener(
            type,
            (e) =>
              w.__fitLog.push({
                t: t(),
                kind: 'event',
                type,
                pointerType: (e as PointerEvent).pointerType ?? null,
                trusted: e.isTrusted,
              }),
            true,
          );
        popup
          .querySelector('.wc-popup-body')!
          .addEventListener('scroll', () => w.__fitLog.push({ t: t(), kind: 'body-scroll' }));
        window.addEventListener(
          'scroll',
          () => w.__fitLog.push({ t: t(), kind: 'window-scroll', y: window.scrollY }),
          true,
        );
      });
      const info = page.getByTestId('btn-review-formulas');
      for (const [pass, where] of [
        ['page end', 'top'],
        ['page end', 'middle'],
        ['page end', 'bottom'],
        ['long page', 'top'],
        ['long page', 'middle'],
        ['long page', 'bottom'],
      ] as const) {
        if (pass === 'page end' && (await page.getByTestId('review-counts').isVisible())) {
          await page.getByTestId('review-classes').locator('summary').click();
          await expect(page.getByTestId('review-counts')).toBeHidden();
        }
        if (pass === 'long page' && !(await page.getByTestId('review-counts').isVisible())) {
          await page.getByTestId('review-classes').locator('summary').click();
          await expect(page.getByTestId('review-counts')).toBeVisible();
        }
        await info.scrollIntoViewIfNeeded();
        const b = await band(page);
        await info.evaluate(
          (el, [where, top, bottom]) => {
            const r = el.getBoundingClientRect();
            const target = where === 'top' ? top + 8 : where === 'middle' ? (top + bottom) / 2 : bottom - r.height - 6;
            window.scrollBy(0, r.top - target);
          },
          [where, b.top, b.bottom] as const,
        );
        await page.evaluate(() => {
          const w = window as unknown as { __fitLog: unknown[]; __fitT0: number };
          w.__fitLog.length = 0;
          w.__fitT0 = performance.now();
        });
        await press(page, 'btn-review-formulas');
        await expect(page.getByTestId('review-formulas-tooltip')).toBeVisible();
        await page.waitForTimeout(300);
        const opened = await state(page);
        const openLog = await page.evaluate(() => {
          const w = window as unknown as { __fitLog: unknown[]; __fitT0: number };
          const log = [...w.__fitLog];
          w.__fitLog.length = 0;
          w.__fitT0 = performance.now();
          return log;
        });
        // What the test does: scroll the body to its end, then read the X at once
        await page.locator('[data-testid="review-formulas-tooltip"] .wc-popup-body').evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
        const immediately = await state(page);
        await page.waitForTimeout(600);
        const settled = await state(page);
        const scrollLog = await page.evaluate(() => (window as unknown as { __fitLog: unknown[] }).__fitLog.slice());
        const record = {
          project: test.info().project.name,
          size: `${size.width}x${size.height}`,
          pass,
          where,
          opened,
          openLog,
          immediately,
          settled,
          scrollLog,
          xMovedImmediately: immediately.closeY - opened.closeY,
          xMovedSettled: settled.closeY - opened.closeY,
        };
        console.log(`PROBE ${JSON.stringify(record)}`);
        await test
          .info()
          .attach(`pass-${pass}-${where}.json`, {
            body: JSON.stringify(record, null, 2),
            contentType: 'application/json',
          });
        await press(page, 'review-formulas-close');
        await expect(page.getByTestId('review-formulas-tooltip')).toBeHidden();
        if (!touch()) await page.mouse.move(2, 2);
      }
    });
  }
});
