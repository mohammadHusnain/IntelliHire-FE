/** Runs `job` once the browser has nothing better to do, or after `timeout` at the latest. Returns the undo. */
export function whenIdle(job, timeout = 2000) {
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(job, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(job, 200);
  return () => clearTimeout(id);
}

/** Fetches screens one after another in idle moments, never two at once. Returns the undo. */
export function preloadInTurn(pages) {
  if (navigator.connection?.saveData) return () => {};
  let undo = () => {};
  let stopped = false;
  const next = (n) => {
    if (stopped || n >= pages.length) return;
    undo = whenIdle(() => pages[n].preload().then(() => next(n + 1)));
  };
  next(0);
  return () => {
    stopped = true;
    undo();
  };
}
