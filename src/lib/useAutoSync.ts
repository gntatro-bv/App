import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { fetchEntriesSince } from "./sync";

const INTERVAL_MS = 120_000; // every 2 minutes

/**
 * Auto-pull para scores app-wide whenever sync is configured (teacher
 * device only — a para device never has syncConfig in the store). Runs
 * on mount, every 2 minutes, and whenever the window regains focus, so
 * scores merge in without clicking "Pull new scores". Reads fresh store
 * state each tick to avoid stale closures.
 */
export function useAutoSync() {
  const configured = !!usePlanStore((s) => s.syncConfig);

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;

    const pull = async () => {
      const s = usePlanStore.getState();
      if (!s.syncConfig) return;
      const teacherName =
        s.staff.find((m) => m.isTeacher)?.name ?? "Teacher";
      try {
        const entries = await fetchEntriesSince(s.syncConfig, s.lastPulledAt);
        if (cancelled) return;
        s.applyParaEntries(entries, teacherName);
        s.setLastAutoSyncAt(
          new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          }),
        );
      } catch {
        /* transient network hiccups are fine; next tick retries */
      }
    };

    pull();
    const id = setInterval(pull, INTERVAL_MS);
    const onFocus = () => pull();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [configured]);
}
