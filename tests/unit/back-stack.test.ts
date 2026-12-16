import { describe, expect, it, vi } from 'vitest';
import {
  BackStack,
  LayerSlot,
  isBackStackState,
  type BackStackWindow,
  type LevelHandle,
} from '../../src/ui/back-stack';

/**
 * A browser's session history for one page, as far as the back stack sees it. `go()` is asynchronous, as in a real
 * browser: the move happens in a later task, and only then is `popstate` sent. Entries before `firstAppEntry` belong to
 * another page (going there leaves the app, with no popstate). `ignoreGo`: the browser drops `go()` and never answers.
 */
class FakeHistory {
  entries: Array<{ state: unknown; url: string }>;
  index: number;
  readonly firstAppEntry: number;
  ignoreGo = false;
  goTargetAtCall = false;
  left = false;
  goCalls: number[] = [];
  pushCalls = 0;
  replaceCalls = 0;

  constructor(
    private readonly win: FakeWindow,
    before: number,
    url: string,
  ) {
    this.entries = [];
    for (let i = 0; i < before; i++) this.entries.push({ state: null, url: `about:blank#${i}` });
    this.entries.push({ state: null, url });
    this.index = before;
    this.firstAppEntry = before;
  }

  get state(): unknown {
    return this.entries[this.index]!.state;
  }

  get length(): number {
    return this.entries.length;
  }

  get url(): string {
    return this.entries[this.index]!.url;
  }

  pushState(state: unknown, _unused: string, url?: string | null): void {
    this.pushCalls++;
    this.entries.splice(this.index + 1);
    this.entries.push({ state: structuredClone(state), url: this.resolve(url) });
    this.index++;
  }

  replaceState(state: unknown, _unused: string, url?: string | null): void {
    this.replaceCalls++;
    this.entries[this.index] = { state: structuredClone(state), url: this.resolve(url) };
  }

  go(delta: number): void {
    this.goCalls.push(delta);
    if (this.ignoreGo) return;
    // Chrome counts from the entry that is current when the move runs; WebKit fixes the target when go() is called
    if (this.goTargetAtCall) {
      const target = this.index + delta;
      this.win.queueTask(() => this.traverse(target - this.index));
    } else {
      this.win.queueTask(() => this.traverse(delta));
    }
  }

  /** The user's back (or forward) button: the same move, sent by the browser. */
  userGo(delta: number): void {
    this.win.queueTask(() => this.traverse(delta));
  }

  /** A typed or followed #link: the browser adds an entry with no state and sends popstate (state null). */
  userFollowsHash(hash: string): void {
    const base = this.url.split('#')[0]!;
    this.entries.splice(this.index + 1);
    this.entries.push({ state: null, url: `${base}${hash}` });
    this.index++;
    this.win.dispatchPopState(null);
  }

  private traverse(delta: number): void {
    const target = Math.max(0, Math.min(this.entries.length - 1, this.index + delta));
    if (target === this.index) return;
    this.index = target;
    if (target < this.firstAppEntry) {
      this.left = true;
      return;
    }
    this.win.dispatchPopState(this.entries[target]!.state);
  }

  private resolve(url?: string | null): string {
    if (url === undefined || url === null) return this.url;
    if (url.startsWith('https://')) return url;
    if (url.startsWith('#')) return `${this.url.split('#')[0]}${url}`;
    return `https://app.test${url}`;
  }
}

class FakeWindow implements BackStackWindow {
  readonly history: FakeHistory;
  private readonly listeners = new Set<(e: { state: unknown }) => void>();
  private tasks: Array<() => void> = [];
  private timers: Array<{ at: number; fn: () => void; id: number }> = [];
  private now = 0;
  private nextTimer = 1;

  constructor(before = 1, url = 'https://app.test/') {
    this.history = new FakeHistory(this, before, url);
  }

  get location(): { href: string } {
    return { href: this.history.url };
  }

