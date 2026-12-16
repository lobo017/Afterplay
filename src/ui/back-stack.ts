/**
 * The phone's back gesture (audit round 2, item 3). The app keeps one history entry for each thing back should close or
 * leave, above the entry it opened on (its start):
 * - a screen: a tab other than the start screen (tabs are flat: moving between them replaces the entry), or a
 *   sub-screen on top of its tab (a game opened into Review, a Train session);
 * - a layer: an open overlay (a sheet, a menu, a confirm, the promotion picker), with the page's URL unchanged;
 * - the guard: on the start screen while a game runs, so the first back says the game is saved instead of leaving.
 *
 * Back sends `popstate`; the entry it lands on names (in `keys`) every level that is still open, so the levels above it
 * are closed, top first, each by its own `onBack`. A close from the UI (an X, Escape, a backdrop) marks its level closed
 * at once and pops its own entry with `history.go()`; that `popstate` is consumed by the pop and closes nothing else.
 *
 * `history.go()` answers later, in its own `popstate`, so every history step goes through one queue: while a pop is on
 * its way, later pushes and replaces wait for its `popstate` (or for a watchdog, if a browser never sends it). An overlay
 * opened in that time shows at once; only its entry waits, so it never lands on the entry about to be popped. Each level
 * has an id and a generation (`key`, "settings#3"), so an entry left from an older opening never closes a newer one, and
 * an entry the app no longer knows (forward onto a closed overlay, an earlier load of the page) is skipped silently.
 *
 * The path and query of the URL never change; screens carry their hash (`#games`), layers and the guard keep the URL.
 * Pure: it sees only the window it is given (tests/unit/back-stack.test.ts drives it with a fake history).
 */

export type LevelKind = 'screen' | 'layer' | 'guard' | 'filler';

export interface BackStackHistory {
  readonly state: unknown;
  /** Set to 'manual': the app puts each screen's scroll back itself (a browser would restore it after the app's own). */
  scrollRestoration?: 'auto' | 'manual';
  pushState(data: unknown, unused: string, url?: string | null): void;
  replaceState(data: unknown, unused: string, url?: string | null): void;
  go(delta?: number): void;
}

/** The part of `window` the stack uses. */
export interface BackStackWindow {
  readonly history: BackStackHistory;
  readonly location: { readonly href: string };
  addEventListener(type: 'popstate', listener: (e: { state: unknown }) => void): void;
  removeEventListener(type: 'popstate', listener: (e: { state: unknown }) => void): void;
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface LevelOptions {
  /** The URL of the level's entry (a screen's `#hash`); absent: the URL stays as it is. */
  url?: string;
  /** Back closed this level: close the overlay, or go back to the screen under it. */
  onBack: () => void;
  /** The level was dropped by a move to another tab (`popTo`): an overlay closes; a screen does nothing. */
  onDrop?: () => void;
}

export interface LevelHandle {
  /** The level's id and generation, as its entry names it. */
  readonly key: string;
  isOpen(): boolean;
  /** The UI closed it (X, Escape, backdrop, its own button): its entry is popped. Does nothing once it is closed. */
  closedByUi(): void;
}

/** What each of the app's entries holds in `history.state`. */
interface EntryState {
  wc: 1;
  /** This load of the page (entries of an earlier load are skipped). */
  s: string;
  /** The levels open on this entry, bottom first. */
  keys: string[];
  /** The kind of the top level (the start entry: 'base'), for tests and diagnostics. */
  k: LevelKind | 'base';
}

interface Level {
  key: string;
  kind: LevelKind;
  url: string | null;
  onBack: () => void;
  onDrop: (() => void) | undefined;
  open: boolean;
  /** The history entry this level owns (a replace hands the entry to the next level). */
  entry: number;
}

type Op = { t: 'push' | 'replace'; entry: number; state: EntryState; url: string | null } | { t: 'go'; delta: number };

/**
 * A pop on its way. `link`: the URL of a #link the browser followed before the pop landed; the pop then lands away
 * from it (where depends on the browser), so the link is taken in once the pop is done, as a new entry.
 */
interface Pending {
  timer: unknown;
  link: string | null;
}

/**
 * The app's answer to a #link the browser followed (a typed or set `#hash`): the screen is shown, and the options are
 * those of the link's level (back from it returns to where the app was); null leaves the link alone.
 */
export type LinkHandler = (url: string) => LevelOptions | null;

/**
 * How long a pop waits for its `popstate` before the queue goes on. A popstate that comes after this would be taken
 * for the user's own back, which is worse than a short wait, so it is generous: overlays show at once anyway, and only
 * their history entries wait.
 */
const DEFAULT_WATCHDOG_MS = 750;

export function isBackStackState(state: unknown): boolean {
  if (typeof state !== 'object' || state === null) return false;
  const s = state as Partial<EntryState>;
  return s.wc === 1 && typeof s.s === 'string' && Array.isArray(s.keys);
}

const INERT: LevelHandle = { key: '', isOpen: () => false, closedByUi: () => undefined };

export class BackStack {
  private readonly levels: Level[] = [];
  private readonly queue: Op[] = [];
  private readonly generations = new Map<string, number>();
  private readonly session: string;
  private readonly watchdogMs: number;
  private nextEntry = 1;
  /** A pop on its way, and its watchdog. */
  private pending: Pending | null = null;
  private linkHandler: LinkHandler | null = null;
  private started = false;
  private baseUrl: string | null = null;

