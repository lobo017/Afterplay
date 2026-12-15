import { expect, test, type Page } from '@playwright/test';
import { isAndroidProject, isIphoneProject, isTouchProject } from './helpers/device';

// Drag accuracy: the drop square is the square that contains the pointer, the same one the hover
// highlight shows, with no pull toward legal squares. Real mouse events at exact pixel positions.
const VIEWPORTS = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
] as const;
const FRACTIONS = [0.1, 0.5, 0.9] as const;

async function openPlay(page: Page, viewport: { width: number; height: number }, flipped: boolean): Promise<void> {
  await page.setViewportSize(viewport);
  await page.goto('/');
  await expect(page.getByTestId('play-layout')).toBeVisible();
  await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
  await page.evaluate((f) => {
    const c = window.__wizardChessPlay!.controller;
    c.getBoard().setFlipped(f);
  }, flipped);
}

async function squareBox(page: Page, sq: string) {
  const box = await page.getByTestId('play-layout').getByTestId(`square-${sq}`).boundingBox();
  if (!box) throw new Error(`square-${sq} has no box`);
  return box;
}

async function hasPiece(page: Page, sq: string): Promise<boolean> {
  return (await page.getByTestId('play-layout').getByTestId(`piece-${sq}`).count()) > 0;
}

/**
 * Whether the page's width is `width` and its scroll position and the board's box stay unchanged for `stillMs` of
 * animation frames, within `capMs` (read inside the page, frame by frame).
 */
async function layoutStillFor(page: Page, width: number, stillMs: number, capMs: number): Promise<boolean> {
  return page.evaluate(
    ({ width, stillMs, capMs }) =>
      new Promise<boolean>((resolve) => {
        const board = document.querySelector('[data-testid="play-layout"] [data-testid="chess-board"]')!;
        const key = () => {
          const r = board.getBoundingClientRect();
          return `${window.innerWidth}|${window.scrollX}|${window.scrollY}|${r.left}|${r.top}|${r.width}|${r.height}`;
        };
        const start = performance.now();
        let last = key();
        let since = start;
        const tick = (now: number) => {
          const k = key();
          if (k !== last || window.innerWidth !== width) {
            last = k;
            since = now;
          }
          if (window.innerWidth === width && now - since >= stillMs) resolve(true);
          else if (now - start >= capMs) resolve(false);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { width, stillMs, capMs },
  );
}

/**
 * From the next page load on, `window.__swallowScroll = true` keeps scroll events from reaching the app: a capture
 * listener on window, added before the app's own, stops them. A real page scroll then moves the board on screen with
 * no scroll event, as the probe saw on macOS WebKit (the app's cached rect still from before the scroll).
 */
async function installScrollSwallow(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.addEventListener(
      'scroll',
      (e) => {
        if ((window as unknown as { __swallowScroll?: boolean }).__swallowScroll) e.stopImmediatePropagation();
      },
      { capture: true },
    );
  });
}

/** Scrolls the page down by `dy` with the scroll event swallowed; resolves after two frames. Returns scrollY. */
async function scrollWithoutEvent(page: Page, dy: number): Promise<number> {
  return page.evaluate(
    (dy) =>
      new Promise<number>((resolve) => {
        // Room to scroll on every layout: a spacer below the app
        const spacer = document.createElement('div');
        spacer.style.height = '2000px';
        document.body.appendChild(spacer);
        (window as unknown as { __swallowScroll?: boolean }).__swallowScroll = true;
        window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY)));
      }),
    dy,
  );
}

/** A finger on a touch screen: real touch input on chromium-android (CDP), touch PointerEvents on webkit-iphone. */
interface Finger {
  down(x: number, y: number): Promise<void>;
  move(x: number, y: number): Promise<void>;
  up(x: number, y: number): Promise<void>;
}

