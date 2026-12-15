import { expect, test, type Page } from '@playwright/test';

// Probe (audit round 2, item 2; decision D1): not a test of the app. It runs only when WC_PROBE=1 (the probe
// workflow, .github/workflows/probe.yml), and asserts nothing about the app; it records what the page and Playwright
// see at each step of phase11-drag-accuracy.spec.ts:166 ("a resize or a scroll during a drag re-measures the
// board"), which failed on macOS WebKit (webkit-iphone) at :183 (hover e3, not e4) and :199 (shift 329, not 37) in
// trial 2 (run 49474123052), so the cause can be told apart: Playwright's boxes read mid-resize, or a stale rect in
// the app. Each step logs a line "PROBE <json>" and the whole record goes to probe.json in the test's output folder.

/** One reading of the page's geometry, taken inside the page. */
interface PageReading {
  scrollX: number;
  scrollY: number;
  innerWidth: number;
  innerHeight: number;
  docClientWidth: number;
  vv: {
    offsetTop: number;
    offsetLeft: number;
    pageTop: number;
    pageLeft: number;
    scale: number;
    width: number;
    height: number;
  } | null;
  /** The board's border box in client coordinates, and its top in page coordinates (client top + scrollY). */
  board: { left: number; top: number; width: number; height: number; pageTop: number };
  /** Square e3 and e4 in client coordinates. */
  e3: { x: number; y: number; width: number; height: number };
  e4: { x: number; y: number; width: number; height: number };
  /** The renderer's cached board rect (null when the cache is clear, or not readable). */
  appRect: { left: number; top: number; width: number; height: number } | null | 'unreadable';
  /** The last pointer event the page received (window, capture). */
  lastPointer: { type: string; x: number; y: number; pointerType: string } | null;
  /** The square under that pointer by the board's current box (what a fresh measure would say). */
  pointerSquareFresh: string | null;
  hover: { square: string | null; visibility: string | null } | null;
}

async function read(page: Page): Promise<PageReading> {
  return page.evaluate(() => {
    const w = window as unknown as {
      __probeLastPointer?: PageReading['lastPointer'];
      __wizardChessPlay?: { controller: { getBoard(): unknown } };
    };
    const layout = document.querySelector('[data-testid="play-layout"]')!;
    const boardEl = layout
      .querySelector<HTMLElement>('[data-testid="square-e3"]')!
      .closest<HTMLElement>('[role="application"]')!;
    const r = boardEl.getBoundingClientRect();
    const box = (sq: string) => {
      const b = layout.querySelector(`[data-testid="square-${sq}"]`)!.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    };
    let appRect: PageReading['appRect'] = 'unreadable';
    try {
      const board = w.__wizardChessPlay?.controller.getBoard() as { cachedBoardRect?: DOMRect | null } | undefined;
      if (board && 'cachedBoardRect' in board) {
        const c = board.cachedBoardRect;
        appRect = c ? { left: c.left, top: c.top, width: c.width, height: c.height } : null;
      }
    } catch {
      appRect = 'unreadable';
    }
    const last = w.__probeLastPointer ?? null;
    let pointerSquareFresh: string | null = null;
    if (last) {
      const inner = {
        left: r.left + boardEl.clientLeft,
        top: r.top + boardEl.clientTop,
        width: boardEl.clientWidth,
        height: boardEl.clientHeight,
      };
      const col = Math.floor(((last.x - inner.left) / inner.width) * 8);
      const row = Math.floor(((last.y - inner.top) / inner.height) * 8);
      if (col >= 0 && col < 8 && row >= 0 && row < 8) pointerSquareFresh = `${'abcdefgh'[col]}${8 - row}`;
    }
    const hoverEl = document.querySelector('[data-testid="overlay-hover-square"]');
    const vv = window.visualViewport;
    return {
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      docClientWidth: document.documentElement.clientWidth,
      vv: vv
        ? {
            offsetTop: vv.offsetTop,
            offsetLeft: vv.offsetLeft,
            pageTop: vv.pageTop,
            pageLeft: vv.pageLeft,
            scale: vv.scale,
            width: vv.width,
            height: vv.height,
          }
        : null,
      board: { left: r.left, top: r.top, width: r.width, height: r.height, pageTop: r.top + window.scrollY },
      e3: box('e3'),
      e4: box('e4'),
      appRect,
      lastPointer: last,
      pointerSquareFresh,
      hover: hoverEl
        ? { square: hoverEl.getAttribute('data-square'), visibility: hoverEl.getAttribute('visibility') }
        : null,
    };
  });
}

async function squareBox(page: Page, sq: string) {
  const box = await page.getByTestId('play-layout').getByTestId(`square-${sq}`).boundingBox();
  if (!box) throw new Error(`square-${sq} has no box`);
  return box;
}

/** Records every animation frame's scroll, width and board top until `stopProbeFrames` (inside the page). */
async function startFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __probeFrames: unknown[]; __probeFramesOn: boolean };
    w.__probeFrames = [];
    w.__probeFramesOn = true;
    const t0 = performance.now();
    const boardEl = document
      .querySelector('[data-testid="play-layout"] [data-testid="square-e3"]')!
      .closest<HTMLElement>('[role="application"]')!;
    const tick = () => {
      if (!w.__probeFramesOn || w.__probeFrames.length >= 240) return;
      const r = boardEl.getBoundingClientRect();
      w.__probeFrames.push({
        t: Math.round(performance.now() - t0),
        scrollY: window.scrollY,
        innerWidth: window.innerWidth,
        vvPageTop: window.visualViewport?.pageTop ?? null,
        vvScale: window.visualViewport?.scale ?? null,
        boardTop: Math.round(r.top * 100) / 100,
        boardLeft: Math.round(r.left * 100) / 100,
        boardWidth: Math.round(r.width * 100) / 100,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopFrames(page: Page): Promise<unknown[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __probeFrames: unknown[]; __probeFramesOn: boolean };
    w.__probeFramesOn = false;
    return w.__probeFrames;
  });
}

