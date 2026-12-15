import { expect, test } from '@playwright/test';

/**
 * The gate's Android job (chromium-android) installs Ubuntu's fonts-roboto and a fontconfig file that puts Roboto first
 * for system-ui and sans-serif (scripts/ci/fonts-android.conf), so text wraps as with an Android phone's own font. A
 * setup that fails silently would leave the job measuring the image's default font, so this checks it in the browser.
 * Only the gate sets GATE_FONTS=roboto; anywhere else (the laptop) the test skips.
 */
test('system-ui and the app font are Roboto in the gate’s Android job', async ({ page }) => {
  test.skip(process.env.GATE_FONTS !== 'roboto', 'the Roboto setup is the gate’s');
  await page.goto('/');
  const widths = await page.evaluate(() => {
    const appFont = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim();
    const width = (family: string): number => {
      const span = document.createElement('span');
      span.textContent = 'Open this game';
      span.style.cssText = `position:absolute;white-space:nowrap;font-size:16px;font-family:${family}`;
      document.body.append(span);
      const w = span.getBoundingClientRect().width;
      span.remove();
      return w;
    };
    return {
      appFont,
      app: width(appFont),
      systemUi: width('system-ui'),
      sans: width('sans-serif'),
      roboto: width('Roboto'),
      // With Roboto installed both fall back to nothing and measure Roboto; without it they measure two other fonts.
      robotoOrMono: width('Roboto, monospace'),
      robotoOrSerif: width('Roboto, serif'),
      dejaVu: width("'DejaVu Sans'"),
    };
  });
  test.info().annotations.push({ type: 'font widths', description: JSON.stringify(widths) });
  expect(widths.appFont).toMatch(/^system-ui\b/);
  expect(widths.robotoOrMono, 'Roboto is installed').toBeCloseTo(widths.robotoOrSerif, 2);
  expect(widths.robotoOrMono, 'Roboto is installed').toBeCloseTo(widths.roboto, 2);
  expect(widths.systemUi, 'system-ui is Roboto').toBeCloseTo(widths.roboto, 2);
  expect(widths.sans, 'sans-serif is Roboto').toBeCloseTo(widths.roboto, 2);
  expect(widths.app, 'the app font is Roboto').toBeCloseTo(widths.roboto, 2);
  expect(widths.dejaVu, 'the check tells Roboto from the image’s default font').not.toBeCloseTo(widths.roboto, 1);
});
