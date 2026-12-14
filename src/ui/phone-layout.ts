/**
 * The phone layout: the width at which main.css puts the destinations in a bottom tab bar and stacks Play
 * (`@media (max-width: 760px)`). Kept in one place so the script and the style sheet agree.
 */
export const PHONE_LAYOUT_MEDIA = '(max-width: 760px)';

/** The phone layout's media query list, or null where the browser has no matchMedia. */
export function phoneLayoutQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(PHONE_LAYOUT_MEDIA)
    : null;
}

/** On a phone, shows the page from its top at once (a game just started, Play opened again). Wider, nothing. */
export function scrollPageToTopOnPhone(): void {
  if (phoneLayoutQuery()?.matches && window.scrollY !== 0) window.scrollTo({ top: 0, behavior: 'instant' });
}
