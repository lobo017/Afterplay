/**
 * A chip in a status header: a short text and one button, read as "<text> · <button>" (for example "Premove queued ·
 * Cancel", or "Paused · Resume"). It sits in a `.wc-status-header` after the status banner, either beside it or in its
 * place (`replace`: the banner is then hidden from view by CSS but stays a live region, so screen readers still hear
 * it; the chip repeats what the banner says). The header keeps a fixed height, so showing or hiding the chip moves
 * nothing. The button is at least 44 px tall to touch.
 *
 * Every method writes only when the value changes and never reads layout, so the chip can be updated inside a move's
 * frame: a change of text is one text write (plus one attribute write if the button's name changes), and hiding it is
 * one attribute write (the banner comes back with it).
 */
export interface StatusChipOptions {
  testId: string;
  buttonTestId: string;
  /** The button's visible text. */
  buttonText: string;
  /** The button's accessible name when its text alone is too short to say what it does (it starts with the text). */
  buttonLabel?: string;
  onAction: () => void;
}

export class StatusChip {
  readonly el: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly buttonEl: HTMLButtonElement;

  constructor(options: StatusChipOptions) {
    this.el = document.createElement('div');
    this.el.className = 'wc-status-chip';
    this.el.setAttribute('data-testid', options.testId);
    this.el.hidden = true;

    this.el.setAttribute('data-place', 'beside');

    // Screen readers get the banner (a live region) and the button's name, which says what it cancels or resumes
    this.textEl = document.createElement('span');
    this.textEl.className = 'wc-status-chip-text';
    this.textEl.setAttribute('aria-hidden', 'true');

    const sep = document.createElement('span');
    sep.className = 'wc-status-chip-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = ' · ';

    this.buttonEl = document.createElement('button');
    this.buttonEl.type = 'button';
    this.buttonEl.className = 'wc-status-chip-btn';
    this.buttonEl.setAttribute('data-testid', options.buttonTestId);
    this.buttonEl.textContent = options.buttonText;
    if (options.buttonLabel) this.buttonEl.setAttribute('aria-label', options.buttonLabel);
    this.buttonEl.addEventListener('click', () => options.onAction());

    this.el.append(this.textEl, sep, this.buttonEl);
  }

  /** The chip's text (before the separator). */
  setText(text: string): void {
    if (this.textEl.textContent !== text) this.textEl.textContent = text;
  }

  /** The button's visible text and, optionally, its accessible name. */
  setButton(text: string, label?: string): void {
    if (this.buttonEl.textContent !== text) this.buttonEl.textContent = text;
    const current = this.buttonEl.getAttribute('aria-label');
    if (label === undefined) {
      if (current !== null) this.buttonEl.removeAttribute('aria-label');
    } else if (current !== label) {
      this.buttonEl.setAttribute('aria-label', label);
    }
  }

  /** Beside the banner, or in its place. */
  setPlacement(place: 'beside' | 'replace'): void {
    if (this.el.getAttribute('data-place') !== place) this.el.setAttribute('data-place', place);
  }

  setVisible(visible: boolean): void {
    if (this.el.hidden === visible) this.el.hidden = !visible;
  }

  isVisible(): boolean {
    return !this.el.hidden;
  }
}
