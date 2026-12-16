import { describe, expect, it } from 'vitest';
import { PROBE_STOPS, tabKeyFor, type TabProbe } from '../e2e/helpers/tab-stops';

// Audit round 2, item 5 (finding c). macOS WebKit moves Tab only between form fields by default (Safari's "Press Tab
// to highlight each item" is off); Option+Tab reaches links and buttons too. The keyboard walk in phase8-a11y.spec.ts
// uses Option+Tab only when a probe of a minimal page, run in the same browser, shows exactly that. These tests fix the
// decision; the probe itself runs in the browser.

const ALL = [...PROBE_STOPS];
const FIELDS = PROBE_STOPS.filter((id) => id.startsWith('input'));

const probe = (plain: readonly string[], alt: readonly string[]): TabProbe => ({
  total: PROBE_STOPS.length,
  plain: [...plain],
  alt: [...alt],
});

describe('tabKeyFor', () => {
  it('the minimal page has links, buttons and inputs, three of each', () => {
    expect(PROBE_STOPS).toHaveLength(9);
    expect(FIELDS).toHaveLength(3);
    expect(new Set(PROBE_STOPS).size).toBe(9);
  });

  it('uses Option+Tab on macOS WebKit when plain Tab reaches only the form fields and Option+Tab reaches everything', () => {
    expect(tabKeyFor(probe(FIELDS, ALL), 'webkit', 'darwin')).toBe('Alt+Tab');
  });

  it('keeps plain Tab on macOS WebKit when plain Tab already reaches everything', () => {
    expect(tabKeyFor(probe(ALL, ALL), 'webkit', 'darwin')).toBe('Tab');
  });

  it('keeps plain Tab when Option+Tab does not reach everything either (the walk then fails for what it is)', () => {
    expect(tabKeyFor(probe(FIELDS, FIELDS), 'webkit', 'darwin')).toBe('Tab');
    expect(tabKeyFor(probe(FIELDS, ALL.slice(0, 5)), 'webkit', 'darwin')).toBe('Tab');
  });

  it('keeps plain Tab when plain Tab reaches nothing (a probe that did not work proves nothing)', () => {
    expect(tabKeyFor(probe([], ALL), 'webkit', 'darwin')).toBe('Tab');
  });

  it('keeps plain Tab on macOS when plain Tab reaches something other than the form fields', () => {
    expect(tabKeyFor(probe(['link1', 'input1'], ALL), 'webkit', 'darwin')).toBe('Tab');
  });

  it('never changes anything off macOS WebKit, whatever the probe says', () => {
    const formOnly = probe(FIELDS, ALL);
    expect(tabKeyFor(formOnly, 'webkit', 'linux')).toBe('Tab');
    expect(tabKeyFor(formOnly, 'webkit', 'win32')).toBe('Tab');
    expect(tabKeyFor(formOnly, 'chromium', 'darwin')).toBe('Tab');
    expect(tabKeyFor(formOnly, 'firefox', 'darwin')).toBe('Tab');
  });
});