  constructor(
    private readonly win: BackStackWindow,
    options: { session?: string; watchdogMs?: number } = {},
  ) {
    this.session = options.session ?? Math.random().toString(36).slice(2, 10);
    this.watchdogMs = options.watchdogMs ?? DEFAULT_WATCHDOG_MS;
  }

  /** Marks the entry the app opened on as its start (the URL is kept) and starts listening. */
  public start(): void {
    if (this.started) return;
    this.started = true;
    if (this.win.history.scrollRestoration !== undefined) this.win.history.scrollRestoration = 'manual';
    this.win.history.replaceState(this.stateFor(0), '');
    this.win.addEventListener('popstate', this.handlePopState);
  }

  public stop(): void {
    this.started = false;
    this.win.removeEventListener('popstate', this.handlePopState);
    if (this.pending) this.win.clearTimeout(this.pending.timer);
    this.pending = null;
    this.queue.length = 0;
  }

  /** Levels open above the start. */
  public depth(): number {
    return this.levels.length;
  }

  public keys(): string[] {
    return this.levels.map((l) => l.key);
  }

  public kinds(): LevelKind[] {
    return this.levels.map((l) => l.kind);
  }

  public levelKind(index: number): LevelKind | null {
    return this.levels[index]?.kind ?? null;
  }

  /** No history step of the app's own is waiting or on its way. */
  public settled(): boolean {
    return this.pending === null && this.queue.length === 0;
  }

  public hasGuard(): boolean {
    return this.levels.some((l) => l.kind === 'guard');
  }

  /** A new level on top, with its own entry. */
  public push(kind: 'screen' | 'layer', id: string, options: LevelOptions): LevelHandle {
    const level = this.makeLevel(kind, id, options, this.nextEntry++);
    this.levels.push(level);
    this.enqueue({ t: 'push', entry: level.entry, state: this.stateFor(this.levels.length), url: level.url });
    return this.handleFor(level);
  }

  /** The top level gives its entry to a new one (a tab after a tab, a tab in place of the guard). */
  public replaceTop(kind: 'screen' | 'layer', id: string, options: LevelOptions): LevelHandle {
    const top = this.levels[this.levels.length - 1];
    if (!top) return this.push(kind, id, options);
    top.open = false;
    const level = this.makeLevel(kind, id, options, top.entry);
    this.levels[this.levels.length - 1] = level;
    this.enqueue({ t: 'replace', entry: level.entry, state: this.stateFor(this.levels.length), url: level.url });
    return this.handleFor(level);
  }

  /**
   * Keeps the `depth` lowest levels and pops the rest in one step (a tab tapped in the bar). Each dropped level's
   * `onDrop` runs (an overlay closes); none of their `onBack` does, since the app has already moved.
   */
  public popTo(depth: number): void {
    const dropped: Level[] = [];
    while (this.levels.length > Math.max(0, depth)) {
      dropped.push(this.levels[this.levels.length - 1]!);
      this.removeTop();
    }
    this.drain();
    for (const level of dropped) level.onDrop?.();
  }

  /**
   * The guard on (`onBack` shows the notice): one entry over the start screen while a game runs. Off: it becomes a
   * filler, its entry replaced with the screen's state, so nothing navigates; a filler closes nothing when back passes
   * it, and the next guard or tab takes its entry.
   */
  public setGuard(on: boolean, onBack: () => void = () => undefined): void {
    const index = this.levels.findIndex((l) => l.kind === 'guard' || (on && l.kind === 'filler'));
    if (on) {
      const found = this.levels[index];
      if (found?.kind === 'guard') return;
      if (found && index === this.levels.length - 1) {
        found.open = false;
        const level = this.makeLevel('guard', 'guard', { onBack }, found.entry);
        this.levels[index] = level;
        this.enqueue({ t: 'replace', entry: level.entry, state: this.stateFor(this.levels.length), url: null });
        return;
      }
      const level = this.makeLevel('guard', 'guard', { onBack }, this.nextEntry++);
      this.levels.push(level);
      this.enqueue({ t: 'push', entry: level.entry, state: this.stateFor(this.levels.length), url: null });
      return;
    }
    const guard = this.levels[index];
    if (!guard || guard.kind !== 'guard') return;
    guard.kind = 'filler';
    guard.onBack = () => undefined;
    // On top, its entry says so now; under a layer, once back lands on it (handlePopState)
    if (index === this.levels.length - 1) {
      this.enqueue({ t: 'replace', entry: guard.entry, state: this.stateFor(this.levels.length), url: null });
    }
  }

