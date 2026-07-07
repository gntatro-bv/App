import { useRef, useState } from "react";
import { usePlanStore, type PersistedState } from "../state/usePlanStore";

/** Download / restore the entire app state as a JSON file. */
export function BackupControls() {
  const restoreBackup = usePlanStore((s) => s.restoreBackup);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  const download = () => {
    const {
      plans,
      students,
      masterSchedule,
      classInfo,
      calendar,
      courses,
      templates,
      staff,
      scheduleOverrides,
    } = usePlanStore.getState();
    const payload = {
      app: "sped-lesson-planner",
      version: 6,
      exportedAt: new Date().toISOString(),
      state: {
        plans,
        students,
        masterSchedule,
        classInfo,
        calendar,
        courses,
        templates,
        staff,
        scheduleOverrides,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sped-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage("Backup downloaded.");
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
        ⬇ Download backup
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
      {message && <span className="text-xs text-slate-500">{message}</span>}
    </div>
  );
}
