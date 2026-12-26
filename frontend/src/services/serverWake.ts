/**
 * Tracks whether the backend is likely to be asleep.
 * The free hosting plan stops the server after 15 minutes without requests, and the next
 * request is held for about a minute while it starts again.
 */

const ASLEEP_AFTER_MS = 14 * 60 * 1000;
const SHOW_NOTICE_AFTER_MS = 3000;

/** How long a request may wait when the server has to start first. */
export const WAKE_TIMEOUT_MS = 90_000;

let lastResponseAt = 0;
let slowRequests = 0;
const listeners = new Set<() => void>();

function setSlowRequests(next: number): void {
  slowRequests = next;
  listeners.forEach((listener) => listener());
}

export const mayBeAsleep = (): boolean => Date.now() - lastResponseAt > ASLEEP_AFTER_MS;

export const markServerAwake = (): void => {
  lastResponseAt = Date.now();
};

/** Shows the waking notice if a request is still waiting after a few seconds. Returns a cleanup. */
export function watchForWaking(): () => void {
  let counted = false;
  const timer = setTimeout(() => {
    counted = true;
    setSlowRequests(slowRequests + 1);
  }, SHOW_NOTICE_AFTER_MS);

  return () => {
    clearTimeout(timer);
    if (counted) setSlowRequests(slowRequests - 1);
  };
}

export function subscribeToWaking(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isWaking = (): boolean => slowRequests > 0;