  addEventListener(_type: 'popstate', listener: (e: { state: unknown }) => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'popstate', listener: (e: { state: unknown }) => void): void {
    this.listeners.delete(listener);
  }

  setTimeout(fn: () => void, ms: number): number {
    const id = this.nextTimer++;
    this.timers.push({ at: this.now + ms, fn, id });
    return id;
  }

  clearTimeout(id: unknown): void {
    this.timers = this.timers.filter((t) => t.id !== id);
  }

  queueTask(fn: () => void): void {
    this.tasks.push(fn);
  }

  dispatchPopState(state: unknown): void {
    for (const l of [...this.listeners]) l({ state: structuredClone(state) });
  }

  /** Runs every queued task (and those they queue), with no time passing. */
  flush(): void {
    for (let guard = 0; this.tasks.length > 0 && guard < 1000; guard++) this.tasks.shift()!();
  }

  /** Lets `ms` pass: tasks first, then each timer that comes due, in time order. */
  advance(ms: number): void {
    this.flush();
    const end = this.now + ms;
    for (;;) {
      const due = this.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      this.timers = this.timers.filter((t) => t !== due);
      this.now = due.at;
      due.fn();
      this.flush();
    }
    this.now = end;
  }
}

const WATCHDOG_MS = 750;

function setup(before = 1, url = 'https://app.test/'): { win: FakeWindow; stack: BackStack } {
  const win = new FakeWindow(before, url);
  const stack = new BackStack(win, { session: 's1', watchdogMs: WATCHDOG_MS });
  stack.start();
  return { win, stack };
}

/** The keys of the entry the browser is on. */
const entryKeys = (win: FakeWindow): string[] => (win.history.state as { keys: string[] }).keys;

describe('back stack: the start entry', () => {
  it('marks the entry the app opened on as its start, keeping the URL', () => {
    const { win, stack } = setup(1, 'https://app.test/start/sample/#games');
    expect(win.history.length).toBe(2);
    expect(win.history.url).toBe('https://app.test/start/sample/#games');
    expect(isBackStackState(win.history.state)).toBe(true);
    expect(entryKeys(win)).toEqual([]);
    expect(stack.depth()).toBe(0);
    expect(isBackStackState(null)).toBe(false);
    expect(isBackStackState({ wc: 2 })).toBe(false);
  });
});

describe('back stack: scroll', () => {
  it("turns the browser's scroll restoring off, so a pop does not move the page after the app has placed it", () => {
    const win = new FakeWindow();
    (win.history as unknown as { scrollRestoration: string }).scrollRestoration = 'auto';
    new BackStack(win, { session: 's1' }).start();
    expect((win.history as unknown as { scrollRestoration: string }).scrollRestoration).toBe('manual');
  });
});

