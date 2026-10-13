import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { ClassLinkPanel } from "./ClassLinkPanel";
import { dropClassPhotos, sendClassPhotos } from "../lib/classLink";
import {
  CLEANUP_SQL,
  MIRROR_NAME,
  SETUP_SQL,
  encodeBoardLink,
  encodeParaLink,
  fetchEntriesForDate,
  fetchEntriesSince,
  type ParaEntry,
  fetchTeacherBackup,
  deleteRoom,
  freshKeys,
  isSealed,
  newRoomId,
  pushRoomState,
  pushTeacherBackup,
  roundKeysOf,
  type SyncConfig,
} from "../lib/sync";
import { newKeyString } from "../lib/lockbox";
import { snapshotForExport } from "../lib/snapshot";
import { fmtWhen, todayISO } from "../lib/days";
import type { PersistedState } from "../state/usePlanStore";
import { usePushRoom } from "../state/usePushRoom";

/**
 * Teacher-side controls for para sync: Supabase config, room + PIN,
 * the para link, and push/pull. Pushed state = active para names +
 * students' first names/goals only.
 */
export function SyncPanel() {
  const syncConfig = usePlanStore((s) => s.syncConfig);
  const setSyncConfig = usePlanStore((s) => s.setSyncConfig);
  const lastPulledAt = usePlanStore((s) => s.lastPulledAt);
  const applyParaEntries = usePlanStore((s) => s.applyParaEntries);
  const paraHideScored = usePlanStore((s) => s.paraHideScored);
  const setParaHideScored = usePlanStore((s) => s.setParaHideScored);
  const lastAutoSyncAt = usePlanStore((s) => s.lastAutoSyncAt);
  const lastCloudBackupAt = usePlanStore((s) => s.lastCloudBackupAt);
  const classLink = usePlanStore((s) => s.classLink);
  const studentPhotos = usePlanStore((s) => s.studentPhotos);
  const staffPhotos = usePlanStore((s) => s.staffPhotos);
  const students = usePlanStore((s) => s.students);
  const staffRoster = usePlanStore((s) => s.staff);
  const setLastCloudBackupAt = usePlanStore((s) => s.setLastCloudBackupAt);
  const restoreBackup = usePlanStore((s) => s.restoreBackup);
  const rubricRounds = usePlanStore((s) => s.rubricRounds);
  const syncPaused = usePlanStore((s) => s.syncPaused);
  const setSyncPaused = usePlanStore((s) => s.setSyncPaused);
  const sealed = isSealed(syncConfig);

  /** The off switch. Nothing is deleted: what is already up there stays
   * encrypted, and turning it back on picks up where it left off. */
  const turnOff = () => {
    if (
      !confirm(
        "Turn cloud sync off?\n\nNothing will be sent from this laptop or fetched to it — no scores pulled, no pushes, no daily backup. Para phones and the board stop updating.\n\nWhat is already in the cloud stays there, encrypted. To remove it entirely, delete the project in Supabase.",
      )
    )
      return;
    setSyncPaused(true);
    setStatus("Cloud sync is off. Everything stays on this laptop.");
  };

  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(syncConfig?.url ?? "");
  const [anonKey, setAnonKey] = useState(syncConfig?.anonKey ?? "");
  const [pin, setPin] = useState(syncConfig?.pin ?? "");
  const [status, setStatus] = useState("");
  const [recoverDate, setRecoverDate] = useState(() => todayISO());
  const [preview, setPreview] = useState<{
    date: string;
    rows: ParaEntry[];
  } | null>(null);
  const { buildRoomState, buildSchedule, pushPhotos, dropPhotos, blocked } =
    usePushRoom();


  const save = () => {
    if (!url.trim() || !anonKey.trim() || !pin.trim()) {
      setStatus("Fill in the Supabase URL, anon key, and a PIN first.");
      return;
    }
    const fields = { url: url.trim(), anonKey: anonKey.trim(), pin: pin.trim() };
    if (syncConfig && !sealed) {
      // Still the old kind: keep it as it is until the security update
      // below replaces it, so nothing is sent from it in the meantime.
      setSyncConfig({ ...syncConfig, ...fields });
      setStatus("Saved. Now finish the security update below.");
      return;
    }
    setSyncConfig(
      syncConfig ? { ...syncConfig, ...fields } : { ...fields, ...freshKeys() },
    );
    setStatus("Saved. Now push to make the room live.");
  };

  /**
   * Move a room set up before encryption onto the sealed tables.
   *
   * It is a new room, with new keys, rather than the old one re-sealed:
   * every link handed out so far carries the old room id and no key, and
   * the old room's rows sit in tables that anyone with one of those links
   * could read. So everything goes up again, sealed, under ids none of
   * the old links know — and the old links simply stop working, which is
   * the point.
   */
  const upgrade = async () => {
    if (!syncConfig) return;
    if (blocked === "test-schedule") {
      setStatus("Switch back to the real schedule first — a test week must not be sent.");
      return;
    }
    const next: SyncConfig = {
      ...syncConfig,
      ...freshKeys(),
      sessionEpoch: (syncConfig.sessionEpoch ?? 0) + 1,
    };
    setStatus("Moving to encrypted sync…");
    try {
      await pushRoomState(next, {
        ...buildRoomState(syncConfig.pin),
        sessionEpoch: next.sessionEpoch,
      });
    } catch (err) {
      setStatus(
        `Nothing was changed: ${err instanceof Error ? err.message : "error"}. Run step 1 in Supabase, then try again.`,
      );
      return;
    }
    try {
      await pushPhotos(next);
      if (classLink)
        await sendClassPhotos(
          next,
          classLink.passcode,
          { ...studentPhotos, ...staffPhotos },
          classroomFaces(),
        );
      const raw = localStorage.getItem("lesson-plan-app");
      const payload = raw ? snapshotForExport(raw) : null;
      if (payload) {
        await pushTeacherBackup(next, payload);
        setLastCloudBackupAt(new Date().toISOString());
      }
      setSyncConfig(next);
      usePlanStore.getState().setScheduleSync(JSON.stringify(buildSchedule()));
      setStatus(
        "Encrypted sync is on. Every old link has stopped working — copy the new para and board links below and send them out." +
          (rubricRounds.some((r) => r.sentAt)
            ? " Rubric rounds need Send again before their links work."
            : ""),
      );
    } catch (err) {
      // The room is up; the rest is retried by the next push or backup.
      setSyncConfig(next);
      setStatus(
        `Encrypted sync is on, but not everything went up yet (${err instanceof Error ? err.message : "error"}). Press Push to finish.`,
      );
    }
  };

  const backupNow = async () => {
    if (!isSealed(syncConfig)) return;
    setStatus("Backing up…");
    try {
      const raw = localStorage.getItem("lesson-plan-app");
      const payload = raw ? snapshotForExport(raw) : null;
      if (!payload) throw new Error("nothing to back up");
      await pushTeacherBackup(syncConfig, payload);
      setLastCloudBackupAt(new Date().toISOString());
      setStatus("Backed up to the cloud. ✓");
    } catch (err) {
      setStatus(`Backup failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const restoreFromCloud = async () => {
    if (!isSealed(syncConfig)) {
      setStatus("No cloud backup exists yet — press Back up now first.");
      return;
    }
    setStatus("Checking for a backup…");
    try {
      const backup = await fetchTeacherBackup(syncConfig);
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

  /**
   * Put a day's scores back from the cloud.
   *
   * The entries table is append-only and insert-only — nothing in the
   * app can delete a row from it — so every score anyone entered on a
   * given day is still up there even if this device's copy of it is
   * not. The ordinary pull cannot bring them back: it asks only for
   * rows newer than the last one merged, and it deliberately skips the
   * teacher's own mirrored scores so they do not double up. This asks
   * for one whole date and merges all of it, the teacher's own
   * included.
   *
   * It only ever writes what the cloud holds; it clears nothing.
   */
  /**
   * Look before merging.
   *
   * The first version of this only had the merge, behind a confirm, and
   * it went unused: a button called "put a day back" reads like a
   * rollback, and nobody presses a rollback on a day they cannot see.
   * So the default action shows what is actually up there — child, goal,
   * value, who logged it, when — beside what this device currently has,
   * and merging is a second, deliberate press.
   */
  const lookAtDay = async (date: string) => {
    if (!isSealed(syncConfig)) return;
    setStatus(`Looking for everything logged on ${date}…`);
    setPreview(null);
    try {
      const rows = await fetchEntriesForDate(
        { ...syncConfig, roundKeys: roundKeysOf(rubricRounds) },
        date,
      );
      if (rows.length === 0) {
        setStatus(
          `Nothing in the cloud for ${date}. If scores were entered on a device that never got online, they never reached it.`,
        );
        return;
      }
      setPreview({ date, rows });
      const mine = rows.filter((e) => e.para_name === MIRROR_NAME).length;
      setStatus(
        `${rows.length} score${rows.length === 1 ? "" : "s"} logged on ${date} — ${mine} of mine, ${rows.length - mine} from paras.`,
      );
    } catch (err) {
      setStatus(`Could not look: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  /** Merge what the preview is showing. Only that date; only additions. */
  const mergeDay = () => {
    if (!preview) return;
    // The mirror name is plumbing, not a person: blanking it leaves the
    // score attributed to nobody, which is what a teacher-entered score
    // looks like everywhere else.
    applyParaEntries(
      preview.rows.map((e) =>
        e.para_name === MIRROR_NAME ? { ...e, para_name: "" } : e,
      ),
    );
    setStatus(
      `Put back ${preview.rows.length} score${preview.rows.length === 1 ? "" : "s"} for ${preview.date}. Nothing on any other date was touched. ✓`,
    );
    setPreview(null);
  };

  const push = async () => {
    if (!isSealed(syncConfig)) return;
    if (blocked === "test-schedule") {
      setStatus(
        "Not while a test schedule is open — paras would get a day that isn't happening. Switch back to the real schedule first.",
      );
      return;
    }
    setStatus("Pushing…");
    try {
      await pushRoomState(syncConfig, buildRoomState(pin));
      // Photos live in their own rows; without this the panel's push
      // would leave every ⓘ sheet empty.
      await pushPhotos();
      setStatus("Pushed — paras now see the current names and goals.");
    } catch (err) {
      setStatus(`Push failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  const pull = async () => {
    if (!isSealed(syncConfig)) return;
    setStatus("Checking for new scores…");
    try {
      const entries = await fetchEntriesSince(
        { ...syncConfig, roundKeys: roundKeysOf(rubricRounds) },
        lastPulledAt,
      );
      // Only the teacher's own mirrored Data Tracker scores are skipped —
      // anything they logged from the para page has to merge back.
      const fromParas = entries.filter((e) => e.para_name !== MIRROR_NAME);
      applyParaEntries(entries, MIRROR_NAME);
      setStatus(
        fromParas.length === 0
          ? "No new scores."
          : `Merged ${fromParas.length} new score${fromParas.length === 1 ? "" : "s"} from paras.`,
      );
    } catch (err) {
      setStatus(`Pull failed: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  /** Bump the epoch and push: every para device re-enters PIN and name.
   *  The link keeps working — this is the "someone shouldn't be in" case
   *  where re-issuing links to everyone would be overkill. */
  const signOutParas = async () => {
    if (!isSealed(syncConfig)) return;
    if (
      !confirm(
        "Sign every para out?\n\nEach device re-enters the room PIN and picks their name again. The link they already have keeps working.",
      )
    )
      return;
    const next = { ...syncConfig, sessionEpoch: (syncConfig.sessionEpoch ?? 0) + 1 };
    setStatus("Signing everyone out…");
    try {
      await pushRoomState(next, {
        ...buildRoomState(pin),
        sessionEpoch: next.sessionEpoch,
      });
      setSyncConfig(next);
      setStatus("Everyone signed out — devices re-gate next time they open.");
    } catch (err) {
      setStatus(`Couldn't sign out: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  /** Move to a brand-new room and delete the old one, so every link
   *  already handed out stops resolving. */
  const newParaLink = async () => {
    if (!isSealed(syncConfig)) return;
    if (
      !confirm(
        "Issue a new para link?\n\nEvery link already sent out STOPS WORKING, including the schedule board link. You'll need to send the new one to each para.",
      )
    )
      return;
    const oldRoom = syncConfig.roomId;
    // New keys as well as a new room: anyone who kept an old link also
    // kept its keys, and those must open nothing new.
    const next = {
      ...syncConfig,
      roomId: newRoomId(),
      roomKey: newKeyString(),
      viewKey: newKeyString(),
      sessionEpoch: (syncConfig.sessionEpoch ?? 0) + 1,
    };
    setStatus("Issuing a new link…");
    try {
      await pushRoomState(next, {
        ...buildRoomState(pin),
        sessionEpoch: next.sessionEpoch,
      });
      // The photo rows are keyed by room id, so a new room has none of
      // them yet — re-upload before telling anyone the link is ready.
      await pushPhotos(next);
      // Classroom faces are keyed by room id AND sealed with it, so they
      // have to be re-sealed as well as re-sent, or the new screen would
      // quietly fall back to initials.
      if (classLink)
        await sendClassPhotos(
          next,
          classLink.passcode,
          { ...studentPhotos, ...staffPhotos },
          classroomFaces(),
        );
      setSyncConfig(next);
      // Best effort: the new room already works even if this fails.
      try {
        await dropPhotos(next, oldRoom);
        if (classLink) await dropClassPhotos(next, oldRoom, classroomFaces());
        await deleteRoom(next, oldRoom);
        setStatus("New link issued and the old one deleted — copy it below and send it out.");
      } catch {
        setStatus(
          "New link issued — copy it below. The old room could not be deleted; delete its row in Supabase to be sure.",
        );
      }
    } catch (err) {
      setStatus(`Couldn't issue a link: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  /** Everyone the classroom screen could draw a face for. */
  const classroomFaces = () => [
    ...students.filter((s) => !s.archived).map((s) => s.id),
    ...staffRoster.map((s) => s.id),
  ];

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setStatus(`${label} copied.`);
  };

  const boardLink = sealed
    ? encodeBoardLink(syncConfig, window.location.href.split("#")[0])
    : "";
  const paraLink = sealed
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
          {sealed && syncPaused ? (
            <span
              data-sync-off-badge
              className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700"
            >
              sync off
            </span>
          ) : sealed ? (
            <span className="ml-1 rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
              🔒 encrypted
            </span>
          ) : syncConfig ? (
            <span
              data-needs-upgrade
              className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs font-medium text-rose-700"
            >
              security update needed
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

          {syncConfig && !sealed ? (
            <div
              data-upgrade
              className="mb-3 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
            >
              <p className="mb-2 font-semibold">
                Para sync is paused until this security update is done.
              </p>
              <p className="mb-2">
                The way sync was first set up, anyone holding one of your
                links could read every record in the database — including
                the daily backup of this whole app. Nothing is being sent
                until you finish these two steps. Afterwards everything in
                the cloud is encrypted, and each link only opens what its
                own screen shows.
              </p>
              <ol className="mb-2 list-inside list-decimal space-y-1">
                <li>
                  In Supabase, open the SQL editor,{" "}
                  <button
                    onClick={() => copy(SETUP_SQL, "Setup script")}
                    className="font-medium text-indigo-700 underline"
                  >
                    copy this setup script
                  </button>
                  , paste it in and press Run. It closes the old tables to
                  everyone and sets up encrypted ones. It deletes nothing.
                </li>
                <li>
                  <button
                    data-upgrade-go
                    onClick={upgrade}
                    className="rounded bg-rose-700 px-3 py-1 font-medium text-white hover:bg-rose-800"
                  >
                    Switch to encrypted sync
                  </button>{" "}
                  — makes a new room and sends everything up sealed. Every
                  link you've sent out stops working; send the new ones.
                </li>
              </ol>
            </div>
          ) : (
            <ol className="mb-3 list-inside list-decimal text-sm text-slate-600">
              <li>
                Create a free project at supabase.com, open the SQL editor, and{" "}
                <button
                  onClick={() => copy(SETUP_SQL, "Setup script")}
                  className="text-indigo-600 underline"
                >
                  copy this setup script
                </button>{" "}
                into it (run once).
              </li>
              <li>
                Paste the project's URL and anon (public) key below, pick a
                short PIN, and Save.
              </li>
              <li>Push, then send paras the link + tell them the PIN.</li>
            </ol>
          )}

          {sealed && (
            <p className="mb-3 rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
              🔒 Everything sent to the cloud is encrypted on this laptop
              first; the keys are in your links, never on the server. Set
              up before the security update? Once the new links work,{" "}
              <button
                data-cleanup-sql
                onClick={() => copy(CLEANUP_SQL, "Clean-up script")}
                className="text-indigo-600 underline"
              >
                copy this clean-up script
              </button>{" "}
              and run it in Supabase to delete the old unencrypted copies.
              It cannot be undone — every score is already on this laptop
              and in the encrypted backup.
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

          {sealed && syncPaused && (
            <div
              data-sync-off
              className="mt-3 rounded border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700"
            >
              <p className="mb-2">
                <b>Cloud sync is off.</b> Nothing is sent from this laptop or
                fetched to it, and para phones and the board are not being
                updated. Everything you do stays on this laptop. What was
                sent before stays in the cloud, encrypted — delete the
                Supabase project to remove it entirely.
              </p>
              <button
                data-sync-on
                onClick={() => {
                  setSyncPaused(false);
                  setStatus("Cloud sync is back on. Scores pull in and the board updates again.");
                }}
                className="rounded bg-slate-800 px-3 py-1.5 font-medium text-white hover:bg-slate-900"
              >
                Turn cloud sync back on
              </button>
            </div>
          )}

          {sealed && !syncPaused && (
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
                onClick={signOutParas}
                title="Every para device re-enters the PIN and picks their name again. The link keeps working."
                className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-100"
              >
                🚪 Sign all paras out
              </button>
              <button
                onClick={newParaLink}
                title="Move to a new room and delete the old one. Every link already sent out stops working."
                className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100"
              >
                ♻ New para link
              </button>
              <button
                onClick={() => copy(boardLink, "Schedule board link")}
                title="A no-login, view-only link to today's schedule grid — for RSPs, office, subs. Push to update it."
                className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
              >
                📺 Copy schedule board link
              </button>
              <div className="w-full rounded border border-amber-200 bg-amber-50/70 px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-amber-900">
                    ⟲ A day's scores, from the cloud
                  </span>
                  <input
                    type="date"
                    data-recover-date
                    value={recoverDate}
                    onChange={(e) => {
                      setRecoverDate(e.target.value);
                      setPreview(null);
                    }}
                    className="rounded border border-amber-300 px-2 py-1 text-sm"
                  />
                  <button
                    data-recover-look
                    onClick={() => lookAtDay(recoverDate)}
                    className="rounded bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
                  >
                    Show me what's up there
                  </button>
                </div>
                <div className="mt-1 text-xs text-amber-800">
                  Nothing can delete a logged score, so a day that vanished
                  from this device is still in the cloud.{" "}
                  <b>
                    This reads one date only. It cannot change any other day,
                    and it never removes anything.
                  </b>
                </div>
                {preview && (
                  <div className="mt-2 rounded border border-amber-200 bg-white p-2">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="text-left text-slate-500">
                          <th className="py-1 pr-2">Child</th>
                          <th className="py-1 pr-2">Goal</th>
                          <th className="py-1 pr-2 text-right">In the cloud</th>
                          <th className="py-1 pr-2 text-right">Here now</th>
                          <th className="py-1 pr-2">Logged by</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((e, i) => {
                          const st = students.find((x) => x.id === e.student_id);
                          const goal = st?.goals.find((g) => g.id === e.goal_id);
                          const here = st?.data?.[e.goal_id]?.[preview.date];
                          const same = here === e.value;
                          return (
                            <tr key={i} data-preview-row className="border-t border-slate-100">
                              <td className="py-1 pr-2">{st?.name ?? e.student_id}</td>
                              <td className="py-1 pr-2">{goal?.label ?? e.goal_id}</td>
                              <td className="py-1 pr-2 text-right font-semibold tabular-nums">
                                {e.value}
                                {e.correct != null && e.attempts != null
                                  ? ` (${e.correct}/${e.attempts})`
                                  : ""}
                              </td>
                              <td
                                className={`py-1 pr-2 text-right tabular-nums ${
                                  same ? "text-slate-400" : "font-semibold text-rose-700"
                                }`}
                              >
                                {here === undefined ? "—" : here}
                              </td>
                              <td className="py-1 pr-2 text-slate-500">
                                {e.para_name === MIRROR_NAME ? "me" : e.para_name}
                                {e.note ? ` · 📝 ${e.note}` : ""}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        data-recover-merge
                        onClick={mergeDay}
                        className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
                      >
                        Put these back
                      </button>
                      <button
                        onClick={() => setPreview(null)}
                        className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                      >
                        Leave it
                      </button>
                      <span className="text-xs text-slate-500">
                        Anything in red differs from what this device has —
                        putting them back replaces those with what was
                        actually logged at the time.
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <button
                data-sync-off-button
                onClick={turnOff}
                title="Stop everything going to or from the cloud. Nothing is deleted."
                className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
              >
                ⏻ Turn cloud sync off
              </button>
              <span className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                ⟳ Auto-syncs every 2 min
                {lastAutoSyncAt ? ` · last ${lastAutoSyncAt}` : ""}
              </span>
              <div className="w-full"><ClassLinkPanel cfg={syncConfig} /></div>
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
