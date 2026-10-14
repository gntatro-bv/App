import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { syncFromStorage } from "./crossTab";
import {
  MIRROR_NAME,
  deleteClassRow,
  fetchEntriesSince,
  pushRoomState,
  pushTeacherBackup,
  isSealed,
  roundKeysOf,
} from "./sync";
import { usePushRoom } from "../state/usePushRoom";
import { snapshotForExport } from "./snapshot";

const INTERVAL_MS = 120_000; // every 2 minutes
// A schedule edit is a drag across a row, not one click — wait for the
// hand to stop before uploading.
const DEBOUNCE_MS = 6_000;
const BACKUP_EVERY_MS = 20 * 60 * 60 * 1000; // ~daily (20h)

/** Once a day, snapshot the whole persisted app state to the cloud. */
async function maybeBackup() {
  const s = usePlanStore.getState();
  // Never to a config without keys: that would be the old open table.
  if (!isSealed(s.syncConfig)) return;
  const last = s.lastCloudBackupAt ? Date.parse(s.lastCloudBackupAt) : 0;
  if (Date.now() - last < BACKUP_EVERY_MS) return;
  const raw = localStorage.getItem("lesson-plan-app");
  if (!raw) return;
  // Faces stay on the device even though the backup is sealed: they are
  // only ever needed on the screens in the room.
  const payload = snapshotForExport(raw);
  if (!payload) return;
  await pushTeacherBackup(s.syncConfig, payload);
  s.setLastCloudBackupAt(new Date().toISOString());
}

/**
 * Delete what the removed classroom screens left in the cloud: the
 * settings row, and with the classroom link the passcode check and each
 * sealed face. The v25 migration listed them; each one is crossed off as
 * it goes, so a failure part-way through picks up where it stopped.
 * (Attendance rows were written without an owner, so they cannot be
 * deleted from here; they are sealed and hold only student ids.)
 */
async function clearClassroomRows() {
  const s = usePlanStore.getState();
  if (!isSealed(s.syncConfig) || s.classroomCleanup.length === 0) return;
  const left = [...s.classroomCleanup];
  while (left.length) {
    await deleteClassRow(s.syncConfig, left[0]);
    left.shift();
    usePlanStore.getState().setClassroomCleanup([...left]);
  }
}

/**
 * Auto-pull para scores app-wide whenever sync is configured (teacher
 * device only — a para device never has syncConfig in the store). Runs
 * on mount, every 2 minutes, and whenever the window regains focus, so
 * scores merge in without clicking "Pull new scores". Reads fresh store
 * state each tick to avoid stale closures.
 */
export function useAutoSync() {
  // Nothing syncs on a config from before encryption — the Sync panel
  // asks for the upgrade instead.
  // Both store reads run on every render: written as `a && b`, the second
  // hook was skipped while the config was unsealed, and React crashed the
  // moment the security update sealed it.
  const syncConfig = usePlanStore((s) => s.syncConfig);
  const syncPaused = usePlanStore((s) => s.syncPaused);
  const configured = isSealed(syncConfig) && !syncPaused;
  useTodayScheduleSync(configured);

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;

    const pull = async () => {
      // Before anything that writes: this tab may be the stale one. The
      // tick below stamps setLastAutoSyncAt whatever happens, and that
      // persists the whole store — so a background tab that skipped
      // this would quietly revert another tab's afternoon.
      await syncFromStorage();
      const s = usePlanStore.getState();
      if (!isSealed(s.syncConfig)) return;
      try {
        const entries = await fetchEntriesSince(
          { ...s.syncConfig, roundKeys: roundKeysOf(s.rubricRounds) },
          s.lastPulledAt,
        );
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
        await clearClassroomRows();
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


/**
 * Send today's schedule up whenever it changes.
 *
 * Editing a block showed on the Program Schedule at once and never
 * reached the board, because the room row is only written by the Push
 * button — so a child moved from INT-R to Gen Ed went on being drawn the
 * old way on the wall until somebody remembered. The teacher should not
 * have to remember.
 *
 * Only TODAY's schedule is watched, since that is all a room carries,
 * and the push is held back a few seconds so dragging across a row is
 * one upload rather than thirty. A test schedule is never sent, the same
 * rule the Push button follows.
 *
 */
function useTodayScheduleSync(configured: boolean): void {
  const { ready, buildRoomState, syncLine } = usePushRoom();
  const scheduleSync = usePlanStore((s) => s.scheduleSync);
  const line = syncLine();

  useEffect(() => {
    // What is up there is recorded, rather than assumed from the first
    // render — otherwise a change made while the app was shut would be
    // taken for already-sent the next time it opened.
    if (!configured || !ready || scheduleSync === line) return;
    const timer = setTimeout(() => {
      const cfg = usePlanStore.getState().syncConfig;
      if (!isSealed(cfg)) return;
      const state = buildRoomState();
      pushRoomState(cfg, state)
        .then(() => {
          usePlanStore.getState().setScheduleSync(line);
        })
        .catch(() => {
          /* left unrecorded, so the next tick tries again */
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [configured, ready, line, scheduleSync, buildRoomState]);
}
