import { useEffect, useRef } from "react";
import { usePlanStore } from "../state/usePlanStore";
import {
  MIRROR_NAME,
  fetchEntriesSince,
  pushClassSettings,
  pushTeacherBackup,
} from "./sync";
import { todayISO } from "./days";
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
  useClassSettingsSync(configured);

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


/**
 * Keep a linked classroom screen's settings in step with this laptop.
 *
 * They travel in the room state too, but that only moves on Push — so
 * changing what counts as "in the room" left the board splitting the day
 * the old way with nothing to say so. This writes the tiny settings row
 * as soon as anything changes, and the screen picks it up on the poll it
 * already runs.
 */
function useClassSettingsSync(configured: boolean): void {
  const awayRules = usePlanStore((s) => s.awayRules);
  const meetingPanels = usePlanStore((s) => s.meetingPanels);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);
  const specialsDay = specialsDayByDate[todayISO()] || undefined;
  const line = JSON.stringify({ awayRules, meetingPanels, specialsDay });
  const sent = useRef("");

  useEffect(() => {
    if (!configured || sent.current === line) return;
    const cfg = usePlanStore.getState().syncConfig;
    if (!cfg) return;
    // A test schedule must not reach a classroom screen any more than it
    // may reach a para phone.
    if (usePlanStore.getState().activeScenarioId) return;
    sent.current = line;
    void pushClassSettings(cfg, {
      kind: "class-settings",
      awayRules,
      meetingPanels,
      specialsDay,
      updatedAt: new Date().toISOString(),
    }).catch(() => {
      // Let the next change try again rather than going quiet for good.
      sent.current = "";
    });
  }, [configured, line, awayRules, meetingPanels, specialsDay]);
}
