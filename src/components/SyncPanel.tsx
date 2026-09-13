import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { ClassLinkPanel } from "./ClassLinkPanel";
import { dropClassPhotos, sendClassPhotos } from "../lib/classLink";
import {
  MIRROR_NAME,
  SETUP_SQL,
  UPGRADE_SQL,
  encodeBoardLink,
  encodeParaLink,
  fetchEntriesSince,
  fetchTeacherBackup,
  deleteRoom,
  newRoomId,
  pushRoomState,
  pushTeacherBackup,
} from "../lib/sync";
import { fmtWhen } from "../lib/days";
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

  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(syncConfig?.url ?? "");
  const [anonKey, setAnonKey] = useState(syncConfig?.anonKey ?? "");
  const [pin, setPin] = useState(syncConfig?.pin ?? "");
  const [status, setStatus] = useState("");
  const { buildRoomState, pushPhotos, dropPhotos, blocked } = usePushRoom();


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
    if (!syncConfig) return;
    setStatus("Checking for new scores…");
    try {
      const entries = await fetchEntriesSince(syncConfig, lastPulledAt);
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
    if (!syncConfig) return;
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
    if (!syncConfig) return;
    if (
      !confirm(
        "Issue a new para link?\n\nEvery link already sent out STOPS WORKING, including the schedule board link. You'll need to send the new one to each para.",
      )
    )
      return;
    const oldRoom = syncConfig.roomId;
    const next = {
      ...syncConfig,
      roomId: newRoomId(),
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
              <span className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                ⟳ Auto-syncs every 2 min
                {lastAutoSyncAt ? ` · last ${lastAutoSyncAt}` : ""}
              </span>
              {syncConfig && <div className="w-full"><ClassLinkPanel cfg={syncConfig} /></div>}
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
