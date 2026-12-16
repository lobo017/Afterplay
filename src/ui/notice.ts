import { LayerSlot } from './back-stack';
import { closeButton } from './components/popup';

/**
 * A short message the user has to see once (a set-up link that could not be loaded): a bar that stays until OK.
 * Returns the function that shows a message.
 */
export function mountNotice(parent: HTMLElement): (text: string) => void {
  const el = document.createElement('div');
  el.className = 'wc-update-banner wc-notice';
  el.setAttribute('data-testid', 'app-notice');
  el.setAttribute('role', 'status');
  el.hidden = true;
  const text = document.createElement('span');
  text.setAttribute('data-testid', 'app-notice-text');
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'wc-btn wc-btn-ghost wc-btn-sm';
  ok.setAttribute('data-testid', 'btn-notice-ok');
  ok.textContent = 'OK';
  const hide = (): void => {
    el.hidden = true;
    backLayer.sync(false);
  };
  // Back closes it too, as OK does (ui/back-stack.ts)
  const backLayer = new LayerSlot('app-notice', hide);
  ok.addEventListener('click', hide);
  // The X does what OK does
  el.append(text, ok, closeButton({ testId: 'app-notice-close', onClose: hide }));
  parent.appendChild(el);
  return (message: string) => {
    text.textContent = message;
    el.hidden = false;
    backLayer.sync(true);
  };
}

/** How long "press back again to leave" stays on screen. */
const BACK_NOTICE_MS = 4000;

/**
 * The note that the first back on the start screen shows while a game runs ("Your game is saved · press back again to
 * leave"). It is not an overlay with an entry of its own, so the next back leaves; it goes by itself after a few
 * seconds.
 */
export function mountBackNotice(parent: HTMLElement): { show: (text: string) => void; hide: () => void } {
  const el = document.createElement('div');
  el.className = 'wc-update-banner wc-back-notice';
  el.setAttribute('data-testid', 'back-notice');
  el.setAttribute('role', 'status');
  el.hidden = true;
  parent.appendChild(el);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const hide = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    el.hidden = true;
  };
  return {
    show: (text: string) => {
      el.textContent = text;
      el.hidden = false;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(hide, BACK_NOTICE_MS);
    },
    hide,
  };
}
