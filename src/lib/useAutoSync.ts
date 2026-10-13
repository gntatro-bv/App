import { useEffect, useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { syncFromStorage } from "./crossTab";
import {
  MIRROR_NAME,
  fetchEntriesSince,
  pushClassSettings,
  pushRoomState,
  pushTeacherBackup,
  isSealed,
  roundKeysOf,
} from "./sync";
import { usePushRoom } from "../state/usePushRoom";
import { todayISO } from "./days";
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
 * Auto-pull para scores app-wide whenever sync is configured (teacher
 * device only — a para device never has syncConfig in the store). Runs
 * on mount, every 2 minutes, and whenever the window regains focus, so
 * scores merge in without clicking "Pull new scores". Reads fresh store
 * state each tick to avoid stale closures.
 */
export function useAutoSync() {
  // Nothing syncs on a config from before encryption — the Sync panel
  // asks for the upgrade instead.
  const configured =
    isSealed(usePlanStore((s) => s.syncConfig)) &&
    !usePlanStore((s) => s.syncPaused);
  const pushedAt = useTodayScheduleSync(configured);
  useClassSettingsSync(configured, pushedAt);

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
 * Returns the time of the last successful push, which the settings row
 * carries so a screen knows to come back for the new one rather than
 * waiting out its five-minute poll.
 */
function useTodayScheduleSync(configured: boolean): string {
  const { ready, buildRoomState, buildSchedule } = usePushRoom();
  const scheduleSync = usePlanStore((s) => s.scheduleSync);
  const line = JSON.stringify(buildSchedule());
  const [pushedAt, setPushedAt] = useState("");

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
          setPushedAt(state.pushedAt);
        })
        .catch(() => {
          /* left unrecorded, so the next tick tries again */
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [configured, ready, line, scheduleSync, buildRoomState]);

  return pushedAt;
}

/**
 * Keep a linked classroom screen's settings in step with this laptop.
 *
 * They travel in the room state too, but that only moves on Push — so
 * changing what counts as "in the room" left the board splitting the day
 * the old way with nothing to say so. This writes the tiny settings row
 * as soon as anything changes, and the screen picks it up on the poll it
 * already runs.
 */
function useClassSettingsSync(configured: boolean, roomPushedAt: string): void {
  const awayRules = usePlanStore((s) => s.awayRules);
  const meetingPanels = usePlanStore((s) => s.meetingPanels);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);
  const specialsDay = specialsDayByDate[todayISO()] || undefined;
  const line = JSON.stringify({
    awayRules,
    meetingPanels,
    specialsDay,
    roomPushedAt,
  });
  const sent = useRef("");

  useEffect(() => {
    if (!configured || sent.current === line) return;
    const cfg = usePlanStore.getState().syncConfig;
    if (!isSealed(cfg)) return;
    // A test schedule must not reach a classroom screen any more than it
    // may reach a para phone.
    if (usePlanStore.getState().activeScenarioId) return;
    sent.current = line;
    void pushClassSettings(cfg, {
      kind: "class-settings",
      awayRules,
      meetingPanels,
      specialsDay,
      roomPushedAt,
      updatedAt: new Date().toISOString(),
    }).catch(() => {
      // Let the next change try again rather than going quiet for good.
      sent.current = "";
    });
  }, [configured, line, awayRules, meetingPanels, specialsDay, roomPushedAt]);
}
