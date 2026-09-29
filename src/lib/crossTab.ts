import { usePlanStore } from "../state/usePlanStore";
import { DEMO, DEMO_STORE_KEY } from "./demo";

/**
 * Two tabs must not eat each other's work.
 *
 * Every tab holds the whole store in memory and writes all of it to
 * local storage on any change. So a second tab — the parent report, the
 * rubrics page, the board, anything opened in a new tab and left there
 * — is a snapshot of the moment it opened, and the instant something
 * makes it write, that snapshot lands on top of everything the working
 * tab has done since.
 *
 * Nothing has to be clicked for it to happen: `useAutoSync` pulls every
 * two minutes and on focus, and stamps the time afterwards, which is a
 * store change like any other. A tab left open in the background is
 * therefore a timer counting down to overwriting the day's scores.
 *
 * The symptom is a day disappearing and no other: whatever was entered
 * before the second tab opened is in both copies and survives, and
 * everything entered after it is only in the working tab and does not.
 *
 * The fix is for a tab to read storage back before it writes. This is
 * still last-writer-wins between two tabs being typed into at the same
 * second — which no teacher does — but it ends the case where an idle
 * tab silently reverts an afternoon.
 */
const KEY = DEMO ? DEMO_STORE_KEY : "lesson-plan-app";

/** What we last read, so a rehydrate that writes the same bytes back
 *  doesn't bounce between tabs forever. */
let lastSeen: string | null = null;

/**
 * Take on whatever another tab has written, if it is newer than what we
 * last saw. Returns once the store has caught up, so a caller that is
 * about to write can await it first.
 */
export async function syncFromStorage(): Promise<void> {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return; // storage blocked; nothing to reconcile against
  }
  if (now === null || now === lastSeen) return;
  lastSeen = now;
  await usePlanStore.persist.rehydrate();
}

/**
 * Called once, before React. Watches the other tabs and catches up
 * whenever one of them writes, or whenever this tab is looked at again.
 */
export function watchOtherTabs(): void {
  try {
    lastSeen = localStorage.getItem(KEY);
  } catch {
    return;
  }
  // `storage` fires in every tab EXCEPT the one that wrote, which is
  // exactly the set of tabs that are now out of date.
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== KEY) return;
    void syncFromStorage();
  });
  // Coming back to a tab is the moment before it runs its own sync and
  // writes everything it is holding, so it catches up first.
  window.addEventListener("focus", () => void syncFromStorage());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void syncFromStorage();
  });
}