  /**
   * Who answers a #link the browser followed (`popstate` with no state of the app's: a typed or set `#hash`). The link
   * becomes a screen level (id 'link') on top, so back from it returns to where the app was.
   */
  public onLink(handler: LinkHandler): void {
    this.linkHandler = handler;
  }

  /** A new URL for the start entry (a skipped Story drops `#story`), applied while nothing is open above it. */
  public setBaseUrl(url: string): void {
    this.baseUrl = url;
    if (this.levels.length === 0) this.enqueue({ t: 'replace', entry: 0, state: this.stateFor(0), url });
  }

  // --- internals ---------------------------------------------------------------------------------------------------

  private makeLevel(kind: LevelKind, id: string, options: LevelOptions, entry: number): Level {
    const gen = (this.generations.get(id) ?? 0) + 1;
    this.generations.set(id, gen);
    return {
      key: `${id}#${gen}`,
      kind,
      url: options.url ?? null,
      onBack: options.onBack,
      onDrop: options.onDrop,
      open: true,
      entry,
    };
  }

  private handleFor(level: Level): LevelHandle {
    return {
      key: level.key,
      isOpen: () => level.open,
      closedByUi: () => this.closeByUi(level),
    };
  }

  private stateFor(depth: number): EntryState {
    const keys = this.levels.slice(0, depth).map((l) => l.key);
    const top = depth > 0 ? this.levels[depth - 1] : undefined;
    return { wc: 1, s: this.session, keys, k: top ? top.kind : 'base' };
  }

  /** A close from the UI: the level and any above it (closed with it) go, and their entries are popped. */
  private closeByUi(level: Level): void {
    if (!level.open) return;
    const index = this.levels.indexOf(level);
    if (index < 0) return;
    const above = this.levels.slice(index + 1);
    while (this.levels.length > index) this.removeTop();
    this.drain();
    for (const l of above.reverse()) l.onDrop?.();
  }

  /**
   * Takes the top level off and queues the pop of its entry (or drops its push if that has not happened yet). The
   * caller drains the queue, so levels taken off together are popped in one step.
   */
  private removeTop(): void {
    const level = this.levels.pop();
    if (!level) return;
    level.open = false;
    // Steps still queued that only touched this level's entry are dropped; a push dropped means no entry to pop
    for (;;) {
      const last = this.queue[this.queue.length - 1];
      if (!last || last.t === 'go' || last.entry !== level.entry) break;
      this.queue.pop();
      if (last.t === 'push') return;
    }
    const last = this.queue[this.queue.length - 1];
    if (last && last.t === 'go') last.delta -= 1;
    else this.queue.push({ t: 'go', delta: -1 });
  }

  private enqueue(op: Op): void {
    this.queue.push(op);
    this.drain();
  }

  /** Runs queued steps until one is a pop: the rest wait for its popstate. */
  private drain(): void {
    if (!this.started) return;
    while (!this.pending && this.queue.length > 0) {
      const op = this.queue.shift()!;
      if (op.t === 'go') {
        if (op.delta === 0) continue;
        this.pending = { timer: this.win.setTimeout(this.handleWatchdog, this.watchdogMs), link: null };
        this.win.history.go(op.delta);
      } else if (op.t === 'push') {
        this.win.history.pushState(op.state, '', op.url ?? undefined);
      } else {
        const url = op.entry === 0 ? (this.baseUrl ?? undefined) : (op.url ?? undefined);
        this.win.history.replaceState(op.state, '', url);
      }
    }
  }

  private readonly handleWatchdog = (): void => {
    if (!this.pending) return;
    // The move happened but its popstate was lost, or the browser dropped go(): either way the queue goes on. An entry
    // left behind is skipped when back reaches it (its keys name levels that are no longer open).
    const { link } = this.pending;
    this.pending = null;
    if (link !== null) this.takeLink(link, true);
    this.drain();
  };

