import type { Browser, Page } from '@playwright/test';

/**
 * Which key walks the page's tab stops (audit round 2, item 5). macOS WebKit moves Tab only between form fields by
 * default (Safari's "Press Tab to highlight each item" is off), and Option+Tab reaches links and buttons too; every
 * other browser Playwright drives reaches all of them with plain Tab. A test that walks the tab order asks
 * `tabKeyForBrowser`: it probes a minimal page in the browser it runs in, and uses Option+Tab only on macOS WebKit
 * and only when that probe shows exactly the setting above, so each run carries its own evidence.
 *
 * Runtime code here uses no import from Playwright (only types), so a unit test can load it.
 */

/** The minimal page's tab stops in document order: three links, three buttons, three inputs. */
export const PROBE_STOPS = [
  'link1',
  'link2',
  'link3',
  'button1',
  'button2',
  'button3',
  'input1',
  'input2',
  'input3',
] as const;

const PROBE_HTML = `<!doctype html><title>tab stops</title>
<a id="link1" href="#1">link 1</a> <a id="link2" href="#2">link 2</a> <a id="link3" href="#3">link 3</a>
<button id="button1">button 1</button> <button id="button2">button 2</button> <button id="button3">button 3</button>
<input id="input1" aria-label="input 1"> <input id="input2" aria-label="input 2"> <input id="input3" aria-label="input 3">`;

/** What the minimal page showed: the stops each key reached (ids, in the order they were first reached). */
export interface TabProbe {
  total: number;
  plain: string[];
  alt: string[];
}

export type TabKey = 'Tab' | 'Alt+Tab';

/** Option+Tab only on macOS WebKit, and only when plain Tab reached some stops, all of them form fields, and Option+Tab reached every stop. */
export function tabKeyFor(probe: TabProbe, browserName: string, platform: string): TabKey {
  if (browserName !== 'webkit' || platform !== 'darwin') return 'Tab';
  const plainFieldsOnly = probe.plain.length > 0 && probe.plain.every((id) => id.startsWith('input'));
  return plainFieldsOnly && probe.alt.length === probe.total ? 'Alt+Tab' : 'Tab';
}

/** Press `key` `presses` times and return the distinct elements focused, in the order first reached. */
export async function walkTabStops(page: Page, key: TabKey, presses: number): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(key);
    const id = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el && el !== document.body ? el.id : '';
    });
    if (id !== '' && !seen.includes(id)) seen.push(id);
  }
  return seen;
}

/** Walk the minimal page with plain Tab and with Option+Tab, each in a page of its own, in a context of its own. */
export async function probeTabKeys(browser: Browser): Promise<TabProbe> {
  const context = await browser.newContext();
  try {
    const walk = async (key: TabKey): Promise<string[]> => {
      const page = await context.newPage();
      try {
        await page.setContent(PROBE_HTML);
        // Twice the stops: enough to reach every one and come round
        return await walkTabStops(page, key, PROBE_STOPS.length * 2);
      } finally {
        await page.close();
      }
    };
    return { total: PROBE_STOPS.length, plain: await walk('Tab'), alt: await walk('Alt+Tab') };
  } finally {
    await context.close();
  }
}

/** The key to walk the tab order with in this browser: the probe runs only where it could change the answer. */
export async function tabKeyForBrowser(browser: Browser, browserName: string): Promise<TabKey> {
  if (browserName !== 'webkit' || process.platform !== 'darwin') return 'Tab';
  return tabKeyFor(await probeTabKeys(browser), browserName, process.platform);
}
