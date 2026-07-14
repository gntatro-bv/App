import { useRef, useState } from "react";
import { usePlanStore, type PersistedState } from "../state/usePlanStore";

/** Download / restore the entire app state as a JSON file. */
export function BackupControls() {
  const restoreBackup = usePlanStore((s) => s.restoreBackup);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  const download = () => {
    // The complete persisted snapshot — every plan, student, score, and
    // setting — exactly as the app stores it, so a restore is lossless.
    const raw = localStorage.getItem("lesson-plan-app");
    if (!raw) {
      setMessage("Nothing to save yet.");
      return;
    }
    const payload = {
      app: "sped-lesson-planner",
      exportedAt: new Date().toISOString(),
      ...JSON.parse(raw),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sped-planner-all-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage("All data saved to a file. Keep it somewhere safe!");
  };

  const deleteAll = () => {
    if (
      !confirm(
        "Delete ALL data from this device? Every plan, student, score, " +
          "schedule, and setting will be wiped for the new school year.\n\n" +
          "Save all data to a file FIRST — this cannot be undone.",
      )
    )
      return;
    const typed = prompt('Last check — type DELETE to wipe everything:');
    if (typed !== "DELETE") {
      setMessage("Delete cancelled — nothing was changed.");
      return;
    }
    localStorage.removeItem("lesson-plan-app");
    window.location.hash = "#/";
    window.location.reload();
  };

  const restore = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const state: Partial<PersistedState> = parsed.state ?? parsed;
      if (!Array.isArray(state.plans) || !Array.isArray(state.students)) {
        throw new Error("Not a planner backup file");
      }
      if (
        !confirm(
          `Restore backup from ${parsed.exportedAt?.slice(0, 10) ?? "unknown date"}? ` +
            `This replaces everything currently in the app ` +
            `(${state.plans.length} plans, ${state.students.length} students).`,
        )
      )
        return;
      restoreBackup(state as PersistedState);
      setMessage("Backup restored.");
    } catch (err) {
      setMessage(
        `Couldn't restore: ${err instanceof Error ? err.message : "invalid file"}.`,
      );
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={download}
        className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
      >
        ⬇ Save all data
      </button>
      <button
        onClick={() => fileRef.current?.click()}
        className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
      >
        ⬆ Restore from file
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) restore(f);
          e.target.value = "";
        }}
      />
      <button
        onClick={deleteAll}
        title="Wipe everything on this device — for resetting before a new school year"
        className="ml-auto rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100"
      >
        🗑 Delete all data
      </button>
      {message && (
        <span className="w-full text-xs text-slate-500">{message}</span>
      )}
    </div>
  );
}
