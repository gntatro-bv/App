import { useScheduleStore } from "../../state/useScheduleStore";
import { computeStudentMinuteTotals } from "../../domain/warnings";
import { DAYS } from "../../domain/constants";
import type { DayOfWeek, IEPTargets, ServiceDayTarget } from "../../domain/types";

type PerDayKey = "genEd" | "sped";
type WeeklyKey = "ot" | "speech" | "pt" | "sw";

const PER_DAY_LABELS: Record<PerDayKey, string> = {
  genEd: "Gen-Ed (incl. specials/recess)",
  sped: "SpEd / INT-R",
};

const WEEKLY_LABELS: Record<WeeklyKey, string> = {
  ot: "OT",
  speech: "Speech (SLP)",
  pt: "PT",
  sw: "Social Work",
};

const WEEKLY_TOTAL_KEY: Record<WeeklyKey, "ot" | "speech" | "pt" | "sw"> = {
  ot: "ot",
  speech: "speech",
  pt: "pt",
  sw: "sw",
};

function sumRows(rows: ServiceDayTarget[]): number {
  return rows.reduce((acc, r) => acc + r.minutes, 0);
}

export default function StudentDrawer() {
  const editingId = useScheduleStore((s) => s.ui.editingStudentId);
  const setEditing = useScheduleStore((s) => s.setEditingStudent);
  const student = useScheduleStore((s) =>
    s.roster.students.find((x) => x.id === editingId) || null
  );
  const updateStudent = useScheduleStore((s) => s.updateStudent);
  const removeStudent = useScheduleStore((s) => s.removeStudent);
  const schedule = useScheduleStore((s) => s.schedule);
  const settings = useScheduleStore((s) => s.roster.settings);
  const paras = useScheduleStore((s) => s.roster.paras);
  const slotMin = useScheduleStore((s) => s.appSettings.slotMinutes);

  if (!student) return null;
  const totals = computeStudentMinuteTotals(schedule, student, settings, paras, slotMin);

  function patchIep(patch: Partial<IEPTargets>) {
    if (!student) return;
    updateStudent(student.id, { iep: { ...student.iep, ...patch } });
  }

  function updateRow(key: PerDayKey, index: number, row: ServiceDayTarget) {
    if (!student) return;
    const next = student.iep[key].map((r, i) => (i === index ? row : r));
    patchIep({ [key]: next } as Partial<IEPTargets>);
  }

  function addRow(key: PerDayKey) {
    if (!student) return;
    const used = new Set(student.iep[key].map((r) => r.day));
    const nextDay: DayOfWeek = (DAYS.find((d) => !used.has(d)) as DayOfWeek) ?? "Mon";
    const next: ServiceDayTarget[] = [...student.iep[key], { day: nextDay, minutes: 30 }];
    patchIep({ [key]: next } as Partial<IEPTargets>);
  }

  function removeRow(key: PerDayKey, index: number) {
    if (!student) return;
    const next = student.iep[key].filter((_, i) => i !== index);
    patchIep({ [key]: next } as Partial<IEPTargets>);
  }

  function totalRow(label: string, target: number, actual: number) {
    const d = actual - target;
    const color =
      target === 0 && actual === 0
        ? "text-slate-600"
        : d < 0
          ? "text-err"
          : d > 0
            ? "text-warn"
            : "text-ok";
    return (
      <div className="flex justify-between" key={label}>
        <span>{label}</span>
        <span className={color}>
          {actual} / {target} ({d >= 0 ? "+" : ""}
          {d})
        </span>
      </div>
    );
  }

  return (
    <div className="no-print fixed inset-y-0 right-0 w-[28rem] bg-white border-l shadow-lg p-4 overflow-y-auto z-20">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-lg font-semibold">Edit student</h2>
        <button className="text-slate-500" onClick={() => setEditing(null)}>✕</button>
      </div>
      <label className="block text-sm">
        Name
        <input
          className="mt-1 w-full border rounded px-2 py-1"
          value={student.name}
          onChange={(e) => updateStudent(student.id, { name: e.target.value })}
        />
      </label>
      <label className="block text-sm mt-2">
        Grade
        <input
          className="mt-1 w-full border rounded px-2 py-1"
          value={student.grade}
          onChange={(e) => updateStudent(student.id, { grade: e.target.value })}
        />
      </label>
      <label className="block text-sm mt-2">
        Support level
        <select
          className="mt-1 w-full border rounded px-2 py-1"
          value={student.supportLevel}
          onChange={(e) => updateStudent(student.id, { supportLevel: e.target.value as any })}
        >
          <option value="1:1">1:1</option>
          <option value="small-group">Small group</option>
          <option value="independent">Independent</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm mt-3 bg-amber-50 border border-amber-200 rounded px-2 py-1">
        <input
          type="checkbox"
          checked={student.lunchSupportRequired}
          onChange={(e) =>
            updateStudent(student.id, { lunchSupportRequired: e.target.checked })
          }
        />
        <span>
          Lunch support required
          <span className="block text-xs text-slate-500">
            Warn if this student has no "student-lunch" block on a scheduled day.
          </span>
        </span>
      </label>

      <h3 className="mt-4 font-semibold text-sm">Gen-Ed &amp; SpEd targets (per day)</h3>
      <p className="text-xs text-slate-500 mt-0.5">
        Add a row for each day. Warnings are checked per-day.
      </p>
      {(["genEd", "sped"] as const).map((key) => {
        const rows = student.iep[key];
        const weekly = sumRows(rows);
        return (
          <div key={key} className="mt-3 border rounded p-2 bg-slate-50">
            <div className="flex justify-between items-baseline">
              <span className="text-sm font-medium">{PER_DAY_LABELS[key]}</span>
              <span className="text-xs text-slate-500">= {weekly} min/wk</span>
            </div>
            {rows.length === 0 && (
              <p className="text-xs text-slate-400 mt-1">No scheduled days.</p>
            )}
            {rows.map((r, i) => (
              <div key={i} className="flex gap-2 mt-1 items-center">
                <select
                  className="border rounded px-1 py-0.5 text-sm"
                  value={r.day}
                  onChange={(e) =>
                    updateRow(key, i, { ...r, day: e.target.value as DayOfWeek })
                  }
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  className="flex-1 border rounded px-2 py-0.5 text-sm"
                  value={r.minutes}
                  onChange={(e) =>
                    updateRow(key, i, { ...r, minutes: parseInt(e.target.value) || 0 })
                  }
                />
                <span className="text-xs text-slate-500">min</span>
                <button
                  className="text-xs text-err hover:underline"
                  onClick={() => removeRow(key, i)}
                  title="Remove this row"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              className="mt-2 text-xs px-2 py-0.5 bg-slate-200 hover:bg-slate-300 rounded"
              onClick={() => addRow(key)}
            >
              + Add day
            </button>
          </div>
        );
      })}

      <h3 className="mt-4 font-semibold text-sm">Pull-out services (weekly)</h3>
      <p className="text-xs text-slate-500 mt-0.5">
        Scheduled on any day(s); only the weekly total is checked.
      </p>
      {(["ot", "speech", "pt", "sw"] as const).map((key) => (
        <label key={key} className="flex items-center gap-2 mt-2 text-sm">
          <span className="w-28">{WEEKLY_LABELS[key]}</span>
          <input
            type="number"
            min={0}
            className="flex-1 border rounded px-2 py-1 text-sm"
            value={student.iep[key]}
            onChange={(e) =>
              patchIep({ [key]: parseInt(e.target.value) || 0 } as Partial<IEPTargets>)
            }
          />
          <span className="text-xs text-slate-500">min/wk</span>
        </label>
      ))}

      <h3 className="mt-4 font-semibold text-sm">Current weekly totals</h3>
      <div className="text-sm mt-1 space-y-0.5">
        {totalRow("Gen-Ed (incl. specials/recess)", sumRows(student.iep.genEd), totals.weekly.genEd)}
        {totalRow("SpEd / INT-R", sumRows(student.iep.sped), totals.weekly.sped)}
        {(["ot", "speech", "pt", "sw"] as const).map((k) =>
          totalRow(WEEKLY_LABELS[k], student.iep[k], totals.weekly[WEEKLY_TOTAL_KEY[k]])
        )}
      </div>

      <div className="mt-4 flex justify-between">
        <button
          className="text-sm text-err hover:underline"
          onClick={() => {
            if (confirm(`Delete student ${student.name}?`)) {
              removeStudent(student.id);
              setEditing(null);
            }
          }}
        >
          Delete
        </button>
        <a
          href={`#/print/student/${student.id}`}
          className="text-sm px-3 py-1 bg-slate-900 text-white rounded"
        >
          Print day
        </a>
      </div>
    </div>
  );
}