/** The hover's square once it has settled (up to 2 s), without failing the probe. */
async function settledHover(page: Page, want: string): Promise<{ square: string | null; waitedMs: number }> {
  const hover = page.getByTestId('overlay-hover-square');
  const t0 = Date.now();
  try {
    await expect(hover).toHaveAttribute('data-square', want, { timeout: 2000 });
  } catch {
    // recorded below
  }
  return { square: await hover.getAttribute('data-square'), waitedMs: Date.now() - t0 };
}

test.describe('Probe: phase11-drag-accuracy :166 on this platform', () => {
  test.skip(process.env.WC_PROBE !== '1', 'a probe: runs only in the probe workflow (WC_PROBE=1)');

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.addEventListener(
        'pointermove',
        (e) => {
          (window as unknown as { __probeLastPointer: unknown }).__probeLastPointer = {
            type: e.type,
            x: e.clientX,
            y: e.clientY,
            pointerType: e.pointerType,
          };
        },
        { capture: true, passive: true },
      );
    });
  });

  for (const variant of ['as the test runs today', 'settled after the resize (D9)'] as const) {
    test(`resize then shift mid-drag, ${variant}`, async ({ page }) => {
      const record: Array<Record<string, unknown>> = [];
      const log = (step: string, data: Record<string, unknown>) => {
        const entry = { step, ...data };
        record.push(entry);
        console.log(`PROBE ${JSON.stringify({ variant, ...entry })}`);
      };
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto('/');
      await expect(page.getByTestId('play-layout')).toBeVisible();
      await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
      const home = await squareBox(page, 'e2');
      await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
      await page.mouse.down();
      const e3 = await squareBox(page, 'e3');
      await page.mouse.move(e3.x + e3.width / 2, e3.y + e3.height / 2, { steps: 4 });
      log('before resize (:176)', { page: await read(page), pwE3: e3, hover: await settledHover(page, 'e3') });

      await startFrames(page);
      await page.setViewportSize({ width: 900, height: 700 });
      if (variant === 'settled after the resize (D9)') {
        // innerWidth is 900 and the board's box is the same in two frames running
        await expect
          .poll(
            () =>
              page.evaluate(
                () =>
                  new Promise<boolean>((resolve) => {
                    const el = document
                      .querySelector('[data-testid="play-layout"] [data-testid="square-e3"]')!
                      .closest<HTMLElement>('[role="application"]')!;
                    const a = el.getBoundingClientRect();
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => {
                        const b = el.getBoundingClientRect();
                        resolve(
                          window.innerWidth === 900 &&
                            a.top === b.top &&
                            a.left === b.left &&
                            a.width === b.width &&
                            a.height === b.height,
                        );
                      }),
                    );
                  }),
              ),
            { timeout: 5000 },
          )
          .toBe(true);
      }
      // :180 (Playwright's boxes, as the test reads them)
      const pageAt180 = await read(page);
      const e3After = await squareBox(page, 'e3');
      const e4After = await squareBox(page, 'e4');
      const pageAfterBoxes = await read(page);
      log('after setViewportSize (:180)', { page: pageAt180, pwE3: e3After, pwE4: e4After, pageAfterBoxes });

      // :182-183
      await page.mouse.move(e4After.x + e4After.width * 0.1, e4After.y + e4After.height * 0.9, { steps: 4 });
      const hover183 = await settledHover(page, 'e4');
      log('after the move to e4 (:183)', {
        page: await read(page),
        target: { x: e4After.x + e4After.width * 0.1, y: e4After.y + e4After.height * 0.9 },
        hover: hover183,
        wouldPass183: hover183.square === 'e4',
      });

      // :190-196, the shift, with in-page reads on both sides of it
      const shift = await page.evaluate(() => {
        const layout = document.querySelector<HTMLElement>('[data-testid="play-layout"]')!;
        const sq = () => layout.querySelector('[data-testid="square-e3"]')!.getBoundingClientRect().top;
        const before = sq();
        const scrollBefore = window.scrollY;
        layout.style.position = 'relative';
        layout.style.top = '37px';
        window.dispatchEvent(new Event('scroll'));
        return { before, after: sq(), scrollBefore, scrollAfter: window.scrollY };
      });
      // :198-199
      const e3Moved = await squareBox(page, 'e3');
      const shiftPw = Math.round(e3Moved.y - e3After.y);
      log('after the shift (:198)', {
        page: await read(page),
        inPage: { ...shift, delta: Math.round(shift.after - shift.before) },
        pwE3: e3Moved,
        pwDelta: shiftPw,
        wouldPass199: shiftPw === 37,
      });

      // :200-201 (the D9 version re-reads the box just before the move)
      const target = variant === 'settled after the resize (D9)' ? await squareBox(page, 'e3') : e3Moved;
      await page.mouse.move(target.x + target.width * 0.5, target.y + target.height * 0.1, { steps: 4 });
      const hover201 = await settledHover(page, 'e3');
      log('after the move back to e3 (:201)', {
        page: await read(page),
        hover: hover201,
        wouldPass201: hover201.square === 'e3',
      });
      await page.mouse.up();
      const frames = await stopFrames(page);
      log('frames from the resize on', { frames });

      const file = test.info().outputPath('probe.json');
      const { writeFile } = await import('node:fs/promises');
      await writeFile(file, `${JSON.stringify({ variant, project: test.info().project.name, record }, null, 2)}\n`);
      await test.info().attach('probe.json', { path: file, contentType: 'application/json' });
    });
  }
});