describe('back stack: layers', () => {
  it('a layer pushes one entry with the same URL; back closes it and nothing else', () => {
    const { win, stack } = setup();
    const closeA = vi.fn();
    stack.push('layer', 'settings', { onBack: closeA });
    expect(win.history.length).toBe(3);
    expect(win.history.url).toBe('https://app.test/');
    expect(entryKeys(win)).toEqual(['settings#1']);

    win.history.userGo(-1);
    win.flush();
    expect(closeA).toHaveBeenCalledTimes(1);
    expect(stack.depth()).toBe(0);
    expect(win.history.left).toBe(false);
  });

  it('a close from the UI pops its own entry, and that popstate closes nothing', () => {
    const { win, stack } = setup();
    const closeA = vi.fn();
    const closeB = vi.fn();
    stack.push('layer', 'menu', { onBack: closeB });
    const a = stack.push('layer', 'tip', { onBack: closeA });
    a.closedByUi();
    expect(a.isOpen()).toBe(false);
    expect(win.history.goCalls).toEqual([-1]);
    expect(stack.settled()).toBe(false);
    win.flush();
    expect(stack.settled()).toBe(true);
    expect(closeA).not.toHaveBeenCalled();
    expect(closeB).not.toHaveBeenCalled();
    expect(stack.keys()).toEqual(['menu#1']);
    expect(entryKeys(win)).toEqual(['menu#1']);
    // A second close of the same layer does nothing
    a.closedByUi();
    expect(win.history.goCalls).toEqual([-1]);
  });

  it('back on a layer, then its own late close from the UI, pops nothing more', () => {
    const { win, stack } = setup();
    let handle: LevelHandle | null = null;
    handle = stack.push('layer', 'sheet', { onBack: () => handle?.closedByUi() });
    win.history.userGo(-1);
    win.flush();
    expect(win.history.goCalls).toEqual([]);
    expect(win.history.index).toBe(1);
  });

  it('LayerSlot follows an overlay: open and close are idempotent, one entry per open', () => {
    const { win, stack } = setup();
    const close = vi.fn();
    // (a slot uses the app's stack unless it is given one)
    const slot = new LayerSlot('confirm', close, () => stack);
    slot.sync(true);
    slot.sync(true);
    expect(win.history.length).toBe(3);
    slot.sync(false);
    slot.sync(false);
    win.flush();
    expect(win.history.goCalls).toEqual([-1]);
    expect(close).not.toHaveBeenCalled();
    slot.sync(true);
    win.history.userGo(-1);
    win.flush();
    expect(close).toHaveBeenCalledTimes(1);
    expect(slot.isOpen()).toBe(false);
  });
});

describe('back stack: screens', () => {
  it('tabs are flat: a second tab replaces the first, so back from any tab goes to the start', () => {
    const { win, stack } = setup();
    const backToStart = vi.fn();
    stack.push('screen', 'tab', { url: '#games', onBack: backToStart });
    expect(win.history.url).toBe('https://app.test/#games');
    stack.replaceTop('screen', 'tab', { url: '#train', onBack: backToStart });
    expect(win.history.length).toBe(3);
    expect(win.history.url).toBe('https://app.test/#train');
    win.history.userGo(-1);
    win.flush();
    expect(backToStart).toHaveBeenCalledTimes(1);
    expect(win.history.url).toBe('https://app.test/');
    // One more back leaves the app
    win.history.userGo(-1);
    win.flush();
    expect(win.history.left).toBe(true);
  });

  it('popTo drops the levels above in one go(), calling each dropped layer once', () => {
    const { win, stack } = setup();
    const onBack = vi.fn();
    const dropped = vi.fn();
    stack.push('screen', 'tab', { url: '#games', onBack });
    stack.push('screen', 'game', { url: '#review', onBack });
    stack.push('layer', 'menu', { onBack, onDrop: dropped });
    stack.popTo(0);
    expect(win.history.goCalls).toEqual([-3]);
    expect(dropped).toHaveBeenCalledTimes(1);
    win.flush();
    expect(onBack).not.toHaveBeenCalled();
    expect(stack.depth()).toBe(0);
    expect(win.history.index).toBe(1);
  });

  it('a #link the browser followed is taken in as a level of its own, on the entry the browser made', () => {
    const { win, stack } = setup();
    const back = vi.fn();
    const handler = vi.fn(() => ({ onBack: back }));
    stack.onLink(handler);
    win.history.userFollowsHash('#story');
    win.flush();
    expect(handler).toHaveBeenCalledWith('https://app.test/#story');
    expect(entryKeys(win)).toEqual(['link#1']);
    expect(win.history.index).toBe(2);
    win.history.userGo(-1);
    win.flush();
    expect(back).toHaveBeenCalledTimes(1);
    expect(stack.keys()).toEqual([]);
  });

  it('a #link the app does not answer is left alone', () => {
    const { win, stack } = setup();
    stack.onLink(() => null);
    win.history.userFollowsHash('#nothing');
    win.flush();
    expect(win.history.state).toBeNull();
    expect(stack.keys()).toEqual([]);
  });

  for (const engine of ['chromium', 'webkit'] as const) {
    it(`a #link followed while the app's own pop is on its way waits for it, then is the top entry (${engine})`, () => {
      const { win, stack } = setup();
      win.history.goTargetAtCall = engine === 'webkit';
      stack.push('screen', 'tab', { url: '#games', onBack: vi.fn() });
      win.flush();
      const back = vi.fn();
      const handler = vi.fn(() => ({ onBack: back }));
      stack.onLink(handler);
      // The start tab tapped (its pop starts), and in the same task a #link is set: the browser adds the link's entry
      // before the pop moves, and the pop then lands away from it (on the old tab entry, or the start entry)
      stack.popTo(0);
      win.history.userFollowsHash('#story');
      expect(handler).not.toHaveBeenCalled();
      win.flush();
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith('https://app.test/#story');
      expect(back).not.toHaveBeenCalled();
      expect(stack.keys()).toEqual(['link#1']);
      expect(win.history.url).toBe('https://app.test/#story');
      expect(entryKeys(win)).toEqual(['link#1']);
      expect(win.history.index).toBe(win.history.entries.length - 1);
      expect(stack.settled()).toBe(true);
      // Back from the link reaches the start entry (an old tab entry in between is skipped)
      win.history.userGo(-1);
      win.flush();
      expect(back).toHaveBeenCalledTimes(1);
      expect(stack.keys()).toEqual([]);
      expect(entryKeys(win)).toEqual([]);
      expect(win.history.url).toBe('https://app.test/');
    });
  }

  it('a #link followed after the pop has landed takes the entry the browser made', () => {
    const { win, stack } = setup();
    stack.push('screen', 'tab', { url: '#games', onBack: vi.fn() });
    win.flush();
    stack.onLink(() => ({ onBack: vi.fn() }));
    stack.popTo(0);
    win.flush();
    win.history.userFollowsHash('#story');
    win.flush();
    expect(entryKeys(win)).toEqual(['link#1']);
    expect(win.history.url).toBe('https://app.test/#story');
    expect(win.history.entries.length - 1).toBe(win.history.index);
  });

  it('the start URL can change while nothing is open (a skipped Story drops #story)', () => {
    const { win, stack } = setup(1, 'https://app.test/#story');
    stack.setBaseUrl('/');
    win.flush();
    expect(win.history.url).toBe('https://app.test/');
    expect(win.history.length).toBe(2);
    expect(isBackStackState(win.history.state)).toBe(true);
  });
});

