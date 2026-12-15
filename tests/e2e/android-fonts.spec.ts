import { expect, test } from '@playwright/test';

/**
 * The gate's Android job (chromium-android) installs Ubuntu's fonts-roboto and a fontconfig file that gives Roboto to
 * sans-serif, system-ui, Arial and Helvetica (scripts/ci/fonts-android.conf), so text wraps as with an Android phone's
 * own font. A setup that fails silently would leave the job measuring the image's default font, so this asks Chrome
 * (CSS.getPlatformFontsForNode, the fonts it actually used to draw a node's text) for the fonts by name.
 * Only the gate sets GATE_FONTS=roboto; anywhere else (the laptop) the test skips.
 */
test('system-ui, sans-serif and the app font are Roboto in the gate’s Android job', async ({ page }) => {
  test.skip(process.env.GATE_FONTS !== 'roboto', 'the Roboto setup is the gate’s');
  await page.goto('/');
  const appFont = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim(),
  );
  expect(appFont).toMatch(/^system-ui\b/);

  const families = { app: appFont, systemUi: 'system-ui', sans: 'sans-serif', serif: 'serif', roboto: 'Roboto' };
  await page.evaluate((list) => {
    for (const [key, family] of Object.entries(list)) {
      const span = document.createElement('span');
      span.id = `font-probe-${key}`;
      span.textContent = 'Open this game';
      span.style.cssText = `position:absolute;white-space:nowrap;font-size:16px;font-family:${family}`;
      document.body.append(span);
    }
  }, families);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const used: Record<string, string[]> = {};
  for (const key of Object.keys(families)) {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `#font-probe-${key}` });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    used[key] = fonts.map((f) => f.familyName);
  }
  test.info().annotations.push({ type: 'font names', description: JSON.stringify({ appFont, ...used }) });

  expect(used.roboto, 'Roboto is installed').toEqual(['Roboto']);
  expect(used.systemUi, 'system-ui is Roboto').toEqual(['Roboto']);
  expect(used.sans, 'sans-serif is Roboto').toEqual(['Roboto']);
  expect(used.app, 'the app font is Roboto').toEqual(['Roboto']);
  // A family the rules leave alone keeps its own font
  expect(used.serif, 'serif is not Roboto').not.toContain('Roboto');
  expect(used.serif, 'serif is a font').not.toEqual([]);
});
