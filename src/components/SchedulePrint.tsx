import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import {
  ABSENT_COLOR,
  RELATED_SERVICE_COLOR,
  scheduleCellColor,
  serviceLabel,
} from "../lib/colors";
import { dayLabel, todayDayKey, todayISO } from "../lib/days";
import { MORSE_SEED } from "../lib/morseSeed";
import {
  dayKeyOf,
  effectiveDaySchedule,
  formatDate,
} from "../lib/scheduling";

/**
 * One-page printable day schedule (override-aware) with the color key.
 * A real page instead of a mode switch, so "Print today" always lands
 * somewhere visibly printable.
 */
export function SchedulePrint({ date }: { date?: string }) {
  const students = usePlanStore((s) => s.students);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const staff = usePlanStore((s) => s.staff);
  const buses = usePlanStore((s) => s.buses);

  const day = date ?? todayISO();
  const weekday = dayKeyOf(day) ?? todayDayKey();
  const grid = effectiveDaySchedule(schedule, overrides, day) ?? schedule[weekday];
  const modified = !!overrides[day];
  const activeStaff = staff.filter((s) => s.active);

  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [day]);

  return (
    <div className="mx-auto max-w-[1400px] p-3 print:p-0">
      {/* Scale the sheet down slightly in print so the schedule, key, and
          bus list always land together on ONE page. */}
      <style>{`@media print { .sched-fit { zoom: 0.85; } }`}</style>
      <header className="mb-2 flex items-center justify-between gap-2 no-print">
        <a
          href="#/schedule"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Back to editing
        </a>
        <button
          onClick={() => window.print()}
          className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          🖨 Print
        </button>
      </header>

      <div className="sched-fit">
      <h1 className="mb-1 text-lg font-bold">
        Program Schedule — {dayLabel(weekday)}, {formatDate(day)}
        {modified && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
            ✎ modified from default
          </span>
        )}
      </h1>

      <table className="w-full border-collapse text-[8px]">
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className="w-14 border border-slate-600 p-0.5">Time</th>
            {students.map((st) => (
              <th key={st.id} className="border border-slate-600 p-0.5">
                {st.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MORSE_SEED.slotTimes.map((time, slot) => (
            <tr key={slot}>
              <td className="border border-slate-300 bg-slate-50 p-0.5 text-center font-medium">
                {time}
              </td>
              {students.map((st) => {
                const cell = grid?.[st.id]?.[slot] ?? null;
                const person = cell?.staffId
                  ? staff.find((x) => x.id === cell.staffId)
                  : undefined;
                return (
                  <td
                    key={st.id}
                    style={{ backgroundColor: scheduleCellColor(cell, staff) }}
                    className={`border border-slate-300 p-0.5 text-center leading-tight ${
                      cell?.absent ? "text-white" : ""
                    }`}
                  >
                    {cell?.activity}
                    {cell?.service && !cell.absent && (
                      <div className="text-[6px] font-semibold uppercase tracking-wide text-slate-600">
                        {serviceLabel[cell.service]}
                        {person ? ` · ${person.name}` : ""}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-slate-700">
        <span className="font-bold uppercase tracking-wide">Key:</span>
        {activeStaff.map((s) => (
          <span key={s.id} className="flex items-center gap-1">
            <span
              className="inline-block h-2.5 w-4 rounded-sm border border-slate-300"
              style={{ backgroundColor: s.color }}
            />
            {s.name}
            {s.isTeacher ? " (teacher)" : " (para)"}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-2.5 w-4 rounded-sm border border-slate-300"
            style={{ backgroundColor: RELATED_SERVICE_COLOR }}
          />
          SLP / OT / PT pull-out
        </span>
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-2.5 w-4 rounded-sm border border-slate-300"
            style={{ backgroundColor: ABSENT_COLOR }}
          />
          Absent
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-4 rounded-sm border border-slate-300 bg-white" />
          No staff assigned
        </span>
      </div>

      {buses.length > 0 && (
        <div
          style={{ breakInside: "avoid" }}
          className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-slate-200 pt-0.5 text-[9px] text-slate-700"
        >
          <span className="font-bold uppercase tracking-wide">Buses:</span>
          {buses.map((b) => (
            <span key={b.id}>
              <span className="font-semibold">{b.label}:</span> {b.riders}
            </span>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