describe('back stack: the guard', () => {
  it('pushes one guard entry; back shows the notice (the guard is gone), and the next back leaves', () => {
    const { win, stack } = setup();
    const notice = vi.fn();
    stack.setGuard(true, notice);
    stack.setGuard(true, notice);
    expect(win.history.length).toBe(3);
    expect((win.history.state as { k?: string }).k).toBe('guard');
    expect(stack.hasGuard()).toBe(true);
    win.history.userGo(-1);
    win.flush();
    expect(notice).toHaveBeenCalledTimes(1);
    expect(stack.hasGuard()).toBe(false);
    expect(win.history.left).toBe(false);
    win.history.userGo(-1);
    win.flush();
    expect(win.history.left).toBe(true);
  });

  it('removing the guard replaces its entry and never navigates', () => {
    const { win, stack } = setup();
    const notice = vi.fn();
    stack.setGuard(true, notice);
    stack.setGuard(false);
    win.flush();
    expect(win.history.goCalls).toEqual([]);
    expect(win.history.length).toBe(3);
    expect((win.history.state as { k?: string }).k).not.toBe('guard');
    expect(stack.hasGuard()).toBe(false);
    // Its old entry closes nothing when back passes it
    win.history.userGo(-1);
    win.flush();
    expect(notice).not.toHaveBeenCalled();
    expect(win.history.left).toBe(false);
    // A guard again (a new running game) takes that entry's place
    stack.setGuard(true, notice);
    win.history.userGo(1);
    win.flush();
    expect(win.history.length).toBe(3);
  });

  it('a guard under a layer is removed without touching history; its entry says so once it is on top again', () => {
    const { win, stack } = setup();
    const notice = vi.fn();
    stack.setGuard(true, notice);
    stack.push('layer', 'settings', { onBack: vi.fn() });
    stack.setGuard(false);
    win.flush();
    expect(win.history.goCalls).toEqual([]);
    win.history.userGo(-1);
    win.flush();
    expect((win.history.state as { k?: string }).k).not.toBe('guard');
    win.history.userGo(-1);
    win.flush();
    expect(notice).not.toHaveBeenCalled();
  });

  it('a guard removed under a layer that the UI then closes: the entry it lands on stops saying guard', () => {
    const { win, stack } = setup();
    stack.setGuard(true, vi.fn());
    const confirm = stack.push('layer', 'resign-confirm', { onBack: vi.fn() });
    // The game ends while the confirm is open; the confirm closes itself
    stack.setGuard(false);
    confirm.closedByUi();
    win.flush();
    expect(win.history.index).toBe(2);
    expect((win.history.state as { k?: string }).k).toBe('filler');
    expect(stack.settled()).toBe(true);
  });

  it('a tab replaces the guard (leaving the start screen removes it)', () => {
    const { win, stack } = setup();
    stack.setGuard(true, vi.fn());
    stack.replaceTop('screen', 'tab', { url: '#games', onBack: vi.fn() });
    expect(stack.hasGuard()).toBe(false);
    expect(win.history.length).toBe(3);
    expect(win.history.url).toBe('https://app.test/#games');
  });
});

