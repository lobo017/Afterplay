import { GameTree, type GameTermination } from '../core/game-tree';
import { writePgn } from '../core/pgn';
import { hintComment } from '../review/hints';
import { announce } from './announcer';
import {
  DEFAULT_POSITION,
  RulesAdapter,
  type Color,
  type ExecutedMove,
  type MoveInput,
  type PieceSymbol,
  type Square,
} from '../core/rules';
import {
  BOT_STYLE_PRESETS,
  BOT_TIERS,
  ChessBot,
  clampBotRating,
  computeBotThinkTimeMs,
  getTierForRating,
  type BotStyleId,
} from '../engine/bot';
import { EngineCancelledError, EngineClient, type EngineAnalysisResult } from '../engine/engine-client';
import { BotSelectionClient } from '../engine/bot-selection-client';
import { decisionEvaluation } from '../engine/bot-profile';
import { formatScore, type UciScore } from '../engine/uci-parser';
import { CathedralAudio } from '../render/audio';
import { BoardRenderer } from '../render/board-renderer';
import { StatusChip } from './components/status-chip';
import { getPieceSvgMarkup } from '../render/piece-sets';
import {
  ChessClock,
  TIME_CONTROL_PRESETS,
  botClassOfTimeControl,
  type ClockSnapshot,
  type TimeControlPresetId,
} from './clock';
import type { DevOverlayController } from './dev-overlay';
import { AppSettingsStore, MAX_PREMOVES_LIMIT, type AppSettings, type NewGameOptions } from './app-settings';
import {
  ProfileStore,
  awaitBotBooks,
  botsByRating,
  namedBotForRating,
  resolveBotForClass,
  scheduleIdle,
  warmBotBooks,
  type BookTextLoader,
} from '../preset/profile';
import type { CustomBot } from '../preset/preset';
import { icon } from './components/icons';
import { Menu } from './components/menu';
import { Tabs, tabListHtml, tabPanelAttrs } from './components/tabs';
import { bindChoiceGroups, chipsHtml, segmentedHtml, setChoice, switchRowHtml } from './components/controls';
import { tapWordLower } from './pointer-words';
import { phoneLayoutQuery, scrollPageToTopOnPhone } from './phone-layout';
import { clearLiveGame, saveEndedGame, saveLiveGame, type LiveGameRecord } from './live-game';
import { LayerSlot } from './back-stack';

export interface HintUsageRecord {
  ply: number;
  moveNumber: number;
  color: Color;
  fen: string;
  suggestedUci: string;
  suggestedSan: string;
  evalCp: number;
  timestamp: string;
}

export interface CapturedAndMaterialSummary {
  /** Black pieces captured by White, sorted high-to-low value. */
  capturedByWhite: PieceSymbol[];
  /** White pieces captured by Black, sorted high-to-low value. */
  capturedByBlack: PieceSymbol[];
  /** Net material advantage in pawns (positive = White ahead, negative = Black ahead). */
  netAdvantageWhite: number;
}

/** The class a Time chip makes, as the New game card's line names it for a bot with classes. */
const CLASS_LABELS = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid' } as const;

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_SORT_ORDER: Record<PieceSymbol, number> = {
  q: 1,
  r: 2,
  b: 3,
  n: 4,
  p: 5,
  k: 6,
};

/**
 * Computes captured piece trays and net material advantage strictly from executed move history
 * (including promotions), preventing Legacy Bug #5 where promoted pawns were miscounted as captured.
 */
export function computeCapturedAndMaterial(executedMoves: ExecutedMove[]): CapturedAndMaterialSummary {
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let netAdvantageWhite = 0;

  for (const move of executedMoves) {
    if (move.captured) {
      const capVal = PIECE_VALUES[move.captured] ?? 0;
      if (move.color === 'w') {
        capturedByWhite.push(move.captured);
        netAdvantageWhite += capVal;
      } else {
        capturedByBlack.push(move.captured);
        netAdvantageWhite -= capVal;
      }
    }

    if (move.promotion) {
      const promoGain = (PIECE_VALUES[move.promotion] ?? 0) - PIECE_VALUES.p;
      if (move.color === 'w') {
        netAdvantageWhite += promoGain;
      } else {
        netAdvantageWhite -= promoGain;
      }
    }
  }

  capturedByWhite.sort((a, b) => PIECE_SORT_ORDER[a] - PIECE_SORT_ORDER[b]);
  capturedByBlack.sort((a, b) => PIECE_SORT_ORDER[a] - PIECE_SORT_ORDER[b]);

  return {
    capturedByWhite,
    capturedByBlack,
    netAdvantageWhite,
  };
}

interface PlySnapshot {
  executedMove: ExecutedMove;
  whiteClockMs: number;
  blackClockMs: number;
  evalText: string;
  evalWhiteCp: number;
}

export interface PlayControllerOptions {
  container: HTMLElement;
  engine: EngineClient;
  /** Separate engine instance for bot moves so the bot never reuses full-strength analysis state. */
  botEngine?: EngineClient;
  /** Worker-backed bot move selection; created (and owned) here when not given. */
  botSelection?: BotSelectionClient;
  devOverlay?: DevOverlayController;
  /** Shared synthesizer, so the app builds only one AudioContext. */
  audio?: CathedralAudio;
  initialBotRating?: number;
  initialBotStyle?: BotStyleId;
  initialTimeControl?: TimeControlPresetId;
  maxHintsPerGame?: number;
  botMoveDelayMs?: number;
  botMinDelayMs?: number;
  botMaxDelayMs?: number;
  maxPremoves?: number;
  /** App settings: board, input, sound and the new-game choices (a private store if absent). */
  settings?: AppSettingsStore;
  /** My name and title, and the bots with names of their own (an empty profile if absent). */
  profile?: ProfileStore;
  /** Reads the text of a book a preset brought, by name (the database). Absent: bots with such books play without. */
  bookLoader?: BookTextLoader;
  /** ⋯ › Analyze this position: open the game in Review. */
  onAnalyzeGame?: () => void;
  /** Game over › Review this game. */
  onReviewGame?: () => void;
  /** A game ended (mate, draw, resignation or flag): its PGN, for the game library. */
  onGameFinished?: (game: FinishedPlayGame) => void;
  /**
   * The player's own input has just made the game run: the move that starts it (or ends a pause), the Resume tap, or
   * Play when the bot moves first. Called from inside that input's handler, before it returns, and from nowhere else
   * (not from a restore, a timer or a state change), so the app can push its back guard with the gesture.
   */
  onUserStartsRunning?: () => void;
  /** The game may have stopped running: it ended, paused, was taken back to its start, or a new one replaced it. */
  onRunningStops?: () => void;
  /**
   * Where the game in progress is kept between visits (live-game.ts; the app passes localStorage). Absent: nothing is
   * kept, and nothing is restored.
   */
  liveGameStorage?: Storage | null;
}

/** The bot of the game on the board: kept with the game, so a change of the profile's bots does not rename it. */
interface GameBot {
  name: string;
  /** The profile's named bot, resolved to the game's class (its books), or null. */
  named: CustomBot | null;
}

export interface FinishedPlayGame {
  /** When the game started (ms since the epoch). */
  startedAt: number;
  pgn: string;
  playerColor: Color;
}

export const DEFAULT_MAX_PREMOVES = 10;

/**
 * Phase 3 Play Mode Controller.
 * Coordinates the 2D board, clocks, Web Audio synth, capture particles, Stockfish bot,
 * takebacks, draw offers, resign, limited hints, and optional infinite background analysis.
 */