async function fingerFor(page: Page): Promise<Finger> {
  if (isAndroidProject()) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Array<{ x: number; y: number }>) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, id: 1 })) });
    return {
      down: async (x, y) => void (await touch('touchStart', [{ x, y }])),
      move: async (x, y) => void (await touch('touchMove', [{ x, y }])),
      up: async () => void (await touch('touchEnd', [])),
    };
  }
  // WebKit has no touch-move API: the PointerEvents a touch drag sends
  const send = (type: string, x: number, y: number) =>
    page.evaluate(
      ({ type, x, y }) => {
        const board = document.querySelector('[data-testid="play-layout"] [data-testid="chess-board"]')!;
        (type === 'pointerdown' ? board : document).dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            button: type === 'pointermove' ? -1 : 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: x,
            clientY: y,
          }),
        );
      },
      { type, x, y },
    );
  return {
    down: (x, y) => send('pointerdown', x, y),
    move: (x, y) => send('pointermove', x, y),
    up: (x, y) => send('pointerup', x, y),
  };
}

test.describe('Drag accuracy: the drop square is the one under the pointer', () => {
  for (const viewport of VIEWPORTS) {
    for (const flipped of [false, true]) {
      test(`${viewport.width}x${viewport.height}, ${flipped ? 'black' : 'white'} at the bottom: hover square equals the square under the pointer at 10, 50 and 90 percent`, async ({
        page,
      }) => {
        await openPlay(page, viewport, flipped);
        const home = await squareBox(page, 'e2');
        const hover = page.getByTestId('overlay-hover-square');
        // The e2 pawn can go to e3 and e4. Probe squares around them, including its own square and
        // the squares just beside, above and below the legal ones.
        const probes = ['e2', 'e3', 'e4', 'e5', 'd3', 'f3', 'd2', 'f2', 'e1'];
        await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
        await page.mouse.down();
        for (const sq of probes) {
          const box = await squareBox(page, sq);
          for (const fy of FRACTIONS) {
            for (const fx of FRACTIONS) {
              await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps: 3 });
              await expect(hover, `${sq} at ${fx},${fy}`).toHaveAttribute('data-square', sq);
            }
          }
        }
        await page.mouse.up();
      });
    }
  }

  test('releasing on a legal square at its 10, 50 and 90 percent edges plays that move; beside it does not', async ({
    page,
  }) => {
    await openPlay(page, VIEWPORTS[2], false);
    const checks: Array<{ over: string; expectMove: boolean }> = [
      { over: 'e3', expectMove: true },
      { over: 'e5', expectMove: false },
      { over: 'd3', expectMove: false },
    ];
    // item 1 restores a saved game on open; this test needs a fresh game.
    // Removed as each load starts (an init script), not with removeItem just before the goto: the page being left
    // saves the game again on pagehide when the bot has moved since the last save.
    // 'wc.liveGame.v1' is LIVE_GAME_KEY in src/ui/live-game.ts (not imported: it pulls the engine and JSON data into
    // the test runner).
    await page.addInitScript((key) => localStorage.removeItem(key), 'wc.liveGame.v1');
    for (const { over, expectMove } of checks) {
      for (const f of FRACTIONS) {
        await page.goto('/');
        await expect(page.getByTestId('play-layout')).toBeVisible();
        await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
        const home = await squareBox(page, 'e2');
        const box = await squareBox(page, over);
        await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * f, box.y + box.height * f, { steps: 6 });
        await page.mouse.up();
        if (expectMove) {
          await expect.poll(() => hasPiece(page, 'e3'), `${over} ${f}`).toBe(true);
        } else {
          expect(await hasPiece(page, 'e3'), `${over} ${f}`).toBe(false);
          expect(await hasPiece(page, 'e4'), `${over} ${f}`).toBe(false);
          expect(await hasPiece(page, 'e2'), `${over} ${f}`).toBe(true);
        }
      }
    }
  });

  test('releasing a drag on its own square cancels it, also with a small wobble', async ({ page }) => {
    await openPlay(page, VIEWPORTS[2], false);
    const home = await squareBox(page, 'e2');
    for (const [fx, fy] of [
      [0.5, 0.5],
      [0.1, 0.1],
      [0.9, 0.1],
      [0.1, 0.9],
      [0.9, 0.9],
    ] as const) {
      await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
      await page.mouse.down();
      // Out past the drag threshold, then back to a point inside the origin square
      await page.mouse.move(home.x + home.width / 2, home.y - home.height * 2, { steps: 5 });
      await page.mouse.move(home.x + home.width * fx, home.y + home.height * fy, { steps: 5 });
      await page.mouse.up();
      expect(await hasPiece(page, 'e2'), `${fx},${fy}`).toBe(true);
      expect(await hasPiece(page, 'e3')).toBe(false);
      expect(await hasPiece(page, 'e4')).toBe(false);
    }
  });

  test('a wobble inside the drag threshold is a click, not a drag', async ({ page }) => {
    await openPlay(page, VIEWPORTS[2], false);
    const home = await squareBox(page, 'e2');
    await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
    await page.mouse.down();
    await page.mouse.move(home.x + home.width / 2 + 1, home.y + home.height / 2 + 1);
    await page.mouse.up();
    expect(await hasPiece(page, 'e2')).toBe(true);
    expect(await hasPiece(page, 'e3')).toBe(false);
    await expect(page.getByTestId('overlay-selected-square')).toHaveAttribute('data-square', 'e2');
    // The second such click on it deselects it
    await page.mouse.move(home.x + home.width * 0.9, home.y + home.height * 0.1);
    await page.mouse.down();
    await page.mouse.move(home.x + home.width * 0.9 - 1, home.y + home.height * 0.1 + 1);
    await page.mouse.up();
    await expect(page.getByTestId('overlay-selected-square')).toHaveCount(0);
    expect(await hasPiece(page, 'e2')).toBe(true);
  });

  test('a premove drag (the opponent is on move) is accurate too, at 10, 50 and 90 percent', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[1]);
    await page.goto('/');
    await expect(page.getByTestId('play-layout')).toBeVisible();
    await page.evaluate(() => {
      const c = window.__wizardChessPlay!.controller;
      c.setBotDelayRangeMs(30_000, 30_000);
      c.loadPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'b');
    });
    const home = await squareBox(page, 'e7');
    const hover = page.getByTestId('overlay-hover-square');
    await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
    await page.mouse.down();
    for (const sq of ['e7', 'e6', 'e5', 'e4', 'd7', 'f7']) {
      const box = await squareBox(page, sq);
      for (const f of FRACTIONS) {
        await page.mouse.move(box.x + box.width * f, box.y + box.height * (1 - f), { steps: 3 });
        await expect(hover, `${sq} at ${f}`).toHaveAttribute('data-square', sq);
        await expect(hover, `${sq} at ${f}`).toHaveAttribute(
          'data-target',
          sq === 'e6' || sq === 'e5' ? 'true' : 'false',
        );
      }
    }
    await page.mouse.up();
  });

  test('a resize or a scroll during a drag re-measures the board: the piece and the hover keep following the pointer', async ({
    page,
  }) => {
    await openPlay(page, VIEWPORTS[2], false);
    const home = await squareBox(page, 'e2');
    const hover = page.getByTestId('overlay-hover-square');
    await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
    await page.mouse.down();
    const e3 = await squareBox(page, 'e3');
    await page.mouse.move(e3.x + e3.width / 2, e3.y + e3.height / 2, { steps: 4 });
    await expect(hover).toHaveAttribute('data-square', 'e3');

    // The viewport changes mid-drag (the board is a different size and place afterwards).
    // D9 (audit round 2, item 2): on macOS WebKit's iPhone emulation the page scrolls itself after the resize (scrollY
    // 0 → 729 for 100-600 ms, then back to 0; probe run 49621612999), so boxes read straight after the resize, and
    // before and after the shift below, straddled that scroll (the shift read as 766 = 729 + 37, and the move to e4
    // went to a point that scrolled off the board). The test now waits until the width, scrollY and the board's box
    // have been still for 1 s of frames, measures the shift inside the page, and reads each square's box just before
    // the move that uses it. The hover and drop checks are unchanged.
    await page.setViewportSize({ width: 900, height: 700 });
    expect(await layoutStillFor(page, 900, 1000, 5000), 'the layout settles after the resize').toBe(true);
    const e4After = await squareBox(page, 'e4');
    await page.mouse.move(e4After.x + e4After.width * 0.1, e4After.y + e4After.height * 0.9, { steps: 4 });
    await expect(hover).toHaveAttribute('data-square', 'e4');
    const held = await page
      .getByTestId('play-layout')
      .getByTestId('piece-e2')
      .evaluate((el) => (el as HTMLElement).style.transform);
    expect(held).toContain('scale(');
    expect(held).not.toBe('');

    // The board moves on screen by a scroll: the next move is measured against its new place
    const shift = await page.evaluate(() => {
      const layout = document.querySelector<HTMLElement>('[data-testid="play-layout"]')!;
      const top = () => layout.querySelector('[data-testid="square-e3"]')!.getBoundingClientRect().top;
      const before = top();
      layout.style.position = 'relative';
      layout.style.top = '37px';
      window.dispatchEvent(new Event('scroll'));
      return top() - before;
    });
    expect(Math.round(shift)).toBe(37);
    const e3Moved = await squareBox(page, 'e3');
    await page.mouse.move(e3Moved.x + e3Moved.width * 0.5, e3Moved.y + e3Moved.height * 0.1, { steps: 4 });
    await expect(hover).toHaveAttribute('data-square', 'e3');
    await page.mouse.up();
    await expect.poll(() => hasPiece(page, 'e3')).toBe(true);
  });

  test('the board moves mid-drag with no scroll or resize event (a row above it grows): the hover and the drop follow the pointer', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('play-layout')).toBeVisible();
    await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
    const home = await squareBox(page, 'e2');
    const hover = page.getByTestId('overlay-hover-square');
    await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
    await page.mouse.down();
    const e3 = await squareBox(page, 'e3');
    await page.mouse.move(e3.x + e3.width / 2, e3.y + e3.height / 2, { steps: 4 });
    await expect(hover).toHaveAttribute('data-square', 'e3');
    // Everything above the board grows by 37 px: the board moves, its size does not, and no event says so
    const shift = await page.evaluate(() => {
      const layout = document.querySelector<HTMLElement>('[data-testid="play-layout"]')!;
      const top = () => layout.querySelector('[data-testid="square-e4"]')!.getBoundingClientRect().top;
      const before = top();
      layout.style.position = 'relative';
      layout.style.top = '37px';
      return top() - before;
    });
    expect(Math.round(shift)).toBe(37);
    for (const f of FRACTIONS) {
      const e4 = await squareBox(page, 'e4');
      await page.mouse.move(e4.x + e4.width * 0.5, e4.y + e4.height * f, { steps: 3 });
      await expect(hover, `e4 at ${f}`).toHaveAttribute('data-square', 'e4');
      await expect(hover).not.toHaveAttribute('data-touch', 'true');
    }
    await page.mouse.up();
    await expect.poll(() => hasPiece(page, 'e4')).toBe(true);
  });

  test('the page scrolls mid-drag and no scroll event reaches the app (seen on macOS WebKit): the hover and the drop follow the pointer', async ({
    page,
  }) => {
    await installScrollSwallow(page);
    await page.goto('/');
    await expect(page.getByTestId('play-layout')).toBeVisible();
    await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
    const home = await squareBox(page, 'e2');
    const hover = page.getByTestId('overlay-hover-square');
    await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
    await page.mouse.down();
    const e3 = await squareBox(page, 'e3');
    await page.mouse.move(e3.x + e3.width / 2, e3.y + e3.height / 2, { steps: 4 });
    await expect(hover).toHaveAttribute('data-square', 'e3');
    const before = await page.evaluate(() => window.scrollY);
    expect(await scrollWithoutEvent(page, 37), 'the page scrolled by 37 px').toBe(before + 37);
    for (const f of FRACTIONS) {
      const e4 = await squareBox(page, 'e4');
      await page.mouse.move(e4.x + e4.width * 0.5, e4.y + e4.height * f, { steps: 3 });
      await expect(hover, `e4 at ${f}`).toHaveAttribute('data-square', 'e4');
    }
    await page.mouse.up();
    await expect.poll(() => hasPiece(page, 'e4')).toBe(true);
  });

  test('the page scrolls with no scroll event while nothing is held: a tap-to-move (e2, then e4) still lands on e4', async ({
    page,
  }) => {
    await installScrollSwallow(page);
    await page.goto('/');
    await expect(page.getByTestId('play-layout')).toBeVisible();
    const tap = async (sq: string) => {
      const b = await squareBox(page, sq);
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      if (isTouchProject()) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    // A first tap on an empty square: the board's rect is measured (and cached) before the scroll
    await tap('e5');
    await expect(page.getByTestId('overlay-selected-square')).toHaveCount(0);
    const before = await page.evaluate(() => window.scrollY);
    expect(await scrollWithoutEvent(page, 37), 'the page scrolled by 37 px').toBe(before + 37);
    await tap('e2');
    await expect(page.getByTestId('overlay-selected-square')).toHaveAttribute('data-square', 'e2');
    await tap('e4');
    await expect.poll(() => hasPiece(page, 'e4')).toBe(true);
    expect(await hasPiece(page, 'e2')).toBe(false);
  });

  test('a touch drag drops on the square under the finger at 10, 50 and 90 percent of e3 and e4; the piece is drawn above the finger', async ({
    page,
  }) => {
    test.skip(!isAndroidProject() && !isIphoneProject(), 'touch input: chromium-android (CDP) and webkit-iphone');
    await page.goto('/');
    await expect(page.getByTestId('play-layout')).toBeVisible();
    await page.evaluate(() => window.__wizardChessPlay!.boardFeel.reset());
    const finger = await fingerFor(page);
    const hover = page.getByTestId('overlay-hover-square');
    const home = await squareBox(page, 'e2');
    let at = { x: home.x + home.width / 2, y: home.y + home.height / 2 };
    await finger.down(at.x, at.y);
    const slide = async (x: number, y: number) => {
      for (let i = 1; i <= 3; i++) await finger.move(at.x + ((x - at.x) * i) / 3, at.y + ((y - at.y) * i) / 3);
      at = { x, y };
    };
    await slide(at.x, at.y - home.height * 0.5);
    for (const sq of ['e3', 'e4']) {
      const box = await squareBox(page, sq);
      for (const fy of FRACTIONS) {
        for (const fx of FRACTIONS) {
          await slide(box.x + box.width * fx, box.y + box.height * fy);
          await expect(hover, `${sq} at ${fx},${fy}`).toHaveAttribute('data-square', sq);
          await expect(hover, `${sq} at ${fx},${fy}`).toHaveAttribute('data-touch', 'true');
        }
      }
    }
    // The finger on e3's centre: the piece is drawn 0.8 squares (the default touch offset) above it
    const e3 = await squareBox(page, 'e3');
    await slide(e3.x + e3.width / 2, e3.y + e3.height / 2);
    await expect(hover).toHaveAttribute('data-square', 'e3');
    // Polled: Chrome can deliver the last touch move after the hover already shows e3 (an earlier step is in e3 too)
    const pieceAboveFinger = async () => {
      const centreY = await page
        .getByTestId('play-layout')
        .getByTestId('piece-e2')
        .evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        });
      return (at.y - centreY) / e3.height;
    };
    await expect.poll(pieceAboveFinger).toBeCloseTo(0.8, 1);
    await finger.up(at.x, at.y);
    await expect.poll(() => hasPiece(page, 'e3')).toBe(true);
    expect(await hasPiece(page, 'e4')).toBe(false);
    expect(await hasPiece(page, 'e2')).toBe(false);
  });
});