describe('back stack: stale entries', () => {
  it('forward onto an entry of a closed layer is skipped silently', () => {
    const { win, stack } = setup();
    const close = vi.fn();
    const a = stack.push('layer', 'settings', { onBack: close });
    a.closedByUi();
    win.flush();
    win.history.userGo(1);
    win.flush();
    expect(close).not.toHaveBeenCalled();
    expect(win.history.index).toBe(1);
    expect(stack.depth()).toBe(0);
    expect(win.history.goCalls).toEqual([-1, -1]);
  });

  it('an entry from an earlier load of the page is skipped past, out of the app', () => {
    const win = new FakeWindow(1);
    // The earlier load: its start and one layer
    const old = new BackStack(win, { session: 'old', watchdogMs: WATCHDOG_MS });
    old.start();
    old.push('layer', 'settings', { onBack: vi.fn() });
    old.stop();
    // Reloaded on the layer's entry
    const stack = new BackStack(win, { session: 'new', watchdogMs: WATCHDOG_MS });
    stack.start();
    win.history.userGo(-1);
    win.flush();
    expect(win.history.left).toBe(true);
  });

  it('a popstate closes the top layer only: a layer under it that the entry still names stays open', () => {
    const { win, stack } = setup();
    const closeA = vi.fn();
    const closeB = vi.fn();
    stack.push('layer', 'a', { onBack: closeA });
    stack.push('layer', 'b', { onBack: closeB });
    win.history.userGo(-1);
    win.flush();
    expect(closeB).toHaveBeenCalledTimes(1);
    expect(closeA).not.toHaveBeenCalled();
    expect(stack.keys()).toEqual(['a#1']);
  });
});