/** Writes text only when it differs: setting the same text still replaces the text node and dirties layout. */
function setTextIfChanged(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export class PlayController {
  private readonly container: HTMLElement;
  private readonly engine: EngineClient;
  private readonly botEngine: EngineClient;
  private readonly ownsBotEngine: boolean;
  private readonly audio: CathedralAudio;
  private readonly clock: ChessClock;
  private readonly bot: ChessBot;
  private readonly botSelection: BotSelectionClient;
  private readonly ownsBotSelection: boolean;
  private board!: BoardRenderer;
  private readonly settings: AppSettingsStore;
  private readonly unsubscribeSettings: () => void;
  private readonly profile: ProfileStore;
  private readonly unsubscribeProfile: () => void;
  private readonly onAnalyzeGame: (() => void) | undefined;
  private readonly onReviewGame: (() => void) | undefined;
  private menu!: Menu;
  private panelEl!: HTMLElement;
  private flipBtnEl!: HTMLButtonElement;
  /** The side panel: the New game card, or the game. */
  private panelView: 'setup' | 'game' = 'setup';
  /** The New game card was opened from the menu, so moves don't switch the panel away. */
  private setupOpenedByUser = false;
  /** Where the game waiting for "End it and play" starts (Review's position), if not the start. */
  private pendingStartOptions: { fen?: string; playerColor?: Color } | undefined;

  private adapter: RulesAdapter;
  private gameTree: GameTree;
  private readonly plyHistory: PlySnapshot[] = [];
  private readonly hintsLog: HintUsageRecord[] = [];

  private playerColor: Color = 'w';
  private playerColorChoice: Color | 'random' = 'w';
  /** The board waits for a game and the card's side is Random: the bars name no side and the board is not flipped. */
  private sideUndecided = false;
  private botRating: number;
  private botStyle: BotStyleId;
  private readonly bookLoader: BookTextLoader | undefined;
  private timeControlId: TimeControlPresetId;
  private allowTakebacks = true;
  private maxHintsPerGame: number;
  private hintsRemaining: number;
  private botMinDelayMs: number;
  private botMaxDelayMs: number;
  private lastBotThinkTimeMs = 0;
  /** Whether the bot's last move came from its opening book (no engine ran for it). */
  private lastBotMoveFromBook = false;
  private maxPremoves: number;

  private gameOver = false;
  /** The ⋯ menu's Resign asks first: its confirm is open in place of the action row. */
  private resignConfirmOpen = false;
  private gameStartedAt = Date.now();
  private readonly onGameFinished: ((game: FinishedPlayGame) => void) | undefined;
  private readonly onUserStartsRunning: (() => void) | undefined;
  private readonly onRunningStops: (() => void) | undefined;
  /**
   * History entries while they are open (ui/back-stack.ts): back on the resign confirm or on "End your current game?"
   * means Keep playing, and back on the New game card over a running game means Back to game.
   */
  private readonly resignLayer = new LayerSlot('resign-confirm', () => this.closeResignConfirm());
  private readonly endGameLayer = new LayerSlot('new-game-confirm', () => this.showPanelView('game'));
  private readonly setupLayer = new LayerSlot('new-game-setup', () => this.showPanelView('game'));
  private gameResult: GameTermination = '*';
  private gameStatusText = 'White to move';
  private isBotThinking = false;
  private gameGeneration = 0;
  private botAbortController: AbortController | null = null;

  private infiniteAnalysisEnabled = false;
  private infiniteAbortController: AbortController | null = null;
  private latestEvalWhiteCp = 0;
  private latestEvalText = '+0.00';
  private pendingEvalRafId: number | null = null;

  // Cached DOM references
  private topPlayerNameEl!: HTMLElement;
  private bottomPlayerNameEl!: HTMLElement;
  private topPlayerTitleEl!: HTMLElement;
  private bottomPlayerTitleEl!: HTMLElement;
  private customBotsEl!: HTMLElement;
  private topClockEl!: HTMLElement;
  private bottomClockEl!: HTMLElement;
  private topCapturedEl!: HTMLElement;
  private bottomCapturedEl!: HTMLElement;
  private statusBannerEl!: HTMLElement;
  private evalBadgeEl!: HTMLElement;
  private moveListEl!: HTMLElement;
  /** What the move list shows, move by move: a new move only adds to it (no rebuild of the whole list). */
  private renderedMoveSans: string[] = [];
  private moveSpans: HTMLElement[] = [];
  private moveListScrollQueued = false;
  /** The last tray markup written, so an update that changes nothing writes nothing. */
  private topTrayHtml = '';
  private bottomTrayHtml = '';
  private hintBtnEl!: HTMLButtonElement;
  private takebackBtnEl!: HTMLButtonElement;
  private hintsLogEl!: HTMLElement;
  private resignConfirmEl!: HTMLElement;
  /** The game's action rows (actions, resign confirm, game over), in page order: on a phone they follow my player bar. */
  private actionRowEls: HTMLElement[] = [];
  /** "Thinking… · Cancel N" in the status header while premoves are queued (a touch screen's way to cancel them). */
  private premoveChip!: StatusChip;
  private premoveCount = 0;
  /** "Paused · Resume": a restored game, or a timed game paused while the page was hidden. */
  private pausedChip!: StatusChip;

  /** Where the game in progress is kept (null: not kept). */
  private readonly liveStorage: Storage | null;
  /**
   * The clocks stand still until my move or Resume: the game was restored and not yet resumed, or it is a timed game
   * that paused while the page was hidden. A paused game is saved, so it does not hold back an update.
   */
  private paused = false;
  /** The last save of the game in progress was refused (quota, private mode): it then still counts as running. */
  private lastSaveFailed = false;
  /** Something changed since the last save. */
  private liveDirty = false;
  private liveSaveTimer: ReturnType<typeof setTimeout> | null = null;
  /** The bot of the game on the board (null while the board waits for a game: the card's choices show). */
  private gameBot: GameBot | null = null;

  constructor(options: PlayControllerOptions) {
    this.container = options.container;
    this.engine = options.engine;
    this.settings = options.settings ?? new AppSettingsStore();
    this.profile = options.profile ?? new ProfileStore(null);
    this.bookLoader = options.bookLoader;
    this.onAnalyzeGame = options.onAnalyzeGame;
    this.onReviewGame = options.onReviewGame;
    this.onGameFinished = options.onGameFinished;
    this.onUserStartsRunning = options.onUserStartsRunning;
    this.onRunningStops = options.onRunningStops;
    this.liveStorage = options.liveGameStorage ?? null;
    if (options.botEngine) {
      this.botEngine = options.botEngine;
      this.ownsBotEngine = false;
    } else {
      this.botEngine = new EngineClient({
        variant: 'single-threaded',
        hashMb: 16,
      });
      this.ownsBotEngine = true;
    }

    const ng = this.settings.get().newGame;
    this.playerColorChoice = ng.color;
    this.allowTakebacks = ng.takebacks;
    this.botRating = clampBotRating(options.initialBotRating ?? ng.botRating);
    this.botStyle = options.initialBotStyle ?? ng.botStyle;
    this.timeControlId = options.initialTimeControl ?? ng.timeControlId;
    this.maxHintsPerGame = options.maxHintsPerGame ?? 3;
    this.hintsRemaining = this.maxHintsPerGame;

    if (typeof options.botMoveDelayMs === 'number') {
      this.botMinDelayMs = Math.max(0, options.botMoveDelayMs);
      this.botMaxDelayMs = Math.max(0, options.botMoveDelayMs);
    } else {
      this.botMinDelayMs = Math.max(0, options.botMinDelayMs ?? ng.minThinkMs);
      this.botMaxDelayMs = Math.max(this.botMinDelayMs, options.botMaxDelayMs ?? ng.maxThinkMs);
    }

    this.maxPremoves = Math.max(
      1,
      Math.min(MAX_PREMOVES_LIMIT, Math.floor(options.maxPremoves ?? this.settings.get().maxPremoves)),
    );

    this.adapter = new RulesAdapter();
    this.gameTree = new GameTree();
    this.audio = options.audio ?? new CathedralAudio({ enabled: true, volume: 0.75 });
    // The bot's move selection runs in a worker so it never blocks the board
    if (options.botSelection) {
      this.botSelection = options.botSelection;
      this.ownsBotSelection = false;
    } else {
      this.botSelection = new BotSelectionClient();
      this.ownsBotSelection = true;
    }
    this.bot = new ChessBot(this.botEngine, {
      rating: this.botRating,
      style: this.botStyle,
      selectMove: (request, rng) => this.botSelection.select(request, rng),
    });

    this.clock = new ChessClock({
      config: TIME_CONTROL_PRESETS[this.timeControlId],
      onTick: (snap) => this.renderClockSnapshot(snap),
      onFlag: (flaggedColor) => this.handleClockFlag(flaggedColor),
    });

    this.mountLayout();
    this.infiniteAnalysisEnabled = this.settings.get().playLiveEval;
    this.renderEvalBadge();
    this.unsubscribeSettings = this.settings.subscribe((next, prev) => this.applySettings(next, prev));
    this.unsubscribeProfile = this.profile.subscribe(() => {
      this.alignBotRatingToTimeClass();
      this.renderCustomBots();
      this.renderNewGameCard();
      this.updatePlayerBars();
    });
    this.updateAllHud();
    // A freshly opened board shows the card's choices (a caller that passes its own bot or time control keeps them)
    if (
      options.initialBotRating === undefined &&
      options.initialBotStyle === undefined &&
      options.initialTimeControl === undefined
    ) {
      // A saved rating of another class of the same bot (an older backup, a rating set elsewhere) follows the chip
      this.alignBotRatingToTimeClass();
      this.previewPendingChoices();
    }
  }

  private mountLayout(): void {
    const s = this.settings.get();
    const ng = s.newGame;
    const tierChoices = Object.values(BOT_TIERS);

    this.container.innerHTML = `
      <div class="wc-play-layout" data-testid="play-layout">
        <!-- Board column: opponent strip, board, my strip -->
        <div class="wc-board-column">
          <div class="wc-player-bar wc-player-bar-top" data-testid="player-bar-top">
            <div class="wc-player-info">
              <span class="wc-player-avatar" data-testid="top-player-avatar">${icon('bot')}</span>
              <div class="wc-player-text">
                <div class="wc-player-name-row">
                  <span class="wc-player-title" data-testid="top-player-title" hidden></span>
                  <div class="wc-player-name" data-testid="top-player-name"></div>
                </div>
                <div class="wc-captured-tray" data-testid="top-captured-tray" aria-label="Top player captured pieces"></div>
              </div>
            </div>
            <div class="wc-clock-box" data-testid="top-clock">5:00</div>
          </div>

          <div class="wc-board-mount" data-testid="board-mount"></div>

          <div class="wc-player-bar wc-player-bar-bottom" data-testid="player-bar-bottom">
            <div class="wc-player-info">
              <span class="wc-player-avatar wc-player-avatar-you" data-testid="bottom-player-avatar">${icon('person')}</span>
              <div class="wc-player-text">
                <div class="wc-player-name-row">
                  <span class="wc-player-title" data-testid="bottom-player-title" hidden></span>
                  <div class="wc-player-name" data-testid="bottom-player-name"></div>
                </div>
                <div class="wc-captured-tray" data-testid="bottom-captured-tray" aria-label="Bottom player captured pieces"></div>
              </div>
            </div>
            <div class="wc-clock-box wc-clock-active" data-testid="bottom-clock">5:00</div>
          </div>
        </div>

        <!-- Side panel: the New game card, or the game in progress -->
        <aside class="wc-panel wc-play-panel" data-testid="play-panel" data-view="setup" aria-label="Game">
          <div class="wc-panel-inner">
            <section class="wc-play-view" data-testid="new-game-card" data-view="setup" aria-labelledby="new-game-title">
              <div class="wc-panel-body wc-newgame">
                <div class="wc-panel-head">
                  <h2 class="wc-panel-title" id="new-game-title">New game</h2>
                  <button type="button" class="wc-btn wc-btn-ghost wc-btn-sm wc-btn-inline" data-testid="btn-back-to-game" hidden>Back to game${icon('next')}</button>
                </div>

                <div class="wc-field-block">
                  <div class="wc-label-row">
                    <span class="wc-label" id="new-game-opponent">Opponent</span>
                    <span class="wc-label-value" data-testid="bot-rating-label"></span>
                  </div>
                  <div class="wc-custom-bots" role="group" aria-label="Named opponents" data-testid="custom-bots" hidden></div>
                  <input type="range" class="wc-range" min="400" max="2400" step="50" value="${ng.botRating}" data-testid="slider-bot-rating" aria-labelledby="new-game-opponent" />
                  <div class="wc-tier-ticks" role="group" aria-label="Bot level">
                    ${tierChoices
                      .map(
                        (t) =>
                          `<button type="button" class="wc-tier-tick" data-rating="${t.defaultRating}" data-tier="${t.id}" data-testid="bot-tier-${t.id}" title="${t.label} · ${t.defaultRating}">${t.label}</button>`,
                      )
                      .join('')}
                  </div>
                  ${segmentedHtml(
                    'style',
                    'bot-style',
                    Object.values(BOT_STYLE_PRESETS).map((p) => ({ value: p.id, label: p.label })),
                    ng.botStyle,
                    'Bot style',
                  )}
                </div>

                <div class="wc-field-block">
                  <span class="wc-label">Time</span>
                  ${chipsHtml(
                    'time',
                    'time-control',
                    Object.values(TIME_CONTROL_PRESETS).map((tc) => {
                      const [main, sub] = tc.label.split(' · ');
                      return tc.id === 'unlimited'
                        ? { value: tc.id, label: '∞', sub: 'Unlimited', title: tc.label }
                        : { value: tc.id, label: (main ?? tc.id).replace(/ /g, ''), sub: sub ?? '', title: tc.label };
                    }),
                    ng.timeControlId,
                    'Time control',
                  )}
                </div>

                <div class="wc-field-block">
                  <span class="wc-label">Play as</span>
                  ${segmentedHtml(
                    'color',
                    'play-as',
                    [
                      { value: 'w', label: 'White' },
                      { value: 'random', label: 'Random' },
                      { value: 'b', label: 'Black' },
                    ],
                    ng.color,
                    'Play as',
                  )}
                </div>

                <details class="wc-disclosure" data-testid="new-game-more">
                  <summary>More options <span class="wc-disclosure-hint">think time, takebacks</span>${icon('caret')}</summary>
                  <div class="wc-disclosure-body">
                    <div class="wc-think-grid">
                      <label class="wc-field">
                        <span class="wc-field-label">Bot thinks at least (s)</span>
                        <input type="number" min="0" max="10" step="0.1" value="${(ng.minThinkMs / 1000).toFixed(1)}" class="wc-select" data-testid="input-bot-min-delay" />
                      </label>
                      <label class="wc-field">
                        <span class="wc-field-label">At most (s)</span>
                        <input type="number" min="0.1" max="15" step="0.1" value="${(ng.maxThinkMs / 1000).toFixed(1)}" class="wc-select" data-testid="input-bot-max-delay" />
                      </label>
                    </div>
                    <p class="wc-setting-hint wc-setting-hint-block" data-testid="think-hint">In a timed game the bot also paces itself by its clock, so it can answer sooner than this minimum.</p>
                    ${switchRowHtml('toggle-takebacks', 'Allow takebacks', ng.takebacks)}
                  </div>
                </details>
              </div>
              <div class="wc-panel-foot wc-panel-foot-stack">
                <div class="wc-confirm-end" data-testid="new-game-confirm" role="alertdialog" aria-label="End your current game?" hidden>
                  <span>This ends the game in progress.</span>
                  <div class="wc-confirm-end-actions">
                    <button type="button" class="wc-btn wc-btn-secondary" data-testid="btn-new-game-keep">Keep playing</button>
                    <button type="button" class="wc-btn wc-btn-danger" data-testid="btn-new-game-end">End it and play</button>
                  </div>
                </div>
                <button type="button" class="wc-btn wc-btn-primary wc-btn-lg wc-btn-block" data-testid="btn-new-game">${icon('play')}Play</button>
              </div>
            </section>

            <section class="wc-play-view" data-testid="game-view" data-view="game" hidden>
              <div class="wc-status-header">
                <div class="wc-status-banner" data-testid="game-status-banner" role="status" aria-live="polite">White to move</div>
                <div class="wc-eval-pill" data-testid="live-eval-score" title="Evaluation (White's point of view)">+0.00</div>
              </div>
              ${tabListHtml(
                'play',
                [
                  { id: 'moves', label: 'Moves' },
                  { id: 'analysis', label: 'Analysis' },
                ],
                'moves',
                'Game',
              )}
              <div class="wc-panel-body">
                <div class="wc-tab-panel wc-moves-panel" ${tabPanelAttrs('play', 'moves', 'moves')}>
                  <div class="wc-panel-section-title wc-panel-section-title-end">
                    <span class="wc-hints-log-badge" data-testid="hints-used-badge">0 hints used</span>
                  </div>
                  <div class="wc-move-list" data-testid="move-history-list" role="log" aria-label="Move history"></div>
                </div>
                <div class="wc-tab-panel" ${tabPanelAttrs('play', 'analysis', 'moves')}>
                  ${switchRowHtml(
                    'toggle-infinite-analysis',
                    'Live evaluation',
                    s.playLiveEval,
                    'The app scores your position while it is your move; the score shows at the top.',
                  )}
                  <p class="wc-panel-note">For a full analysis with engine lines, use ⋯ › Analyze this position.</p>
                </div>
              </div>
              <div class="wc-panel-foot wc-action-bar" data-testid="play-actions">
                <button type="button" class="wc-btn wc-btn-secondary wc-btn-action" data-testid="btn-hint">${icon('hint')}<span class="wc-btn-text">Hint (${this.hintsRemaining})</span></button>
                <button type="button" class="wc-btn wc-btn-secondary wc-btn-action" data-testid="btn-takeback">${icon('undo')}<span class="wc-btn-text">Takeback</span></button>
                <button type="button" class="wc-btn wc-btn-secondary wc-btn-icon" data-testid="btn-flip-board" title="Flip board (F)" aria-label="Flip board">${icon('flip')}</button>
              </div>
              <div class="wc-panel-foot wc-confirm-end wc-confirm-bar" data-testid="resign-confirm" role="alertdialog" aria-label="Resign this game?" hidden>
                <span class="wc-confirm-bar-text">Resign this game?</span>
                <div class="wc-confirm-end-actions">
                  <button type="button" class="wc-btn wc-btn-secondary" data-testid="btn-resign-keep">Keep playing</button>
                  <button type="button" class="wc-btn wc-btn-danger" data-testid="btn-resign-confirm">Resign</button>
                </div>
              </div>
              <div class="wc-panel-foot wc-action-bar" data-testid="game-over-actions" hidden>
                <button type="button" class="wc-btn wc-btn-primary wc-btn-lg wc-grow" data-testid="btn-review-game">${icon('review')}Review this game</button>
                <button type="button" class="wc-btn wc-btn-secondary wc-btn-lg" data-testid="btn-game-over-new">New game</button>
              </div>
            </section>
          </div>
        </aside>
      </div>
    `;

    const boardMount = this.container.querySelector('[data-testid="board-mount"]') as HTMLElement;

    this.premoveChip = new StatusChip({
      testId: 'premove-chip',
      buttonTestId: 'btn-premove-cancel',
      buttonText: 'Cancel',
      onAction: () => this.board.clearPremoves(),
    });
    this.container.querySelector('[data-testid="game-status-banner"]')!.after(this.premoveChip.el);
    // In the banner's place (the banner stays a live region): beside it, "Game restored · your move" would be cut
    this.pausedChip = new StatusChip({
      testId: 'paused-chip',
      buttonTestId: 'btn-resume-game',
      buttonText: 'Resume',
      buttonLabel: 'Resume the game',
      onAction: () => {
        this.resumeGame();
        if (this.isGameRunning()) this.onUserStartsRunning?.();
      },
    });
    this.pausedChip.setText('Paused');
    this.pausedChip.setPlacement('replace');
    this.premoveChip.el.after(this.pausedChip.el);

    this.board = new BoardRenderer(boardMount, {
      flipped: false,
      interactiveColor: this.playerColor,
      enablePremoves: true,
      maxPremoves: this.maxPremoves,
      autoQueen: s.autoQueen,
      confirmMove: s.confirmMove,
      captureEffects: s.captureEffects,
      boardTheme: s.boardTheme,
      pieceSet: s.pieceSet,
      onMove: (move, wasDragged) => {
        this.handleUserMove(move, wasDragged);
      },
      onSelectSquare: () => {
        this.audio.playSelect();
      },
      onPremovesChange: (count) => {
        this.premoveCount = count;
        this.renderPremoveChip();
      },
    });

    const q = <T extends HTMLElement>(id: string) => this.container.querySelector(`[data-testid="${id}"]`) as T;
    this.topPlayerNameEl = q('top-player-name');
    this.bottomPlayerNameEl = q('bottom-player-name');
    this.topPlayerTitleEl = q('top-player-title');
    this.bottomPlayerTitleEl = q('bottom-player-title');
    this.customBotsEl = q('custom-bots');
    this.topClockEl = q('top-clock');
    this.bottomClockEl = q('bottom-clock');
    this.topCapturedEl = q('top-captured-tray');
    this.bottomCapturedEl = q('bottom-captured-tray');
    this.statusBannerEl = q('game-status-banner');
    this.evalBadgeEl = q('live-eval-score');
    this.moveListEl = q('move-history-list');
    this.hintBtnEl = q('btn-hint');
    this.takebackBtnEl = q('btn-takeback');
    this.hintsLogEl = q('hints-used-badge');
    this.resignConfirmEl = q('resign-confirm');
    this.panelEl = q('play-panel');

    this.menu = new Menu(
      q('play-actions'),
      [
        {
          id: 'draw',
          label: 'Offer draw',
          testId: 'btn-offer-draw',
          icon: 'handshake',
          onSelect: () => void this.offerDraw(),
        },
        {
          id: 'analyze',
          label: 'Analyze this position',
          testId: 'btn-analyze-game',
          icon: 'review',
          onSelect: () => this.onAnalyzeGame?.(),
        },
        {
          id: 'new',
          label: 'New game…',
          testId: 'menu-new-game',
          icon: 'plus',
          onSelect: () => this.showPanelView('setup', true),
        },
        {
          id: 'resign',
          label: 'Resign',
          testId: 'btn-resign',
          icon: 'flag',
          danger: true,
          separatorBefore: true,
          onSelect: () => this.requestResign(),
        },
      ],
      { testId: 'play-menu', label: 'More game actions' },
    );

    this.actionRowEls = [q('play-actions'), this.resignConfirmEl, q('game-over-actions')];
    this.bindUiControls();
    this.renderCustomBots();
    this.renderNewGameCard();
    this.placeActionRows();
    phoneLayoutQuery()?.addEventListener('change', () => this.placeActionRows());
  }

  /**
   * On a phone the game's action rows sit right after my player bar, above the Moves / Analysis tabs, so they are on
   * screen with the board; wider, at the panel's foot. The nodes move (not CSS `order`), so Tab follows the screen.
   * Focus inside a moved row stays where it was.
   */
  private placeActionRows(): void {
    const phone = phoneLayoutQuery()?.matches ?? false;
    const anchor = phone
      ? this.container.querySelector<HTMLElement>('[data-testid="player-bar-bottom"]')
      : this.container.querySelector<HTMLElement>('[data-testid="game-view"] > .wc-panel-body');
    if (!anchor || anchor.nextElementSibling === this.actionRowEls[0]) return;
    const focused = this.actionRowEls.find((el) => el.contains(document.activeElement))
      ? (document.activeElement as HTMLElement)
      : null;
    anchor.after(...this.actionRowEls);
    if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }

  /** Which view the side panel shows. `byUser`: opened from the menu, so moves don't leave it. */
  private showPanelView(view: 'setup' | 'game', byUser = false): void {
    this.panelView = view;
    this.setupOpenedByUser = view === 'setup' && byUser;
    this.panelEl.setAttribute('data-view', view);
    for (const el of this.panelEl.querySelectorAll<HTMLElement>('.wc-play-view')) {
      el.hidden = el.dataset.view !== view;
    }
    this.hideEndGameConfirm();
    this.setupLayer.sync(view === 'setup' && this.isGameInProgress());
    this.renderNewGameCard();
  }

  public getPanelView(): 'setup' | 'game' {
    return this.panelView;
  }

  /** A move has been played and the game isn't over. */
  public isGameInProgress(): boolean {
    return this.plyHistory.length > 0 && !this.gameOver;
  }

  /**
   * A game in progress whose clocks may be running: what an update must not reload under. A paused game (restored and
   * not yet resumed, or paused on a hidden page) is saved and does not count, unless its last save failed.
   */
  public isGameRunning(): boolean {
    return this.isGameInProgress() && (!this.paused || this.lastSaveFailed);
  }

  /** The game waits for my move or Resume ("Paused · Resume"). */
  public isPaused(): boolean {
    return this.paused;
  }

  /** Shows the pending new-game choices on the card, and whether a game is waiting behind it. */
  private renderNewGameCard(): void {
    const ng = this.settings.get().newGame;
    const q = (id: string) => this.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const slider = q('slider-bot-rating') as HTMLInputElement | null;
    if (slider && Number(slider.value) !== ng.botRating) slider.value = String(ng.botRating);
    const tier = getTierForRating(ng.botRating);
    const label = q('bot-rating-label');
    const styleLabel = BOT_STYLE_PRESETS[ng.botStyle].label;
    if (label) label.textContent = `${ng.botRating} Elo (${tier}) · ${styleLabel}`;
    for (const el of this.container.querySelectorAll<HTMLElement>('.wc-tier-tick')) {
      el.setAttribute('aria-pressed', String(el.dataset.tier === tier));
    }
    const named = namedBotForRating(this.profile.get(), ng.botRating, ng.botStyle);
    if (label && named) {
      // A bot with classes says which class the Time chip makes it play: "Blitz · Solid · 1425 Elo". It leaves the bot's
      // name out (the pressed chip below names it), so the line is short enough to stay on one line at phone widths in
      // the common fonts. A longer line wraps at some widths for one class and not for another (the "Blitz" line is
      // about 11 px shorter), and the card below would jump by a line when a Time chip is tapped. The number and "Elo"
      // are joined by a no-break space there, so "Elo" never wraps alone. The line of a bot without classes is
      // unchanged: "Your level · Solid · 1450 Elo".
      if (named.classes) {
        label.textContent = `${CLASS_LABELS[botClassOfTimeControl(ng.timeControlId)]} · ${styleLabel} · ${ng.botRating}\u00a0Elo`;
      } else {
        label.textContent = `${named.name} · ${styleLabel} · ${ng.botRating} Elo`;
      }
    }
    for (const el of this.customBotsEl.querySelectorAll<HTMLElement>('.wc-custom-bot')) {
      // The bot stays highlighted when only the style changes
      const chosen = named !== null && el.dataset.rating === String(named.rating) && el.dataset.style === named.style;
      el.setAttribute('aria-pressed', String(chosen));
    }
    setChoice(this.container.querySelector('[data-seg="style"]'), ng.botStyle);
    setChoice(this.container.querySelector('[data-seg="time"]'), ng.timeControlId);
    setChoice(this.container.querySelector('[data-seg="color"]'), ng.color);
    const minInput = q('input-bot-min-delay') as HTMLInputElement | null;
    const maxInput = q('input-bot-max-delay') as HTMLInputElement | null;
    if (minInput && document.activeElement !== minInput) minInput.value = (ng.minThinkMs / 1000).toFixed(1);
    if (maxInput && document.activeElement !== maxInput) maxInput.value = (ng.maxThinkMs / 1000).toFixed(1);
    const takebacks = q('toggle-takebacks') as HTMLInputElement | null;
    if (takebacks) takebacks.checked = ng.takebacks;
    const back = q('btn-back-to-game');
    if (back) back.hidden = !this.isGameInProgress();
  }

  /**
   * The profile's named bots as buttons above the rating slider: one tap sets that bot's rating and style. A bot with
   * classes shows the rating of the class the Time chip makes and a tap sets that rating. The buttons are in order of
   * those ratings, so a Time chip tap can move such a bot's button among the others (display only: the selected bot,
   * the saved rating and the test ids, which are the bot's place in the profile's list, do not change).
   */
  private renderCustomBots(): void {
    const bots = this.profile.get().bots;
    const timeClass = botClassOfTimeControl(this.settings.get().newGame.timeControlId);
    this.customBotsEl.replaceChildren();
    this.customBotsEl.hidden = bots.length === 0;
    // Lowest rating first, by each bot's rating in the Time chip's class. The test id keeps the bot's place in the
    // profile's list, so ids do not move with the sort.
    botsByRating(bots, timeClass).forEach(({ bot, index: i }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wc-custom-bot';
      button.dataset.rating = String(bot.rating);
      button.dataset.style = bot.style;
      button.setAttribute('data-testid', `custom-bot-${i}`);
      button.setAttribute('aria-pressed', 'false');
      const name = document.createElement('span');
      name.className = 'wc-custom-bot-name';
      name.textContent = bot.name;
      const rating = document.createElement('span');
      rating.className = 'wc-custom-bot-rating';
      rating.textContent = String(resolveBotForClass(bot, timeClass).rating);
      button.append(name, rating);
      button.addEventListener('click', () => {
        const chipClass = botClassOfTimeControl(this.settings.get().newGame.timeControlId);
        this.settings.set({ newGame: { botRating: resolveBotForClass(bot, chipClass).rating, botStyle: bot.style } });
      });
      this.customBotsEl.appendChild(button);
    });
  }

  /**
   * The bot for this rating, style and time control from the profile: its own name if the profile names this rating
   * and style (otherwise "Stockfish <tier>"), and the named bot resolved to the class of the time control, so its books
   * are that class's (null when no named bot has this rating).
   */
  private profileBot(): GameBot {
    const named = namedBotForRating(this.profile.get(), this.botRating, this.botStyle);
    return named
      ? { name: named.name, named: resolveBotForClass(named, botClassOfTimeControl(this.timeControlId)) }
      : { name: `Stockfish ${getTierForRating(this.botRating)}`, named: null };
  }

  /** The bot's name: the game's own while a game is on the board, otherwise the profile's for the card's choice. */
  private botName(): string {
    return (this.gameBot ?? this.profileBot()).name;
  }

  /** The named bot as it plays this game (its books), or null. */
  private namedBotForGame(): CustomBot | null {
    return (this.gameBot ?? this.profileBot()).named;
  }

  /**
   * What the card's choices become when the Time chip is `timeControlId`: the chip alone, plus the rating of that class
   * when the chosen bot has classes. One patch, so the bot and the clock change together in one settings change.
   */
  private timeChoicePatch(timeControlId: TimeControlPresetId): {
    timeControlId: TimeControlPresetId;
    botRating?: number;
  } {
    const ng = this.settings.get().newGame;
    const named = namedBotForRating(this.profile.get(), ng.botRating, ng.botStyle);
    if (!named?.classes) return { timeControlId };
    const rating = resolveBotForClass(named, botClassOfTimeControl(timeControlId)).rating;
    return rating === ng.botRating ? { timeControlId } : { timeControlId, botRating: rating };
  }

  /**
   * Sets the card's rating to the chip's class rating when it is another class of the same bot (a restored saved rating,
   * a profile that arrived after the choice). Called where a choice is read or the profile changes, never from the
   * settings listener, so it cannot start a change loop: once aligned, the next call changes nothing.
   */
  private alignBotRatingToTimeClass(): void {
    const { timeControlId } = this.settings.get().newGame;
    const patch = this.timeChoicePatch(timeControlId);
    if (patch.botRating !== undefined) this.settings.set({ newGame: { botRating: patch.botRating } });
  }

  /** The opponent as the player bars show it: the bot's name and its style, "Warm-up Bot · Solid". */
  private botLabel(): string {
    return `${this.botName()} · ${BOT_STYLE_PRESETS[this.botStyle].label}`;
  }

  /**
   * Takes the New game card's choices for the board that is waiting at the start position (after a preset changed
   * them): the bot, the time control and the think times, as a freshly opened app would have them. A game with a
   * move played is left alone.
   */
  public adoptPendingChoices(): void {
    this.previewPendingChoices();
  }

  /**
   * Shows the card's choices on the board that waits at the start position, live: the opponent's name, style and rating,
   * both clocks (the base time), my side and the board's direction (Random: no side named, board not flipped). A game
   * with a move played, one that is over, and a bot that is thinking are left alone.
   */
  private previewPendingChoices(): void {
    if (this.plyHistory.length > 0 || this.gameOver || this.isBotThinking) return;
    if (this.clock.getSnapshot().activeColor !== null) return;
    const ng = this.settings.get().newGame;
    this.gameBot = null;
    this.applyNewGameOptions(ng);
    // A position sent here from Review brings its own side
    if (!this.pendingStartOptions?.playerColor) {
      this.sideUndecided = ng.color === 'random';
      this.playerColor = ng.color === 'random' ? 'w' : ng.color;
      this.board.setInteractiveColor(this.playerColor);
      this.board.setFlipped(this.playerColor === 'b');
    }
    this.clock.reset(TIME_CONTROL_PRESETS[this.timeControlId]);
    this.updateAllHud();
  }

  private hideEndGameConfirm(): void {
    const confirm = this.container.querySelector<HTMLElement>('[data-testid="new-game-confirm"]');
    const play = this.container.querySelector<HTMLElement>('[data-testid="btn-new-game"]');
    if (confirm) confirm.hidden = true;
    if (play) play.hidden = false;
    this.endGameLayer.sync(false);
  }

  /**
   * Starts a new game (the card's choices, optionally from `options`' position and colour).
   * With a game in progress it asks first, on the New game card: nothing ends without a yes.
   */
  public requestNewGame(options?: { fen?: string; playerColor?: Color }): void {
    this.pendingStartOptions = options;
    if (!this.isGameInProgress()) {
      this.startNewGame(options);
      return;
    }
    this.showPanelView('setup', true);
    const confirm = this.container.querySelector<HTMLElement>('[data-testid="new-game-confirm"]');
    const play = this.container.querySelector<HTMLElement>('[data-testid="btn-new-game"]');
    if (confirm) confirm.hidden = false;
    if (play) play.hidden = true;
    this.endGameLayer.sync(true);
    this.container.querySelector<HTMLElement>('[data-testid="btn-new-game-keep"]')?.focus();
  }

  /** After Play (or "End it and play"): a game that has just started with the bot to move runs from this tap. */
  private noteStartedByUser(): void {
    const started = this.panelView === 'game' && !this.gameOver && this.plyHistory.length === 0;
    if (started && this.adapter.turn() !== this.playerColor) this.onUserStartsRunning?.();
  }

  private bindUiControls(): void {
    const q = <T extends HTMLElement>(id: string) => this.container.querySelector(`[data-testid="${id}"]`) as T;

    // New game card: every change only updates the pending choices
    q<HTMLButtonElement>('btn-new-game').addEventListener('click', () => {
      this.requestNewGame();
      this.noteStartedByUser();
    });
    q<HTMLButtonElement>('btn-new-game-keep').addEventListener('click', () => this.showPanelView('game'));
    q<HTMLButtonElement>('btn-new-game-end').addEventListener('click', () => {
      this.startNewGame(this.pendingStartOptions);
      this.noteStartedByUser();
    });
    q<HTMLButtonElement>('btn-back-to-game').addEventListener('click', () => this.showPanelView('game'));

    // The resign confirm: Keep playing or Escape closes it, Resign ends the game
    q<HTMLButtonElement>('btn-resign-keep').addEventListener('click', () => this.closeResignConfirm());
    q<HTMLButtonElement>('btn-resign-confirm').addEventListener('click', () => {
      this.resign();
      // Safari does not focus a tapped button (focus has left the confirm by now), so the move is made here too
      q<HTMLButtonElement>('btn-review-game').focus({ preventScroll: true });
    });
    this.resignConfirmEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      // Only this closes: the board's Escape (premoves, selection) is not for this key press
      e.preventDefault();
      e.stopPropagation();
      this.closeResignConfirm();
    });

    const slider = q<HTMLInputElement>('slider-bot-rating');
    slider.addEventListener('input', () => {
      this.settings.set({ newGame: { botRating: Number(slider.value) } });
    });
    for (const tick of this.container.querySelectorAll<HTMLButtonElement>('.wc-tier-tick')) {
      tick.addEventListener('click', () => {
        this.settings.set({ newGame: { botRating: Number(tick.dataset.rating) } });
      });
    }
    bindChoiceGroups(q('new-game-card'), (name, value) => {
      if (name === 'style') this.settings.set({ newGame: { botStyle: value as BotStyleId } });
      else if (name === 'time') this.settings.set({ newGame: this.timeChoicePatch(value as TimeControlPresetId) });
      else if (name === 'color') this.settings.set({ newGame: { color: value as Color | 'random' } });
    });
    const minInput = q<HTMLInputElement>('input-bot-min-delay');
    const maxInput = q<HTMLInputElement>('input-bot-max-delay');
    const syncThink = () => {
      const minSec = Number(minInput.value);
      const maxSec = Number(maxInput.value);
      const minMs = Number.isFinite(minSec) ? Math.max(0, Math.round(minSec * 1000)) : 500;
      const maxMs = Number.isFinite(maxSec) ? Math.max(minMs, Math.round(maxSec * 1000)) : Math.max(minMs, 3000);
      this.settings.set({ newGame: { minThinkMs: minMs, maxThinkMs: maxMs } });
    };
    minInput.addEventListener('change', syncThink);
    maxInput.addEventListener('change', syncThink);
    const takebacks = q<HTMLInputElement>('toggle-takebacks');
    takebacks.addEventListener('change', () => {
      this.settings.set({ newGame: { takebacks: takebacks.checked } });
    });

    // In game
    new Tabs(q('game-view'));
    this.flipBtnEl = q<HTMLButtonElement>('btn-flip-board');
    this.flipBtnEl.addEventListener('click', () => {
      this.board.setFlipped(!this.board.isFlipped());
      this.updatePlayerBars();
    });
    this.hintBtnEl.addEventListener('click', () => {
      void this.requestHint();
    });
    this.takebackBtnEl.addEventListener('click', () => {
      this.takeback();
    });
    const liveEval = q<HTMLInputElement>('toggle-infinite-analysis');
    liveEval.addEventListener('change', () => {
      this.setInfiniteAnalysis(liveEval.checked);
    });

    // Game over
    q<HTMLButtonElement>('btn-review-game').addEventListener('click', () => this.onReviewGame?.());
    q<HTMLButtonElement>('btn-game-over-new').addEventListener('click', () => this.showPanelView('setup', true));
  }

  /** Board, input and sound settings that apply to this board at once. */
  private applySettings(next: AppSettings, prev: AppSettings): void {
    if (next.boardTheme !== prev.boardTheme) this.board.setBoardTheme(next.boardTheme);
    if (next.pieceSet !== prev.pieceSet) {
      this.board.setPieceSet(next.pieceSet);
      this.updateCapturedTrays();
    }
    if (next.autoQueen !== prev.autoQueen) this.board.setAutoQueen(next.autoQueen);
    if (next.confirmMove !== prev.confirmMove) this.board.setConfirmMove(next.confirmMove);
    if (next.captureEffects !== prev.captureEffects) this.board.setCaptureEffectsEnabled(next.captureEffects);
    if (next.maxPremoves !== this.maxPremoves) {
      this.maxPremoves = next.maxPremoves;
      this.board.setMaxPremoves(next.maxPremoves);
    }
    if (next.playLiveEval !== this.infiniteAnalysisEnabled) this.setInfiniteAnalysis(next.playLiveEval);
    if (next.newGame !== prev.newGame) {
      // A bot with classes shows the rating of the class the Time chip makes
      if (next.newGame.timeControlId !== prev.newGame.timeControlId && this.profile.get().bots.some((b) => b.classes))
        this.renderCustomBots();
      this.renderNewGameCard();
      this.previewPendingChoices();
    }
  }

  /** Copies the pending new-game choices into the game about to start. */
  private applyNewGameOptions(ng: NewGameOptions): void {
    this.playerColorChoice = ng.color;
    this.timeControlId = ng.timeControlId;
    this.botRating = clampBotRating(ng.botRating);
    this.bot.setRating(this.botRating);
    this.botStyle = ng.botStyle;
    this.bot.setStyle(this.botStyle);
    this.botMinDelayMs = ng.minThinkMs;
    this.botMaxDelayMs = Math.max(ng.minThinkMs, ng.maxThinkMs);
    this.allowTakebacks = ng.takebacks;
  }

  public setMaxPremoves(max: number): void {
    const value = Number.isFinite(max)
      ? Math.max(1, Math.min(MAX_PREMOVES_LIMIT, Math.floor(max)))
      : DEFAULT_MAX_PREMOVES;
    this.maxPremoves = value;
    this.board.setMaxPremoves(value);
    if (this.settings.get().maxPremoves !== value) this.settings.set({ maxPremoves: value });
  }

  public getMaxPremoves(): number {
    return this.maxPremoves;
  }

  /** Sets the bot's rating now (and as the next game's choice). */
  public setBotRating(rating: number): void {
    this.botRating = clampBotRating(rating);
    this.bot.setRating(this.botRating);
    // The game's bot is the one at the new rating
    if (this.gameBot) this.gameBot = this.profileBot();
    this.settings.set({ newGame: { botRating: this.botRating } });
    this.updatePlayerBars();
  }

  public setBotMoveDelayMs(delayMs: number): void {
    const clamped = Math.max(0, Math.round(delayMs));
    this.setBotDelayRangeMs(clamped, clamped);
  }

  /** Sets the bot's think time now (and as the next game's choice). */
  public setBotDelayRangeMs(minMs: number, maxMs: number): void {
    this.botMinDelayMs = Math.max(0, Math.round(minMs));
    this.botMaxDelayMs = Math.max(this.botMinDelayMs, Math.round(maxMs));
    this.settings.set({ newGame: { minThinkMs: this.botMinDelayMs, maxThinkMs: this.botMaxDelayMs } });
  }

  public getBotDelayRangeMs(): { minMs: number; maxMs: number } {
    return {
      minMs: this.botMinDelayMs,
      maxMs: this.botMaxDelayMs,
    };
  }

  public getLastBotThinkTimeMs(): number {
    return this.lastBotThinkTimeMs;
  }

  /** The bot's last move this game came from its opening book (false before its first move). */
  public wasLastBotMoveFromBook(): boolean {
    return this.lastBotMoveFromBook;
  }

  private cancelInFlightBotSearch(): void {
    this.gameGeneration++;
    if (this.botAbortController) {
      this.botAbortController.abort();
      this.botAbortController = null;
    }
    this.isBotThinking = false;
  }

  private cancelInfiniteAnalysis(): void {
    if (this.infiniteAbortController) {
      this.infiniteAbortController.abort();
      this.infiniteAbortController = null;
    }
  }

  public setInfiniteAnalysis(enabled: boolean): void {
    this.infiniteAnalysisEnabled = enabled;
    if (this.settings.get().playLiveEval !== enabled) this.settings.set({ playLiveEval: enabled });
    const toggle = this.container.querySelector('[data-testid="toggle-infinite-analysis"]') as HTMLInputElement | null;
    if (toggle && toggle.checked !== enabled) {
      toggle.checked = enabled;
    }
    this.renderEvalBadge();

    if (!enabled) {
      this.cancelInfiniteAnalysis();
      return;
    }
    this.restartInfiniteAnalysisIfEnabled();
  }

  private restartInfiniteAnalysisIfEnabled(): void {
    this.cancelInfiniteAnalysis();
    if (!this.infiniteAnalysisEnabled || this.gameOver || this.adapter.turn() !== this.playerColor) {
      return;
    }

    const ac = new AbortController();
    this.infiniteAbortController = ac;
    const currentFen = this.adapter.fen();

    void this.engine
      .analyze({
        fen: currentFen,
        infinite: true,
        multipv: 3,
        useCache: false,
        priority: 'background',
        signal: ac.signal,
        onInfo: (snapshot: EngineAnalysisResult) => {
          if (ac.signal.aborted) return;
          const topLine = snapshot.lines[0];
          if (topLine) {
            this.scheduleLiveEvalUpdate(topLine.scoreWhite, topLine.evalCp);
          }
        },
      })
      .catch((err: unknown) => {
        if (err instanceof EngineCancelledError) return;
      });
  }

  private scheduleLiveEvalUpdate(scoreWhite: UciScore, evalCp: number): void {
    this.latestEvalWhiteCp = evalCp;
    const nextText = formatScore(scoreWhite);
    if (nextText === this.latestEvalText) return;
    this.latestEvalText = nextText;
    if (this.pendingEvalRafId !== null) return;
    this.pendingEvalRafId = requestAnimationFrame(() => {
      this.pendingEvalRafId = null;
      this.renderEvalBadge();
    });
  }

  private setEvalImmediate(text: string, whiteCp: number): void {
    this.latestEvalText = text;
    this.latestEvalWhiteCp = whiteCp;
    if (this.pendingEvalRafId !== null) {
      cancelAnimationFrame(this.pendingEvalRafId);
      this.pendingEvalRafId = null;
    }
    this.renderEvalBadge();
  }

  /**
   * The eval pill. With Live evaluation off it shows "–": the score kept in `latestEvalText` is then the bot's own search
   * score (takeback and the draw-offer rule use it), not something to show the player.
   */
  private renderEvalBadge(): void {
    const on = this.infiniteAnalysisEnabled;
    const text = on ? this.latestEvalText : '–';
    const title = on ? "Evaluation (White's point of view)" : 'Live evaluation is off';
    if (this.evalBadgeEl.textContent !== text) this.evalBadgeEl.textContent = text;
    if (this.evalBadgeEl.title !== title) this.evalBadgeEl.title = title;
  }

  /**
   * Starts a new game with the New game card's choices (the colour can be overridden, e.g.
   * for a position from Review). Ends any game in progress: the card asks first.
   */
  public startNewGame(options?: { fen?: string; playerColor?: Color }): void {
    // A game in progress is abandoned: it is no longer kept (a finished one waits for the library, so it stays)
    if (this.isGameInProgress()) this.forgetLiveGame();
    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.alignBotRatingToTimeClass();
    this.applyNewGameOptions(this.settings.get().newGame);
    this.gameBot = this.profileBot();
    this.endPause();
    this.lastSaveFailed = false;
    // A named bot with opening books: parse them in idle moments, so its first book move does not wait for the parse
    warmBotBooks(this.namedBotForGame(), scheduleIdle, this.bookLoader);

    const startFen = options?.fen?.trim() || DEFAULT_POSITION;
    this.adapter = new RulesAdapter(startFen);
    this.gameTree = new GameTree(startFen);
    this.plyHistory.length = 0;
    this.hintsLog.length = 0;

    if (options?.playerColor) {
      this.playerColor = options.playerColor;
    } else if (this.playerColorChoice === 'random') {
      this.playerColor = Math.random() < 0.5 ? 'w' : 'b';
    } else {
      this.playerColor = this.playerColorChoice;
    }

    this.sideUndecided = false;
    this.hintsRemaining = this.maxHintsPerGame;
    this.gameOver = false;
    this.resignConfirmOpen = false;
    this.gameStartedAt = Date.now();
    this.gameResult = '*';
    this.gameStatusText = `${this.adapter.turn() === 'w' ? 'White' : 'Black'} to move`;
    this.lastBotMoveFromBook = false;
    this.setEvalImmediate('+0.00', 0);

    this.clock.reset(TIME_CONTROL_PRESETS[this.timeControlId]);
    this.board.setPremove(null);
    this.board.setInteractiveColor(this.playerColor);
    this.board.setFlipped(this.playerColor === 'b');
    this.board.setPosition(this.adapter, { lastMove: null });
    this.board.getParticles().clear();

    this.showPanelView('game');
    this.updateAllHud();
    // A phone shows the new game from the top of the page: the bars, the board, the status and the actions
    scrollPageToTopOnPhone();

    // If the side to move is the bot, start the clock and trigger the bot's move
    if (this.adapter.turn() !== this.playerColor) {
      this.clock.start(this.adapter.turn());
      void this.triggerBotMove();
    } else {
      this.restartInfiniteAnalysisIfEnabled();
    }
    // The game before (if any) no longer runs; this one runs from my first move, or from the tap that started it
    this.onRunningStops?.();
  }

  // --- The game kept on this device (live-game.ts): saved after every change, restored paused ---------------------

  /** Saves the game in progress just after the current task: a move's frame does no storage work. */
  private scheduleLiveSave(): void {
    this.liveDirty = true;
    if (!this.liveStorage || this.liveSaveTimer !== null) return;
    this.liveSaveTimer = setTimeout(() => {
      this.liveSaveTimer = null;
      this.saveNow();
    }, 0);
  }

  private cancelLiveSaveTimer(): void {
    if (this.liveSaveTimer === null) return;
    clearTimeout(this.liveSaveTimer);
    this.liveSaveTimer = null;
  }

  /**
   * Saves the game in progress now (synchronously: the page may be about to be hidden, left or reloaded). With the
   * clock running, the side to move is charged up to now. Nothing is written when nothing changed since the last save
   * and the clocks stand still, so a tab that only shows a restored game never overwrites a newer one written by
   * another tab. A game with no move, or one that is over (kept as its PGN instead), is not written.
   */
  public saveNow(): void {
    this.cancelLiveSaveTimer();
    const storage = this.liveStorage;
    if (!storage || this.gameOver || this.plyHistory.length === 0) return;
    const running = this.clock.isRunning();
    if (!this.liveDirty && !running) return;
    // Charges the side to move; a flag found here ends the game, which keeps the finished game instead
    if (running) this.clock.tick();
    if (this.gameOver) return;
    this.lastSaveFailed = saveLiveGame(storage, this.liveRecord()) === 'failed';
    this.liveDirty = this.lastSaveFailed;
  }

  private liveRecord(): LiveGameRecord {
    const snap = this.clock.getSnapshot();
    const bot = this.gameBot ?? this.profileBot();
    return {
      v: 1,
      savedAt: Date.now(),
      startedAt: this.gameStartedAt,
      startFen: this.gameTree.root.fen,
      timeControlId: this.timeControlId,
      playerColor: this.playerColor,
      bot: {
        name: bot.name,
        namedBot: bot.named?.name ?? null,
        botClass: botClassOfTimeControl(this.timeControlId),
        style: this.botStyle,
        rating: this.botRating,
      },
      hintsRemaining: this.hintsRemaining,
      maxHints: this.maxHintsPerGame,
      hintsLog: this.hintsLog.map((h) => ({ ...h })),
      allowTakebacks: this.allowTakebacks,
      think: { minMs: this.botMinDelayMs, maxMs: this.botMaxDelayMs },
      plies: this.plyHistory.map((p) => ({
        uci: p.executedMove.uci,
        whiteMs: p.whiteClockMs,
        blackMs: p.blackClockMs,
        evalText: p.evalText,
        evalCp: p.evalWhiteCp,
      })),
      clock: { whiteMs: snap.whiteMs, blackMs: snap.blackMs, active: snap.activeColor },
    };
  }

  /** The game on the board is no longer kept (abandoned, or taken back to its start). */
  private forgetLiveGame(): void {
    this.cancelLiveSaveTimer();
    this.liveDirty = false;
    if (this.liveStorage) clearLiveGame(this.liveStorage, { startedAt: this.gameStartedAt, kind: 'live' });
  }

  private endPause(): void {
    this.paused = false;
    this.pausedChip.setVisible(false);
    this.renderPremoveChip();
  }

  /** Resume: the clock of the side to move starts; with the bot to move, it thinks (again). */
  public resumeGame(): void {
    if (!this.paused) return;
    this.endPause();
    if (this.gameOver) return;
    const turn = this.adapter.turn();
    this.clock.start(turn);
    this.gameStatusText = `${turn === 'w' ? 'White' : 'Black'} to move${this.adapter.inCheck() ? ' — Check!' : ''}`;
    this.scheduleLiveSave();
    this.updateAllHud();
    if (turn !== this.playerColor) void this.triggerBotMove();
    else this.restartInfiniteAnalysisIfEnabled();
  }

  /**
   * The page was hidden (another app, the Home Screen, a locked phone): the game is saved at once. A timed game then
   * pauses: both clocks stand still and the bot stops thinking until Resume (a free pause against the bot). An
   * untimed game goes on, the bot thinking as before.
   */
  public handlePageHidden(): void {
    this.saveNow();
    if (this.paused || this.gameOver || !this.clock.isRunning() || this.clock.getConfig().unlimited) return;
    this.clock.pause();
    this.cancelInFlightBotSearch();
    this.paused = true;
    this.liveDirty = true;
    // The clocks as they now stand (the save above charged them up to a moment ago)
    this.saveNow();
    const turn = this.adapter.turn();
    this.gameStatusText = `${turn === 'w' ? 'White' : 'Black'} to move${this.adapter.inCheck() ? ' — Check!' : ''}`;
    this.updateAllHud();
    this.pausedChip.setVisible(true);
    this.renderPremoveChip();
    this.onRunningStops?.();
  }

  /**
   * Puts a kept game back on the board, paused: its moves (with the hints and the clocks stored with each), its bot,
   * side, hints, takebacks switch and think time, as they were. The New game card keeps its own choices (they are for
   * the next game). Returns false, changing nothing, when the moves do not replay to a game still going.
   */
  public restoreLiveGame(record: LiveGameRecord): boolean {
    let adapter: RulesAdapter;
    let tree: GameTree;
    const snaps: PlySnapshot[] = [];
    try {
      adapter = new RulesAdapter(record.startFen);
      tree = new GameTree(record.startFen);
      record.plies.forEach((p, i) => {
        const executed = adapter.move(p.uci);
        const hints = record.hintsLog.filter((h) => h.ply === i && h.color === executed.color);
        tree.addMove(
          executed.uci,
          hints.length > 0 ? { comment: hintComment(hints.map((h) => h.suggestedSan)) } : undefined,
        );
        snaps.push({
          executedMove: executed,
          whiteClockMs: p.whiteMs,
          blackClockMs: p.blackMs,
          evalText: p.evalText,
          evalWhiteCp: p.evalCp,
        });
      });
    } catch {
      return false;
    }
    const last = snaps[snaps.length - 1];
    if (!last || adapter.isGameOver()) return false;

    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.cancelLiveSaveTimer();
    this.adapter = adapter;
    this.gameTree = tree;
    this.plyHistory.length = 0;
    this.plyHistory.push(...snaps);
    this.hintsLog.length = 0;
    this.hintsLog.push(...record.hintsLog.map((h) => ({ ...h })));

    this.timeControlId = record.timeControlId;
    this.botRating = record.bot.rating;
    this.bot.setRating(this.botRating);
    this.botStyle = record.bot.style;
    this.bot.setStyle(this.botStyle);
    this.botMinDelayMs = record.think.minMs;
    this.botMaxDelayMs = record.think.maxMs;
    this.allowTakebacks = record.allowTakebacks;
    this.hintsRemaining = record.hintsRemaining;
    this.playerColor = record.playerColor;
    this.sideUndecided = false;
    // The game's own bot: its stored name, and the profile's named bot of that name for its books (a bot no longer in
    // the profile plays on without them)
    const namedSource = record.bot.namedBot
      ? (this.profile.get().bots.find((b) => b.name === record.bot.namedBot) ?? null)
      : null;
    this.gameBot = {
      name: record.bot.name,
      named: namedSource ? resolveBotForClass(namedSource, record.bot.botClass) : null,
    };
    warmBotBooks(this.gameBot.named, scheduleIdle, this.bookLoader);

    this.gameOver = false;
    this.resignConfirmOpen = false;
    this.gameStartedAt = record.startedAt;
    this.gameResult = '*';
    this.lastBotMoveFromBook = false;
    this.setEvalImmediate(last.evalText, last.evalWhiteCp);

    this.clock.reset(TIME_CONTROL_PRESETS[this.timeControlId]);
    const turn = adapter.turn();
    this.clock.setTimes(record.clock.whiteMs, record.clock.blackMs, turn);
    this.board.setPremove(null);
    this.board.setInteractiveColor(this.playerColor);
    this.board.setFlipped(this.playerColor === 'b');
    this.board.setPosition(this.adapter, { lastMove: last.executedMove });
    this.board.getParticles().clear();

    this.paused = true;
    this.liveDirty = false;
    this.lastSaveFailed = false;
    this.gameStatusText =
      turn === this.playerColor
        ? 'Game restored · your move'
        : `Game restored · ${turn === 'w' ? 'White' : 'Black'} to move`;
    this.showPanelView('game');
    this.updateAllHud();
    this.pausedChip.setVisible(true);
    this.renderPremoveChip();
    scrollPageToTopOnPhone();
    this.restartInfiniteAnalysisIfEnabled();
    return true;
  }

  public loadPosition(fen: string, playerColor: Color = this.playerColor): void {
    this.startNewGame({ fen, playerColor });
  }

  private handleUserMove(moveInput: MoveInput, wasDragged: boolean): boolean {
    if (this.gameOver) return false;
    if (this.adapter.turn() !== this.playerColor) return false;

    let executed: ExecutedMove;
    try {
      executed = this.adapter.move(moveInput);
    } catch {
      this.board.setPosition(this.adapter);
      return false;
    }

    const wasRunning = this.isGameRunning();
    // My move ends a pause: the clock path below starts the bot's clock (nothing was charged while it stood still)
    if (this.paused) this.endPause();
    this.applyExecutedMove(executed, wasDragged);

    if (!this.gameOver && this.adapter.turn() !== this.playerColor) {
      void this.triggerBotMove();
    }
    // (called from the board's pointer, key or confirm handler: the move is the player's own input)
    if (!wasRunning && this.isGameRunning()) this.onUserStartsRunning?.();

    return true;
  }

  private applyExecutedMove(
    executed: ExecutedMove,
    wasDragged: boolean,
    options?: {
      /** `executed` is the head of the board's premove queue. */
      consumedPremove?: boolean;
      /** Another move follows in this same task, so don't restart analysis yet. */
      moreMovesFollow?: boolean;
    },
  ): void {
    // Switch clock turn (starts clock on move 1 or adds Fischer increment)
    const clockSnap =
      this.plyHistory.length === 0 && !this.clock.isRunning()
        ? this.clock.start(executed.color === 'w' ? 'b' : 'w')
        : this.clock.switchTurn(executed.color);

    // A move played after a hint carries a comment saying so: it is how the hint reaches the saved game and its review
    const hints = this.hintsLog.filter((h) => h.ply === this.plyHistory.length && h.color === executed.color);
    this.gameTree.addMove(
      executed.uci,
      hints.length > 0 ? { comment: hintComment(hints.map((h) => h.suggestedSan)) } : undefined,
    );
    announce(`${executed.color === 'w' ? 'White' : 'Black'} plays ${executed.san}`);

    this.plyHistory.push({
      executedMove: executed,
      whiteClockMs: clockSnap.whiteMs,
      blackClockMs: clockSnap.blackMs,
      evalText: this.latestEvalText,
      evalWhiteCp: this.latestEvalWhiteCp,
    });
    // Kept on this device just after this task (off the move's frame)
    this.scheduleLiveSave();

    this.board.setPosition(this.adapter, {
      lastMove: executed,
      wasDragged,
      triggerCaptureParticles: true,
      consumedPremove: Boolean(options?.consumedPremove),
      keepSelection: executed.color !== this.playerColor,
    });

    // Trigger procedural Web Audio effects
    if (this.adapter.isGameOver()) {
      this.finalizeGameOverFromRules();
    } else {
      if (this.adapter.inCheck()) {
        this.audio.playCheck();
      } else if (executed.isCapture) {
        this.audio.playShatter();
      } else {
        this.audio.playSlide(CathedralAudio.shouldPieceLevitate(executed.piece));
      }
      this.gameStatusText = `${
        this.adapter.turn() === 'w' ? 'White' : 'Black'
      } to move${this.adapter.inCheck() ? ' — Check!' : ''}`;
    }

    // One HUD pass per task: when a premove plays right after this move, its pass covers both
    if (!options?.moreMovesFollow) {
      this.updateAllHud();
      this.restartInfiniteAnalysisIfEnabled();
    }
  }

  /**
   * Plays the head of the premove queue right after the opponent's move, in the same task
   * (so the same frame) and through the normal clock path: the player is charged the real
   * elapsed time, which is ~0 ms, and receives the increment. An illegal premove cancels
   * itself and everything queued after it, with a flash. Returns true when a move was played.
   */
  private executeQueuedPremove(): boolean {
    const next = this.board.getPremove();
    if (!next || this.gameOver || this.adapter.turn() !== this.playerColor) {
      return false;
    }

    let executed: ExecutedMove;
    try {
      executed = this.adapter.move({
        from: next.from,
        to: next.to,
        ...(next.promotion ? { promotion: next.promotion } : {}),
      });
    } catch {
      this.board.clearPremoves({ flash: true });
      return false;
    }

    this.applyExecutedMove(executed, false, { consumedPremove: true });
    if (!this.gameOver && this.adapter.turn() !== this.playerColor) {
      void this.triggerBotMove();
    }
    return true;
  }

  private async triggerBotMove(): Promise<void> {
    if (this.gameOver || this.adapter.turn() === this.playerColor) return;

    const gen = ++this.gameGeneration;
    const ac = new AbortController();
    this.botAbortController = ac;
    this.isBotThinking = true;
    this.gameStatusText = 'Thinking…';
    this.updateStatusBanner();
    this.updateControlsDisabledState();

    const fen = this.adapter.fen();
    const searchStartedAt = performance.now();
    try {
      // A custom bot with opening books plays from them first. Books it refers to may still be loading (read from the
      // database in an idle moment since the game began): wait for them for 1.5 s at most, then play as the usual bot
      const books = await awaitBotBooks(this.namedBotForGame(), this.bookLoader);
      if (gen !== this.gameGeneration || ac.signal.aborted || this.gameOver) {
        return;
      }
      const decision = await this.bot.chooseMove(fen, {
        signal: ac.signal,
        priority: 'live',
        ...(books.length > 0 ? { personal: { books } } : {}),
      });

      if (gen !== this.gameGeneration || ac.signal.aborted || this.gameOver) {
        return;
      }

      const clockSnap = this.clock.getSnapshot();
      const botColor: Color = this.playerColor === 'w' ? 'b' : 'w';
      const botRemainingMs = botColor === 'w' ? clockSnap.whiteMs : clockSnap.blackMs;
      const lastPly = this.plyHistory[this.plyHistory.length - 1];

      const targetThinkMs = computeBotThinkTimeMs({
        fen,
        ply: this.plyHistory.length,
        minDelayMs: this.botMinDelayMs,
        maxDelayMs: this.botMaxDelayMs,
        botRemainingMs,
        incrementMs: this.clock.getConfig().incrementMs,
        unlimitedClock: clockSnap.unlimited,
        lastOpponentMove: lastPly
          ? {
              from: lastPly.executedMove.from,
              to: lastPly.executedMove.to,
              isCapture: lastPly.executedMove.isCapture,
            }
          : null,
        decision,
      });

      this.lastBotThinkTimeMs = targetThinkMs;
      const elapsedSearchMs = performance.now() - searchStartedAt;
      const remainingWaitMs = Math.max(0, Math.round(targetThinkMs - elapsedSearchMs));

      if (remainingWaitMs > 0) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, remainingWaitMs);
          ac.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
      }

      // Guard against stale worker completion across New Game / Takeback / Color switch (Fixes Legacy Bug #4)
      if (gen !== this.gameGeneration || ac.signal.aborted || this.gameOver) {
        return;
      }

      this.isBotThinking = false;
      this.botAbortController = null;

      // Update live evaluation from bot's search. A book move had no search: the shown evaluation stays as it was
      this.lastBotMoveFromBook = decision.fromBook === true;
      const evaluation = decisionEvaluation(decision);
      if (evaluation) this.setEvalImmediate(formatScore(evaluation.scoreWhite), evaluation.whiteCp);

      const executed = this.adapter.move(decision.uci);
      if (this.plyHistory.length > 0) {
        const lastSnap = this.plyHistory[this.plyHistory.length - 1];
        if (lastSnap) {
          lastSnap.evalText = this.latestEvalText;
          lastSnap.evalWhiteCp = this.latestEvalWhiteCp;
        }
      }

      // A queued premove plays in this same task, so the bot's move and the premove reach
      // the screen in one frame with no added delay.
      const premoveQueued = this.board.getPremove() !== null;
      this.applyExecutedMove(executed, false, {
        moreMovesFollow: premoveQueued,
      });
      if (premoveQueued && !this.executeQueuedPremove()) {
        // (the premove didn't play, so the HUD pass that was held back for it is due now)
        this.updateAllHud();
        this.restartInfiniteAnalysisIfEnabled();
      }
    } catch (err: unknown) {
      if (err instanceof EngineCancelledError || ac.signal.aborted) {
        return;
      }
      this.isBotThinking = false;
      this.updateControlsDisabledState();
    }
  }

  /**
   * Reverts the last move pair (or in-flight player move if the bot is still thinking),
   * restoring clocks AND evaluation display (fixes Legacy Bug #6).
   */
  public takeback(): boolean {
    if (!this.allowTakebacks || this.plyHistory.length === 0) {
      return false;
    }

    const wasBotThinking = this.isBotThinking;
    this.cancelInFlightBotSearch();
    this.board.setPremove(null);

    // If bot was thinking, undo 1 ply (player's move). Otherwise undo up to 2 plies back to player's turn.
    const pliesToUndo = wasBotThinking || this.plyHistory.length === 1 ? 1 : 2;

    for (let i = 0; i < pliesToUndo && this.plyHistory.length > 0; i++) {
      this.adapter.undo();
      this.plyHistory.pop();
      const curNode = this.gameTree.currentNode;
      if (curNode.parentId) {
        const parentId = curNode.parentId;
        this.gameTree.deleteNode(curNode.id);
        this.gameTree.goToNode(parentId);
      }
    }

    this.gameOver = false;
    this.gameResult = '*';

    const prevSnap = this.plyHistory[this.plyHistory.length - 1];
    if (prevSnap) {
      this.clock.setTimes(prevSnap.whiteClockMs, prevSnap.blackClockMs, this.adapter.turn());
      this.setEvalImmediate(prevSnap.evalText, prevSnap.evalWhiteCp);
    } else {
      const cfg = this.clock.getConfig();
      this.clock.setTimes(cfg.initialMs, cfg.initialMs, null);
      this.setEvalImmediate('+0.00', 0);
    }

    this.board.setInteractiveColor(this.playerColor);
    this.board.setPosition(this.adapter, {
      lastMove: prevSnap?.executedMove ?? null,
      wasDragged: false,
      triggerCaptureParticles: false,
    });

    this.gameStatusText = `${this.adapter.turn() === 'w' ? 'White' : 'Black'} to move (Takeback)`;
    // Back at the start there is no game to keep; otherwise the shorter game replaces the kept one (a pause stays)
    if (this.plyHistory.length === 0) {
      this.forgetLiveGame();
      this.endPause();
    } else {
      this.scheduleLiveSave();
    }
    this.updateAllHud();
    this.restartInfiniteAnalysisIfEnabled();
    if (this.plyHistory.length === 0) this.onRunningStops?.();
    return true;
  }

  /**
   * Requests a best-move hint from Stockfish, draws the hint arrow on the board,
   * decrements remaining hints, and logs a HintUsageRecord for Phase 5 review.
   */
  public async requestHint(): Promise<HintUsageRecord | null> {
    if (this.gameOver || this.hintsRemaining <= 0 || this.adapter.turn() !== this.playerColor) {
      return null;
    }

    const fen = this.adapter.fen();
    const res = await this.engine.analyze({
      fen,
      depth: 8,
      multipv: 1,
      priority: 'live',
    });

    if (this.gameOver || this.adapter.fen() !== fen || !res.bestMove) {
      return null;
    }

    const from = res.bestMove.slice(0, 2) as Square;
    const to = res.bestMove.slice(2, 4) as Square;
    const promo = res.bestMove[4] as PieceSymbol | undefined;

    const probe = this.adapter.clone();
    let san = res.bestMove;
    try {
      const m = probe.move({
        from,
        to,
        ...(promo ? { promotion: promo } : {}),
      });
      san = m.san;
    } catch {
      san = res.bestMove;
    }

    this.hintsRemaining--;
    const record: HintUsageRecord = {
      ply: this.plyHistory.length,
      moveNumber: Math.floor(this.plyHistory.length / 2) + 1,
      color: this.playerColor,
      fen,
      suggestedUci: res.bestMove,
      suggestedSan: san,
      evalCp: res.lines[0]?.evalCp ?? 0,
      timestamp: new Date().toISOString(),
    };
    this.hintsLog.push(record);
    this.scheduleLiveSave();

    this.board.setHintMove({ from, to });
    this.gameStatusText = `Hint: ${san} (${this.hintsRemaining} left)`;
    this.updateAllHud();
    return record;
  }

  /**
   * The ⋯ menu's Resign: asks first, with a confirm in place of the action row (Keep playing has focus). The game and
   * its clock go on while it is open. `resign()` itself stays immediate.
   */
  public requestResign(): void {
    if (this.gameOver) return;
    this.resignConfirmOpen = true;
    this.updateControlsDisabledState();
    this.container.querySelector<HTMLElement>('[data-testid="btn-resign-keep"]')?.focus();
  }

  private closeResignConfirm(): void {
    if (!this.resignConfirmOpen) return;
    this.resignConfirmOpen = false;
    this.updateControlsDisabledState();
    this.menu.button.focus();
  }

  public resign(): void {
    if (this.gameOver) return;
    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.clock.pause();
    this.board.setPremove(null);
    this.board.setInteractiveColor('none');

    this.gameOver = true;
    this.gameResult = this.playerColor === 'w' ? '0-1' : '1-0';
    this.gameTree.setResult(this.gameResult);
    this.gameStatusText = `${this.playerColor === 'w' ? 'White' : 'Black'} resigned · ${this.gameResult}`;
    this.notifyGameFinished(); // stored first, shown after
    this.audio.playGameOver(false);
    this.updateAllHud();
    announce(this.gameStatusText);
  }

  public async offerDraw(forceAccept = false): Promise<boolean> {
    if (this.gameOver) return false;

    const botColor: Color = this.playerColor === 'w' ? 'b' : 'w';
    const botEvalCp = botColor === 'w' ? this.latestEvalWhiteCp : -this.latestEvalWhiteCp;

    const accepted = forceAccept || (this.plyHistory.length >= 2 && botEvalCp <= 55);

    if (accepted) {
      this.cancelInFlightBotSearch();
      this.cancelInfiniteAnalysis();
      this.clock.pause();
      this.board.setPremove(null);
      this.board.setInteractiveColor('none');

      this.gameOver = true;
      this.gameResult = '1/2-1/2';
      this.gameTree.setResult('1/2-1/2');
      this.gameStatusText = 'Game drawn by agreement · 1/2-1/2';
      this.notifyGameFinished(); // stored first, shown after
      this.audio.playGameOver(false);
      this.updateAllHud();
      announce(this.gameStatusText);
      return true;
    }

    this.gameStatusText = 'Bot declines draw offer — play on!';
    this.updateStatusBanner();
    return false;
  }

  private handleClockFlag(flaggedColor: Color): void {
    if (this.gameOver) return;
    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.board.setPremove(null);
    this.board.setInteractiveColor('none');

    this.gameOver = true;
    this.gameResult = flaggedColor === 'w' ? '0-1' : '1-0';
    this.gameTree.setResult(this.gameResult);
    const winner = flaggedColor === 'w' ? 'Black' : 'White';
    this.gameStatusText = `${winner} wins on time · ${this.gameResult}`;
    this.notifyGameFinished(); // stored first, shown after
    this.audio.playGameOver(flaggedColor !== this.playerColor);
    this.updateAllHud();
    announce(this.gameStatusText);
  }

  private finalizeGameOverFromRules(): void {
    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.clock.pause();
    this.board.setPremove(null);
    this.board.setInteractiveColor('none');
    this.gameOver = true;

    let playerWon = false;
    if (this.adapter.isCheckmate()) {
      const loser = this.adapter.turn();
      this.gameResult = loser === 'w' ? '0-1' : '1-0';
      const winnerLabel = loser === 'w' ? 'Black' : 'White';
      this.gameStatusText = `Checkmate — ${winnerLabel} wins · ${this.gameResult}`;
      playerWon = loser !== this.playerColor;
    } else {
      this.gameResult = '1/2-1/2';
      let reason = 'Draw';
      if (this.adapter.isStalemate()) reason = 'Stalemate';
      else if (this.adapter.isThreefoldRepetition()) reason = 'Threefold repetition';
      else if (this.adapter.isDrawByFiftyMoves()) reason = '50-move rule';
      else if (this.adapter.isInsufficientMaterial()) reason = 'Insufficient material';
      this.gameStatusText = `Draw by ${reason} · 1/2-1/2`;
    }

    this.gameTree.setResult(this.gameResult);
    this.notifyGameFinished(); // stored first, shown after
    this.audio.playGameOver(playerWon);
    announce(this.gameStatusText);
  }

  /**
   * Hands the finished game, with its headers, to the library (a game with no move is not kept). Called before the
   * result is drawn, announced or heard, so the save is already requested when the player sees it.
   */
  private notifyGameFinished(): void {
    // A game that ends while paused (a resignation from the menu) is no longer paused
    this.endPause();
    this.onRunningStops?.();
    if ((!this.onGameFinished && !this.liveStorage) || this.gameTree.getMainLine().length === 0) return;
    const config = TIME_CONTROL_PRESETS[this.timeControlId];
    const bot = this.botName();
    const profile = this.profile.get();
    const myName = profile.displayName || 'You';
    const me = this.playerColor;
    const now = new Date(this.gameStartedAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tree = this.gameTree;
    tree.setHeader('Event', `Casual game vs ${bot} (${this.botRating})`);
    tree.setHeader('Site', 'Afterplay');
    tree.setHeader('Date', `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`);
    tree.setHeader('UTCDate', `${now.getUTCFullYear()}.${pad(now.getUTCMonth() + 1)}.${pad(now.getUTCDate())}`);
    tree.setHeader('UTCTime', `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`);
    tree.setHeader('White', me === 'w' ? myName : bot);
    tree.setHeader('Black', me === 'b' ? myName : bot);
    if (profile.title) tree.setHeader(me === 'w' ? 'WhiteTitle' : 'BlackTitle', profile.title);
    tree.setHeader(me === 'w' ? 'BlackElo' : 'WhiteElo', String(this.botRating));
    tree.setHeader(
      'TimeControl',
      config.unlimited
        ? '-'
        : `${Math.round(config.initialMs / 1000)}${config.incrementMs ? `+${Math.round(config.incrementMs / 1000)}` : ''}`,
    );
    const game: FinishedPlayGame = { startedAt: this.gameStartedAt, pgn: writePgn(tree), playerColor: me };
    // Kept on this device until the library has it (the app clears it then): a save cut off by closing the app is
    // made at the next start
    if (this.liveStorage) {
      this.cancelLiveSaveTimer();
      saveEndedGame(this.liveStorage, game);
      this.liveDirty = false;
    }
    this.onGameFinished?.(game);
  }

  private renderClockSnapshot(snap: ClockSnapshot): void {
    const flipped = this.board ? this.board.isFlipped() : false;
    const topColor: Color = flipped ? 'w' : 'b';
    const bottomColor: Color = flipped ? 'b' : 'w';

    if (this.topClockEl) {
      const topText = topColor === 'w' ? snap.whiteFormatted : snap.blackFormatted;
      if (this.topClockEl.textContent !== topText) {
        this.topClockEl.textContent = topText;
      }
      this.topClockEl.classList.toggle('wc-clock-active', snap.activeColor === topColor && !this.gameOver);
      this.topClockEl.classList.toggle(
        'wc-clock-low',
        !snap.unlimited && (topColor === 'w' ? snap.whiteMs : snap.blackMs) < 20_000,
      );
    }

    if (this.bottomClockEl) {
      const bottomText = bottomColor === 'w' ? snap.whiteFormatted : snap.blackFormatted;
      if (this.bottomClockEl.textContent !== bottomText) {
        this.bottomClockEl.textContent = bottomText;
      }
      this.bottomClockEl.classList.toggle('wc-clock-active', snap.activeColor === bottomColor && !this.gameOver);
      this.bottomClockEl.classList.toggle(
        'wc-clock-low',
        !snap.unlimited && (bottomColor === 'w' ? snap.whiteMs : snap.blackMs) < 20_000,
      );
    }
  }

  private updatePlayerBars(): void {
    const flipped = this.board.isFlipped();
    const topColor: Color = flipped ? 'w' : 'b';
    const bottomColor: Color = topColor === 'w' ? 'b' : 'w';
    const profile = this.profile.get();
    const myName = profile.displayName || 'You';

    const labelForColor = (c: Color): string =>
      c === this.playerColor
        ? this.sideUndecided
          ? `${myName} (random side)`
          : `${myName} (${c === 'w' ? 'White' : 'Black'})`
        : `${this.botLabel()} (${this.botRating})`;
    const showTitle = (el: HTMLElement, c: Color): void => {
      const title = c === this.playerColor ? profile.title : '';
      setTextIfChanged(el, title);
      if (el.hidden !== (title === '')) el.hidden = title === '';
    };

    setTextIfChanged(this.topPlayerNameEl, labelForColor(topColor));
    setTextIfChanged(this.bottomPlayerNameEl, labelForColor(bottomColor));
    showTitle(this.topPlayerTitleEl, topColor);
    showTitle(this.bottomPlayerTitleEl, bottomColor);
    this.renderClockSnapshot(this.clock.getSnapshot());
    this.updateCapturedTrays();
  }

  private updateCapturedTrays(): void {
    const executedMoves = this.plyHistory.map((p) => p.executedMove);
    const summary = computeCapturedAndMaterial(executedMoves);
    const flipped = this.board.isFlipped();
    const topColor: Color = flipped ? 'w' : 'b';
    const pieceSet = this.board.getPieceSet();

    const renderTrayHtml = (forColor: Color): string => {
      const capturedPieces = forColor === 'w' ? summary.capturedByWhite : summary.capturedByBlack;
      const capturedEnemyColor: Color = forColor === 'w' ? 'b' : 'w';
      const icons = capturedPieces
        .map(
          (p) =>
            `<span class="wc-captured-icon" data-piece="${p}" title="Captured ${p.toUpperCase()}">${getPieceSvgMarkup(pieceSet, capturedEnemyColor, p)}</span>`,
        )
        .join('');

      const adv = forColor === 'w' ? summary.netAdvantageWhite : -summary.netAdvantageWhite;
      const advBadge =
        adv > 0 ? `<span class="wc-material-adv" data-testid="material-adv-${forColor}">+${adv}</span>` : '';
      return icons + advBadge;
    };

    const topHtml = renderTrayHtml(topColor);
    const bottomHtml = renderTrayHtml(topColor === 'w' ? 'b' : 'w');
    if (topHtml !== this.topTrayHtml) {
      this.topCapturedEl.innerHTML = topHtml;
      this.topTrayHtml = topHtml;
    }
    if (bottomHtml !== this.bottomTrayHtml) {
      this.bottomCapturedEl.innerHTML = bottomHtml;
      this.bottomTrayHtml = bottomHtml;
    }
  }

  private updateMoveList(): void {
    if (this.panelView === 'setup' && !this.setupOpenedByUser && this.plyHistory.length > 0) {
      this.showPanelView('game');
    }
    if (this.panelView === 'setup') this.renderNewGameCard();
    if (this.plyHistory.length === 0) {
      this.moveListEl.innerHTML = `<div class="wc-move-empty">No moves yet. Drag or ${tapWordLower()} a piece.</div>`;
      this.renderedMoveSans = [];
      this.moveSpans = [];
      return;
    }

    const sans = this.plyHistory.map((p) => p.executedMove.san);
    const shown = this.renderedMoveSans;
    // The usual update only adds the newest move(s): then only they are written. Anything else (a takeback,
    // a new game, a position loaded) rebuilds the list.
    // (moveSpans holds both slots of every row, the unplayed black slot of an odd last row included)
    const appendOnly =
      shown.length > 0 &&
      sans.length > shown.length &&
      shown.every((san, i) => san === sans[i]) &&
      this.moveSpans.length === Math.ceil(shown.length / 2) * 2;
    if (appendOnly) {
      this.moveSpans[shown.length - 1]?.classList.remove('wc-move-san-active');
      for (let i = shown.length; i < sans.length; i++) {
        if (i % 2 === 0) {
          const moveNum = i / 2 + 1;
          const row = document.createElement('div');
          row.className = 'wc-move-row';
          row.setAttribute('data-testid', `move-row-${moveNum}`);
          row.innerHTML = `
          <span class="wc-move-num">${moveNum}.</span>
          <span class="wc-move-san" data-testid="move-ply-${i + 1}"></span>
          <span class="wc-move-san" data-testid="move-ply-${i + 2}"></span>
        `;
          this.moveListEl.appendChild(row);
          const spans = row.querySelectorAll<HTMLElement>('.wc-move-san');
          this.moveSpans.push(spans[0]!);
          this.moveSpans.push(spans[1]!);
        }
        this.moveSpans[i]!.textContent = sans[i]!;
      }
      this.moveSpans[sans.length - 1]?.classList.add('wc-move-san-active');
    } else {
      const rows: string[] = [];
      for (let i = 0; i < sans.length; i += 2) {
        const moveNum = Math.floor(i / 2) + 1;
        rows.push(`
        <div class="wc-move-row" data-testid="move-row-${moveNum}">
          <span class="wc-move-num">${moveNum}.</span>
          <span class="wc-move-san ${i === sans.length - 1 ? 'wc-move-san-active' : ''}" data-testid="move-ply-${i + 1}">${sans[i] ?? ''}</span>
          <span class="wc-move-san ${i + 1 === sans.length - 1 ? 'wc-move-san-active' : ''}" data-testid="move-ply-${i + 2}">${sans[i + 1] ?? ''}</span>
        </div>
      `);
      }
      this.moveListEl.innerHTML = rows.join('');
      this.moveSpans = [...this.moveListEl.querySelectorAll<HTMLElement>('.wc-move-san')];
    }
    this.renderedMoveSans = sans;
    this.scrollMoveListToEnd();
  }

  /**
   * The latest move in view (the list scrolls sideways on phones). Done at the start of the next frame:
   * reading the scroll size right here forced a layout in the middle of the move, and a premove
   * following the bot's move made it two per frame.
   */
  private scrollMoveListToEnd(): void {
    if (this.moveListScrollQueued) return;
    this.moveListScrollQueued = true;
    requestAnimationFrame(() => {
      this.moveListScrollQueued = false;
      this.moveListEl.scrollTop = this.moveListEl.scrollHeight;
      this.moveListEl.scrollLeft = this.moveListEl.scrollWidth;
    });
  }

  /**
   * The premove chip. While the bot is to move it takes the banner's place and says "Thinking…" itself, since beside
   * the banner it would squeeze "Thinking…" to under half its width on a 375-390 px phone (measured 2026-12-13): it
   * reads "Thinking… · Cancel N" for every count, "Thinking… · Cancel 1" too (the button's name says "Cancel 1 premove"
   * or "Cancel N premoves"; under Android's Roboto at 360 px, "Cancel premove" left 8.2 px: gate run 49542514514).
   * Otherwise (the bot is not thinking, which the queue rarely outlives) it sits beside the banner:
   * "Premove queued · Cancel" or "N premoves queued · Cancel".
   *
   * Called in the frame where the bot's move plays a premove (the adapter already has the premove, so it is the bot's
   * move again): it only writes, and only what changed, never reading layout. That frame costs two writes when
   * premoves are left (the button's text and its aria-label) and one, the chip's hidden attribute, when the queue
   * is empty.
   */
  private renderPremoveChip(): void {
    const n = this.premoveCount;
    // While paused, "Paused · Resume" has the header; the queue waits and its chip comes back on Resume
    if (n === 0 || this.paused) {
      this.premoveChip.setVisible(false);
      return;
    }
    const cancelWhat = n === 1 ? 'Cancel 1 premove' : `Cancel ${n} premoves`;
    if (!this.gameOver && this.adapter.turn() !== this.playerColor) {
      this.premoveChip.setText('Thinking…');
      // The label is the count alone so it fits a 360 px phone; the button's name keeps the full words
      this.premoveChip.setButton(`Cancel ${n}`, cancelWhat);
      this.premoveChip.setPlacement('replace');
    } else {
      this.premoveChip.setText(n === 1 ? 'Premove queued' : `${n} premoves queued`);
      this.premoveChip.setButton('Cancel', cancelWhat);
      this.premoveChip.setPlacement('beside');
    }
    this.premoveChip.setVisible(true);
  }

  private updateStatusBanner(): void {
    if (this.statusBannerEl.textContent !== this.gameStatusText) {
      this.statusBannerEl.textContent = this.gameStatusText;
    }
  }

  private updateControlsDisabledState(): void {
    const hintText = this.hintBtnEl.querySelector('.wc-btn-text');
    if (hintText) setTextIfChanged(hintText, `Hint (${this.hintsRemaining})`);
    this.hintBtnEl.disabled =
      this.gameOver || this.hintsRemaining <= 0 || this.isBotThinking || this.adapter.turn() !== this.playerColor;

    this.takebackBtnEl.disabled = !this.allowTakebacks || this.plyHistory.length === 0;
    this.menu.setDisabled('draw', this.gameOver);
    this.menu.setDisabled('resign', this.gameOver);
    // Game over: Review this game takes the action bar's place. The resign confirm, while open, takes it too, and a
    // game that ends while it is open (resigned, mate, flag, draw) closes it.
    if (this.gameOver) this.resignConfirmOpen = false;
    const over = this.container.querySelector<HTMLElement>('[data-testid="game-over-actions"]');
    const actions = this.container.querySelector<HTMLElement>('[data-testid="play-actions"]');
    const confirmHadFocus = this.resignConfirmEl.contains(document.activeElement);
    if (over) over.hidden = !this.gameOver;
    if (actions) actions.hidden = this.gameOver || this.resignConfirmOpen;
    this.resignConfirmEl.hidden = !this.resignConfirmOpen;
    this.resignLayer.sync(this.resignConfirmOpen);
    // Focus in a confirm that the game's end just hid moves to the row that replaced it, not to the page
    if (confirmHadFocus && this.gameOver) {
      this.container.querySelector<HTMLElement>('[data-testid="btn-review-game"]')?.focus({ preventScroll: true });
    }
    setTextIfChanged(this.hintsLogEl, `${this.hintsLog.length} hint${this.hintsLog.length === 1 ? '' : 's'} used`);
  }

  private updateAllHud(): void {
    this.updatePlayerBars();
    this.updateMoveList();
    this.updateStatusBanner();
    this.updateControlsDisabledState();
  }

  public getBoard(): BoardRenderer {
    return this.board;
  }

  public getAudio(): CathedralAudio {
    return this.audio;
  }

  public getClock(): ChessClock {
    return this.clock;
  }

  public getAdapter(): RulesAdapter {
    return this.adapter;
  }

  public getGameTree(): GameTree {
    return this.gameTree;
  }

  public getPgn(): string {
    return writePgn(this.gameTree);
  }

  public getHintsLog(): HintUsageRecord[] {
    return [...this.hintsLog];
  }

  public getCapturedSummary(): CapturedAndMaterialSummary {
    return computeCapturedAndMaterial(this.plyHistory.map((p) => p.executedMove));
  }

  public isGameOver(): boolean {
    return this.gameOver;
  }

  public getGameResult(): GameTermination {
    return this.gameResult;
  }

  public isBotCurrentlyThinking(): boolean {
    return this.isBotThinking;
  }

  public getLatestEvalText(): string {
    return this.latestEvalText;
  }

  /** The evaluation stored with each ply of the game, in order (a new array). */
  public getPlyEvalTexts(): string[] {
    return this.plyHistory.map((s) => s.evalText);
  }

  public getBotEngine(): EngineClient {
    return this.botEngine;
  }

  public getBotSelection(): BotSelectionClient {
    return this.botSelection;
  }

  public getBot(): ChessBot {
    return this.bot;
  }

  public destroy(): void {
    this.cancelLiveSaveTimer();
    this.cancelInFlightBotSearch();
    this.cancelInfiniteAnalysis();
    this.unsubscribeSettings();
    this.unsubscribeProfile();
    this.menu.destroy();
    if (this.pendingEvalRafId !== null) {
      cancelAnimationFrame(this.pendingEvalRafId);
    }
    if (this.ownsBotEngine) {
      this.botEngine.terminate();
    }
    if (this.ownsBotSelection) {
      this.botSelection.terminate();
    }
    this.clock.destroy();
    this.board.destroy();
  }
}
