import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import {
  SETUP_SQL,
  UPGRADE_SQL,
  encodeBoardLink,
  encodeParaLink,
  fetchEntriesSince,
  fetchTeacherBackup,
  newRoomId,
  pushRoomState,
  pushTeacherBackup,
  type RoomState,
} from "../lib/sync";
import { absentIdsOn } from "../lib/absences";
import { fmtWhen, todayISO } from "../lib/days";
import { effectiveDaySchedule, mergeStudentDay } from "../lib/scheduling";
import { serviceLabel } from "../lib/colors";
import { MORSE_SEED } from "../lib/morseSeed";
import type { RoomScheduleBlock } from "../lib/sync";
import type { PersistedState } from "../state/usePlanStore";

/**
 * Teacher-side controls for para sync: Supabase config, room + PIN,
 * the para link, and push/pull. Pushed state = active para names +
 * students' first names/goals only.
 */
export function SyncPanel() {
  const syncConfig = usePlanStore((s) => s.syncConfig);
  const setSyncConfig = usePlanStore((s) => s.setSyncConfig);
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const lastPulledAt = usePlanStore((s) => s.lastPulledAt);
  const applyParaEntries = usePlanStore((s) => s.applyParaEntries);
  const paraHideScored = usePlanStore((s) => s.paraHideScored);
  const setParaHideScored = usePlanStore((s) => s.setParaHideScored);
  const lastAutoSyncAt = usePlanStore((s) => s.lastAutoSyncAt);
  const plans = usePlanStore((s) => s.plans);
  const lastCloudBackupAt = usePlanStore((s) => s.lastCloudBackupAt);
  const setLastCloudBackupAt = usePlanStore((s) => s.setLastCloudBackupAt);
  const restoreBackup = usePlanStore((s) => s.restoreBackup);

  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(syncConfig?.url ?? "");
  const [anonKey, setAnonKey] = useState(syncConfig?.anonKey ?? "");
  const [pin, setPin] = useState(syncConfig?.pin ?? "");
  const [status, setStatus] = useState("");

  const teacherName = staff.find((s) => s.isTeacher)?.name ?? "Teacher";

  const activeParas = staff.filter((s) => s.active && !s.isTeacher);
  const masterSchedule = usePlanStore((s) => s.masterSchedule);
  const scheduleOverrides = usePlanStore((s) => s.scheduleOverrides);

  /** Today's schedule (its per-date override if one exists, else the
   * default weekday), names resolved, tagged with today's date. */
  const buildSchedule = (): RoomState["schedule"] => {
    const date = todayISO();
    const nameOfStaff = (id?: string) =>
      id ? staff.find((s) => s.id === id)?.name : undefined;
    const day = effectiveDaySchedule(masterSchedule, scheduleOverrides, date);
    const roster = students.filter((st) => !st.archived);
    const blocks: (RoomScheduleBlock & { startSlot: number })[] = [];
    for (const st of roster) {
      const slots = day?.[st.id];
      if (!slots) continue;
      for (const b of mergeStudentDay(slots, st.id, MORSE_SEED.slotTimes)) {
        blocks.push({
          time: b.time,
          startSlot: b.startSlot,
          student: st.name,
          activity: b.activity,
          staff: nameOfStaff(b.staffId),
          service: b.service ? serviceLabel[b.service] : undefined,
        });
      }
    }
    blocks.sort((a, b) => a.startSlot - b.startSlot);
    const staffColors = Object.fromEntries(
      staff.map((s) => [s.name, s.color]),
    );
    return {
      date,
      blocks: blocks.map(({ startSlot: _s, ...rest }) => rest),
      staffColors,
    };
  };

  const buildRoomState = (): RoomState => ({
    pin: syncConfig?.pin ?? pin,
    // Travels with the room so the para page can name who to go ask.
    teacherName: staff.find((s) => s.isTeacher)?.name,
    paras: activeParas.map((s) => s.name),
    paraPins: Object.fromEntries(
      activeParas
        .filter((s) => s.pin?.trim())
        .map((s) => [s.name, s.pin!.trim()]),
    ),
    students: students
      .filter((st) => !st.archived)
      .map((st) => ({
      id: st.id,
      name: st.name,
      // Drop teacher-only goals; tag each with when it was last assessed so
      // the para page can float the least-recently-scored goal to the top.
      goals: st.goals
        // Timed counts are teacher-run with the in-app timer; they never
        // go to the para page even without the "me only" checkbox.
        .filter((g) => !g.teacherOnly && g.type !== "count")
        .map((g) => {
          const dates = Object.keys(st.data?.[g.id] ?? {}).sort();
          const lastAssessed =
            dates.length > 0 ? dates[dates.length - 1] : undefined;
          return { ...g, lastAssessed };
        }),
      pt: st.ptEnabled && st.ptItems?.length ? st.ptItems : undefined,
      ot: st.otEnabled && st.otItems?.length ? st.otItems : undefined,
      slp: st.slpEnabled && st.slpItems?.length ? st.slpItems : undefined,
    })),
    pushedAt: new Date().toISOString(),
    hideScored: paraHideScored,
    absentToday: absentIdsOn(todayISO(), plans),
    schedule: buildSchedule(),
  });

  const save = () => {
    if (!url.trim() || !anonKey.trim() || !pin.trim()) {
      setStatus("Fill in the Supabase URL, anon key, and a PIN first.");
      return;
    }
    setSyncConfig({
      url: url.trim(),
      anonKey: anonKey.trim(),
      pin: pin.trim(),
      roomId: syncConfig?.roomId ?? newRoomId(),
      backupId: syncConfig?.backupId ?? newRoomId(),
    });
    setStatus("Saved. Now push to make the room live.");
  };

  const backupNow = async () => {
    if (!syncConfig) return;
    // Older saved configs predate backups — mint the private id once.
    const cfg = syncConfig.backupId
      ? syncConfig
      : { ...syncConfig, backupId: newRoomId() };
    if (cfg !== syncConfig) setSyncConfig(cfg);
    setStatus("Backing up…");
    try {
      const raw = localStorage.getItem("lesson-plan-app");
      if (!raw) throw new Error("nothing to back up");
      await pushTeacherBackup(cfg, cfg.backupId!, JSON.parse(raw));
      setLastCloudBackupAt(new Date().toISOString());
      setStatus("Backed up to the cloud. ✓");
    } catch (err) {
      setStatus(`Backup failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const restoreFromCloud = async () => {
    if (!syncConfig?.backupId) {
      setStatus("No cloud backup exists yet — press Back up now first.");
      return;
    }
    setStatus("Checking for a backup…");
    try {
      const backup = await fetchTeacherBackup(syncConfig, syncConfig.backupId);
      if (!backup) {
        setStatus("No cloud backup found yet.");
        return;
      }
      if (
        !confirm(
          `Replace EVERYTHING in this app with the cloud backup from ${fmtWhen(backup.savedAt)}?\n\nAnything changed since then will be lost.`,
        )
      )
        return setStatus("Restore cancelled.");
      const payload = backup.payload as { state?: PersistedState };
      if (!payload?.state?.students) throw new Error("backup unreadable");
      restoreBackup(payload.state);
      setStatus(`Restored from the ${fmtWhen(backup.savedAt)} backup. ✓`);
    } catch (err) {
      setStatus(`Restore failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const push = async () => {
    if (!syncConfig) return;
    setStatus("Pushing…");
    try {
      await pushRoomState(syncConfig, buildRoomState());
      setStatus("Pushed — paras now see the current names and goals.");
    } catch (err) {
      setStatus(`Push failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const pull = async () => {
    if (!syncConfig) return;
    setStatus("Checking for new scores…");
    try {
      const entries = await fetchEntriesSince(syncConfig, lastPulledAt);
      const fromParas = entries.filter((e) => e.para_name !== teacherName);
      applyParaEntries(entries, teacherName);
      setStatus(
        fromParas.length === 0
          ? "No new scores."
          : `Merged ${fromParas.length} new score${fromParas.length === 1 ? "" : "s"} from paras.`,
      );
    } catch (err) {
      setStatus(`Pull failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setStatus(`${label} copied.`);
  };

  const boardLink = syncConfig
    ? encodeBoardLink(syncConfig, window.location.href.split("#")[0])
    : "";
  const paraLink = syncConfig
    ? encodeParaLink(
        syncConfig,
        window.location.href.split("#")[0],
      )
    : "";

  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-white shadow-sm">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left"
      >
        <span className="text-sm font-semibold">
          🔗 Para sync{" "}
          {syncConfig ? (
            <span className="ml-1 rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
              configured
            </span>
          ) : (
            <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
              not set up
            </span>
          )}
        </span>
        <span className="text-slate-400">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 py-3">
          {status && (
            <p className="mb-2 rounded bg-indigo-50 px-2 py-1 text-sm text-indigo-800">
              {status}
            </p>
          )}

          <ol className="mb-3 list-inside list-decimal text-sm text-slate-600">
            <li>
              Create a free project at supabase.com, open the SQL editor, and{" "}
              <button
                onClick={() => copy(SETUP_SQL, "Setup SQL")}
                className="text-indigo-600 underline"
              >
                copy this setup snippet
              </button>{" "}
              into it (run once).
            </li>
            <li>
              Paste the project's URL and anon (public) key below, pick a
              short PIN, and Save.
            </li>
            <li>Push, then send paras the link + tell them the PIN.</li>
          </ol>

          {syncConfig && (
            <p className="mb-3 rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
              Set up before July 2026? Run{" "}
              <button
                onClick={() => copy(UPGRADE_SQL, "Upgrade SQL")}
                className="text-indigo-600 underline"
              >
                this one-line upgrade
              </button>{" "}
              once in the Supabase SQL editor so trial counts (2/3) and para
              notes sync too. Until then scores still save — just without
              those extras.
            </p>
          )}

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col text-xs text-slate-600">
              Supabase URL
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="w-64 rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="flex flex-col text-xs text-slate-600">
              Anon key
              <input
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="eyJ…"
                className="w-64 rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="flex flex-col text-xs text-slate-600">
              Room PIN
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="e.g. 4217"
                className="w-24 rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <button
              onClick={save}
              className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
            >
              Save
            </button>
          </div>

          {syncConfig && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <button
                onClick={push}
                className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                ⬆ Push names & goals
              </button>
              <button
                onClick={pull}
                className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                ⬇ Pull now
              </button>
              <button
                onClick={() => copy(paraLink, "Para link")}
                className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
              >
                🔗 Copy para link
              </button>
              <button
                onClick={() => copy(boardLink, "Schedule board link")}
                title="A no-login, view-only link to today's schedule grid — for RSPs, office, subs. Push to update it."
                className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
              >
                📺 Copy schedule board link
              </button>
              <span className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                ⟳ Auto-syncs every 2 min
                {lastAutoSyncAt ? ` · last ${lastAutoSyncAt}` : ""}
              </span>
              <span className="w-full text-xs text-slate-500">
                Scores pull in automatically while this app is open — no need
                to click. Push again whenever you check/uncheck paras or
                change goals. The link never contains the PIN — share that
                separately.
              </span>
              <label className="flex w-full items-center gap-2 pt-1 text-sm">
                <input
                  type="checkbox"
                  checked={paraHideScored}
                  onChange={(e) => {
                    setParaHideScored(e.target.checked);
                    setStatus("Changed — Push to update the para screens.");
                  }}
                  className="h-4 w-4 accent-indigo-600"
                />
                Paras see goals someone already scored today in a separate
                "done" section (prevents double entries)
              </label>
              <p className="w-full rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
                🔒 Give each para a personal PIN next to their name in the{" "}
                <a href="#/schedule" className="text-indigo-600 underline">
                  Staff panel
                </a>
                , then Push. They type it once on their own phone so no one
                logs scores under someone else's name.
              </p>

              <div className="flex w-full flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                <span className="text-xs font-semibold text-slate-700">
                  ☁ Cloud backup
                </span>
                <span className="text-xs text-slate-500">
                  {lastCloudBackupAt
                    ? `Last backup ${fmtWhen(lastCloudBackupAt)} · runs automatically once a day`
                    : "Runs automatically once a day while the app is open"}
                </span>
                <button
                  onClick={backupNow}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                >
                  Back up now
                </button>
                <button
                  onClick={restoreFromCloud}
                  className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                >
                  Restore from backup…
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
