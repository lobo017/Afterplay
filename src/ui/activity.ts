/**
 * What the user is in the middle of. Screens register a check ("a game is under way", "a drill is running"), and the update
 * flow asks before it reloads the page: a new build is applied by itself only when nothing is in progress.
 */

const sources = new Map<string, () => boolean>();

/** Registers a named check; returns a function that removes it. A later registration under the same name replaces it. */
export function registerActivity(name: string, inProgress: () => boolean): () => void {
  sources.set(name, inProgress);
  return () => {
    if (sources.get(name) === inProgress) sources.delete(name);
  };
}

/** The names of everything in progress now (empty when the page could be reloaded without losing anything). */
export function activitiesInProgress(): string[] {
  const busy: string[] = [];
  for (const [name, check] of sources) {
    try {
      if (check()) busy.push(name);
    } catch {
      // A check that fails counts as busy: never reload on a guess
      busy.push(name);
    }
  }
  return busy;
}

const beforeReload = new Set<() => void>();

/**
 * Registers something that must run, synchronously, before the update flow reloads the page or replaces what a screen
 * shows (the game in progress is saved first, so a paused game survives the update). Returns a function that removes it.
 */
export function registerBeforeReload(hook: () => void): () => void {
  // A wrapper, so the same function registered twice runs twice and each removal removes one
  const entry = (): void => hook();
  beforeReload.add(entry);
  return () => {
    beforeReload.delete(entry);
  };
}

/** Runs every before-reload hook in order; one that throws does not stop the others. */
export function runBeforeReload(): void {
  for (const hook of beforeReload) {
    try {
      hook();
    } catch {
      // Nothing to do here: the hook's own state (a failed save) is what the activity checks read
    }
  }
}
