import { expect, test } from '@playwright/test';
import { probeTabKeys, type TabKey } from './helpers/tab-stops';

// Probe (audit round 2, item 5; decision D1): not a test of the app. It runs only when WC_PROBE=1 (the probe
// workflow, .github/workflows/probe.yml) and asserts nothing about the app. phase8-a11y.spec.ts:92 ("keyboard only")
// counted 4 Tab stops where more than 12 are expected on macOS WebKit in both runs of both GitHub trials. The suspicion
// is Safari's default that Tab moves only between form fields. This records, in the browser it runs in:
//  1. a minimal page (3 links, 3 buttons, 3 inputs): the stops that plain Tab and Option+Tab reach;
//  2. the app's Play screen, as that test walks it (60 presses): the distinct stops each key reaches.
// Each reading is logged as a line "PROBE <json>" and attached to the test.

const KEYS: TabKey[] = ['Tab', 'Alt+Tab'];

test.describe('probe: tab stops', () => {
  test('a minimal page', async ({ browser, browserName }) => {
    const probe = await probeTabKeys(browser);
    const record = { browserName, platform: process.platform, ...probe };
    console.log(`PROBE ${JSON.stringify(record)}`);
    await test
      .info()
      .attach('minimal-page.json', { body: JSON.stringify(record, null, 2), contentType: 'application/json' });
    expect(probe.total).toBe(9);
  });

  for (const key of KEYS) {
    test(`the Play screen, 60 presses of ${key}`, async ({ page, browserName }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      await expect(page.getByTestId('play-layout')).toBeVisible();
      // The same identity as the a11y walk: tag and test id, or id, or the first words of the text
      const seen = new Set<string>();
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press(key);
        seen.add(
          await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            return el
              ? `${el.tagName}:${el.getAttribute('data-testid') ?? el.id ?? el.textContent?.slice(0, 20)}`
              : 'none';
          }),
        );
      }
      const record = { browserName, platform: process.platform, key, distinct: seen.size, stops: [...seen] };
      console.log(`PROBE ${JSON.stringify(record)}`);
      await test
        .info()
        .attach(`play-${key}.json`, { body: JSON.stringify(record, null, 2), contentType: 'application/json' });
      expect(seen.size).toBeGreaterThan(0);
    });
  }
});