  private readonly handlePopState = (e: { state: unknown }): void => {
    if (!isBackStackState(e.state)) {
      // An entry the app did not make: a #link the browser followed. While the app's own pop is on its way, the link
      // waits for it (that pop lands away from the link's entry); otherwise the link takes the entry the browser made.
      if (this.pending) this.pending.link = this.win.location.href;
      else this.takeLink(null, false);
      return;
    }
    if (this.pending) {
      // The app's own pop: consumed here, it closes nothing
      const { link } = this.pending;
      this.win.clearTimeout(this.pending.timer);
      this.pending = null;
      if (link !== null) this.takeLink(link, true);
      else this.refreshLanded(e.state);
      this.drain();
      return;
    }
    const landed = e.state as EntryState;
    if (landed.s !== this.session) {
      // An entry from an earlier load of the page: past it, and past that load's start
      this.skip(-(landed.keys.length + 1));
      return;
    }
    let common = 0;
    while (
      common < this.levels.length &&
      common < landed.keys.length &&
      this.levels[common]!.key === landed.keys[common]
    ) {
      common++;
    }
    // Back: each level above the entry closes, top first (a level is closed only while it is still open, and only by
    // the entry that names the levels under it)
    const closing = this.levels.splice(common);
    for (const level of closing.reverse()) {
      if (!level.open) continue;
      level.open = false;
      level.onBack();
    }
    if (landed.keys.length > common) {
      // Forward onto an entry of a closed level, or an entry left behind: back to where the app is, silently
      this.skip(common - landed.keys.length);
      return;
    }
    this.refreshLanded(landed);
    this.drain();
  };

  /**
   * The entry the browser landed on, brought up to date before any step still queued: a guard that went while a layer
   * covered it says so once its entry is the current one again.
   */
  private refreshLanded(state: unknown): void {
    if (!isBackStackState(state)) return;
    const landed = state as EntryState;
    const depth = landed.keys.length;
    const level = this.levels[depth - 1];
    if (landed.s !== this.session || !level || landed.k === level.kind) return;
    if (landed.keys.some((key, i) => this.levels[i]?.key !== key)) return;
    this.queue.unshift({ t: 'replace', entry: level.entry, state: this.stateFor(depth), url: null });
  }

  /**
   * A #link as a screen level on top: on the entry the browser made for it (`push` false), or, when the app's pop moved
   * off that entry, on a new one with the link's URL (it also drops the entries the browser left forward).
   */
  private takeLink(url: string | null, push: boolean): void {
    const options = this.linkHandler?.(url ?? this.win.location.href);
    if (!options) return;
    const level = this.makeLevel('screen', 'link', options, this.nextEntry++);
    this.levels.push(level);
    const state = this.stateFor(this.levels.length);
    if (push) this.queue.push({ t: 'push', entry: level.entry, state, url });
    else this.enqueue({ t: 'replace', entry: level.entry, state, url: null });
  }

  private skip(delta: number): void {
    const last = this.queue[this.queue.length - 1];
    if (last && last.t === 'go') last.delta += delta;
    else this.queue.push({ t: 'go', delta });
    this.drain();
  }
}

// --- the app's one stack -------------------------------------------------------------------------------------------

let active: BackStack | null = null;

/** Starts the app's back stack on this window (once, when the app mounts). */
export function initBackStack(win: BackStackWindow): BackStack {
  active?.stop();
  active = new BackStack(win);
  active.start();
  return active;
}

export function activeBackStack(): BackStack | null {
  return active;
}

/**
 * An overlay opens: its entry (back closes it with `close`). With no stack started (unit tests), nothing happens. A
 * move to another tab drops the entry and leaves the overlay as it is (as before the back stack: a menu or tooltip
 * has closed on the tap already, and a confirm or an editor left open is still there on return).
 */
export function openLayer(id: string, close: () => void, stack: BackStack | null = active): LevelHandle {
  return stack ? stack.push('layer', id, { onBack: close }) : INERT;
}

/**
 * One overlay's place on the stack, for code that shows and hides it in several places: `sync(open)` wherever its
 * visibility may have changed. Only a change acts: a hidden overlay that shows pushes one entry (so this is called
 * from the input handler that opens it), a shown one that hides pops it, and repeated calls do nothing. When back
 * closes it, `close` runs and the `sync(false)` it leads to does nothing more.
 */
export class LayerSlot {
  private handle: LevelHandle | null = null;
  private shown = false;

  constructor(
    private readonly id: string,
    private readonly close: () => void,
    private readonly stack: () => BackStack | null = activeBackStack,
  ) {}

  public sync(open: boolean): void {
    if (open === this.shown) return;
    this.shown = open;
    if (open) {
      this.handle = openLayer(this.id, this.closeFromStack, this.stack());
      return;
    }
    const handle = this.handle;
    this.handle = null;
    handle?.closedByUi();
  }

  /** Its entry is on the stack (false once back closed it, or a tab dropped it). */
  public isOpen(): boolean {
    return this.handle?.isOpen() ?? false;
  }

  private readonly closeFromStack = (): void => {
    this.shown = false;
    this.handle = null;
    this.close();
  };
}

declare global {
  interface Window {
    /** The back stack, for tests: open levels and whether a history step of the app's own is still on its way. */
    __wizardChessBack?: { keys: () => string[]; kinds: () => LevelKind[]; settled: () => boolean };
  }
}