describe('back stack: closes and opens are serialized (the close race)', () => {
  it('close then open in the same tick: the new layer gets its entry after the pop, and stays open', () => {
    const { win, stack } = setup();
    const lengthBefore = win.history.length;
    const closeA = vi.fn();
    const closeB = vi.fn();
    const a = stack.push('layer', 'settings', { onBack: closeA });
    a.closedByUi();
    stack.push('layer', 'menu', { onBack: closeB });
    // The push waits for the pop's popstate
    expect(win.history.pushCalls).toBe(1);
    win.flush();
    expect(win.history.pushCalls).toBe(2);
    expect(closeA).not.toHaveBeenCalled();
    expect(closeB).not.toHaveBeenCalled();
    expect(stack.keys()).toEqual(['menu#1']);
    expect(entryKeys(win)).toEqual(['menu#1']);
    expect(win.history.length).toBe(lengthBefore + 1);
    // Back closes the menu; one more back leaves
    win.history.userGo(-1);
    win.flush();
    expect(closeB).toHaveBeenCalledTimes(1);
    win.history.userGo(-1);
    win.flush();
    expect(win.history.left).toBe(true);
  });

  it('close, close, open: one pop of two, then the push', () => {
    const { win, stack } = setup();
    const a = stack.push('layer', 'sheet', { onBack: vi.fn() });
    const b = stack.push('layer', 'confirm', { onBack: vi.fn() });
    b.closedByUi();
    a.closedByUi();
    const closeC = vi.fn();
    stack.push('layer', 'menu', { onBack: closeC });
    win.flush();
    expect(win.history.goCalls).toEqual([-1, -1]);
    expect(win.history.index).toBe(2);
    expect(entryKeys(win)).toEqual(['menu#1']);
    expect(win.history.length).toBe(3);
    expect(closeC).not.toHaveBeenCalled();
    win.history.userGo(-1);
    win.flush();
    expect(closeC).toHaveBeenCalledTimes(1);
    expect(win.history.index).toBe(1);
  });

  it('the same layer closed and reopened in one tick: the reopened one (a new generation) stays open', () => {
    const { win, stack } = setup();
    const close1 = vi.fn();
    const close2 = vi.fn();
    const first = stack.push('layer', 'tip', { onBack: close1 });
    first.closedByUi();
    const second = stack.push('layer', 'tip', { onBack: close2 });
    win.flush();
    expect(first.key).not.toBe(second.key);
    expect(second.isOpen()).toBe(true);
    expect(close1).not.toHaveBeenCalled();
    expect(close2).not.toHaveBeenCalled();
    expect(entryKeys(win)).toEqual([second.key]);
  });

  it('an open and its close both while a pop is pending leave no entry at all', () => {
    const { win, stack } = setup();
    const a = stack.push('layer', 'sheet', { onBack: vi.fn() });
    a.closedByUi();
    const b = stack.push('layer', 'menu', { onBack: vi.fn() });
    b.closedByUi();
    win.flush();
    expect(win.history.pushCalls).toBe(1);
    expect(win.history.index).toBe(1);
    expect(stack.depth()).toBe(0);
    expect(stack.settled()).toBe(true);
  });

  it('a popstate that never arrives: the watchdog lets the queue go on', () => {
    const { win, stack } = setup();
    const a = stack.push('layer', 'sheet', { onBack: vi.fn() });
    win.history.ignoreGo = true;
    a.closedByUi();
    const closeB = vi.fn();
    stack.push('layer', 'menu', { onBack: closeB });
    win.flush();
    expect(win.history.pushCalls).toBe(1);
    win.advance(WATCHDOG_MS - 1);
    expect(win.history.pushCalls).toBe(1);
    win.advance(1);
    expect(win.history.pushCalls).toBe(2);
    expect(stack.settled()).toBe(true);
    expect(entryKeys(win)).toEqual(['menu#1']);
    // The sheet's entry is still in the history under the menu: back closes the menu, then skips that stale entry
    win.history.ignoreGo = false;
    win.history.userGo(-1);
    win.flush();
    expect(closeB).toHaveBeenCalledTimes(1);
    expect(win.history.index).toBe(1);
  });

  it('a popstate that was only slow when the watchdog looked: the move is seen in history.state and taken as done', () => {
    const { win, stack } = setup();
    const a = stack.push('layer', 'sheet', { onBack: vi.fn() });
    win.history.ignoreGo = true;
    a.closedByUi();
    // The browser moved, but its popstate was lost
    win.history.index = 1;
    win.advance(WATCHDOG_MS);
    expect(stack.settled()).toBe(true);
    const closeB = vi.fn();
    stack.push('layer', 'menu', { onBack: closeB });
    expect(win.history.index).toBe(2);
    expect(win.history.length).toBe(3);
  });
});
