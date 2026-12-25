import { whenIdle } from "./idle";

// The heavy pieces of a page are put up one at a time, with a drawn frame in between, so the page never stops answering.
const line = [];
let busy = false;
let stopWaiting = null;
let scrolledAt = -Infinity;

/** Done once the browser has drawn a frame. */
export const drawn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

async function run(turn) {
  busy = true;
  line.splice(line.indexOf(turn), 1);
  try {
    await turn.job();
  } catch {
    // the piece reports its own trouble; the next one still gets its turn
  }
  await drawn();
  busy = false;
  next();
}

function next() {
  if (busy) return;
  stopWaiting?.();
  stopWaiting = null;
  if (!line.length) return;
  const hurried = line.find((turn) => turn.hurried);
  if (hurried) {
    run(hurried);
    return;
  }
  stopWaiting = whenIdle(() => {
    stopWaiting = null;
    if (performance.now() - scrolledAt < 160) {
      const id = setTimeout(next, 160);
      stopWaiting = () => clearTimeout(id);
      return;
    }
    run(line.find((turn) => !turn.late) ?? line[0]);
  }, 1200);
}

if (typeof window !== "undefined") window.addEventListener("scroll", () => { scrolledAt = performance.now(); }, { passive: true });

/**
 * Puts `job` in line. It runs in an idle moment while nobody scrolls; the line goes on once the promise it returns is done.
 * `late` pieces come after all others. `hurry()` is for a piece that is about to be seen, `cancel()` for one no longer wanted.
 */
export function takeTurn(job, { late = false } = {}) {
  const turn = { job, late, hurried: false };
  line.push(turn);
  next();
  return {
    hurry() {
      if (turn.hurried || !line.includes(turn)) return;
      turn.hurried = true;
      next();
    },
    cancel() {
      if (line.includes(turn)) line.splice(line.indexOf(turn), 1);
    },
  };
}

/** Someone is on the way to a place further down: everything in line goes up now, still one at a time. */
export function hurryTurns() {
  for (const turn of line) if (!turn.late) turn.hurried = true;
  next();
}
