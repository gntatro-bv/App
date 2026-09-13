import { useRef, useState } from "react";
import { usePlanStore, type PersistedState } from "../state/usePlanStore";
import { snapshotForExport } from "../lib/snapshot";

/** Download / restore the entire app state as a JSON file, plus the
 * end-of-year resets: clear the roster or blank the program schedule. */
export function BackupControls() {
  const restoreBackup = usePlanStore((s) => s.restoreBackup);
  const clearAllStudents = usePlanStore((s) => s.clearAllStudents);
  const resetSchedule = usePlanStore((s) => s.resetSchedule);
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
    const snapshot = snapshotForExport(raw);
    if (!snapshot) {
      setMessage("Couldn't read the saved data.");
      return;
    }
    const payload = {
      app: "sped-lesson-planner",
      exportedAt: new Date().toISOString(),
      // Photographs of children are deliberately not in here.
      ...(snapshot as object),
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

  const deleteStudents = () => {
    if (
      !confirm(
        "Delete ALL students — the whole roster, their goals, scores, and " +
          "IEP dates, plus their schedule columns?\n\n" +
          "Lesson plans and staff are kept. Save all data to a file FIRST — " +
          "this cannot be undone.",
      )
    )
      return;
    const typed = prompt("Last check — type DELETE to clear the roster:");
    if (typed !== "DELETE") {
      setMessage("Cancelled — nothing was changed.");
      return;
    }
    clearAllStudents();
    setMessage("Roster cleared. Add next year's students when you're ready.");
  };

  const blankSchedule = () => {
    if (
      !confirm(
        "Reset the program schedule back to blank? Every painted block and " +
          "per-date change is cleared.\n\n" +
          "Your students, goals, scores, and lesson plans are kept. Save all " +
          "data to a file first if you want a copy.",
      )
    )
      return;
    resetSchedule();
    setMessage("Program schedule reset to blank.");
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
        onClick={blankSchedule}
        title="Blank the program schedule grid, keeping your students"
        className="ml-auto rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-100"
      >
        ↺ Reset schedule
      </button>
      <button
        onClick={deleteStudents}
        title="Clear the whole roster — for a new school year"
        className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100"
      >
        🗑 Delete all student data
      </button>
      {message && (
        <span className="w-full text-xs text-slate-500">{message}</span>
      )}
    </div>
  );
}
