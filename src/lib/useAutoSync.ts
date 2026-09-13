import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { MIRROR_NAME, fetchEntriesSince, pushTeacherBackup } from "./sync";
import { snapshotForExport } from "./snapshot";

const INTERVAL_MS = 120_000; // every 2 minutes
const BACKUP_EVERY_MS = 20 * 60 * 60 * 1000; // ~daily (20h)

/** Once a day, snapshot the whole persisted app state to the cloud. */
async function maybeBackup() {
  const s = usePlanStore.getState();
  if (!s.syncConfig) return;
  let backupId = s.syncConfig.backupId;
  if (!backupId) {
    // Older saved configs predate backups — mint the private id once.
    backupId = crypto.randomUUID();
    s.setSyncConfig({ ...s.syncConfig, backupId });
  }
  const last = s.lastCloudBackupAt ? Date.parse(s.lastCloudBackupAt) : 0;
  if (Date.now() - last < BACKUP_EVERY_MS) return;
  const raw = localStorage.getItem("lesson-plan-app");
  if (!raw) return;
  // Faces stay on the device; the backup row is readable by anyone
  // holding the anon key.
  const payload = snapshotForExport(raw);
  if (!payload) return;
  await pushTeacherBackup(s.syncConfig, backupId, payload);
  s.setLastCloudBackupAt(new Date().toISOString());
}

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
      try {
        const entries = await fetchEntriesSince(s.syncConfig, s.lastPulledAt);
        if (cancelled) return;
        // Skip only the teacher's mirrored Data Tracker scores. Their real
        // name belongs to scores they logged from the para page, and those
        // exist nowhere else — skipping those would lose them.
        s.applyParaEntries(entries, MIRROR_NAME);
        s.setLastAutoSyncAt(
          new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          }),
        );
        await maybeBackup();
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
