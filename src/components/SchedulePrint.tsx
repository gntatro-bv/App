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
import { entriesFor, specialsLabels } from "../lib/specials";

/**
 * One-page printable day schedule (override-aware) with the color key.
 * A real page instead of a mode switch, so "Print today" always lands
 * somewhere visibly printable.
 */
export function SchedulePrint({ date }: { date?: string }) {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const staff = usePlanStore((s) => s.staff);
  const buses = usePlanStore((s) => s.buses);
  const specialsGrid = usePlanStore((s) => s.specialsGrid);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);

  const day = date ?? todayISO();
  const weekday = dayKeyOf(day) ?? todayDayKey();
  // The sheet is for one real date, so Specials can name itself.
  const rotation = specialsDayByDate[day];
  const grid = effectiveDaySchedule(schedule, overrides, day) ?? schedule[weekday];
  const modified = !!overrides[day];
  const activeStaff = staff.filter((s) => s.active);

  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [day]);

  return (
    <div className="mx-auto max-w-[1400px] p-3 print:p-0">
      {/* Use nearly the whole sheet: slim margins (especially the bottom)
          and a print scale tuned so the schedule, key, and bus list fill
          ONE page as large as possible. */}
      <style>{`@media print {
        @page { size: letter landscape; margin: 0.2in 0.25in 0.12in 0.25in; }
        .sched-fit { zoom: 0.95; }
      }`}</style>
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
      <h1 className="mb-0.5 text-xl font-bold">
        Program Schedule — {dayLabel(weekday)}, {formatDate(day)}
        {modified && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
            ✎ modified from default
          </span>
        )}
      </h1>

      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className="w-16 border border-slate-600 p-0.5 text-[12px] leading-tight">
              Time
            </th>
            {students.map((st) => (
              <th
                key={st.id}
                className="border border-slate-600 p-0.5 text-[13px] leading-tight"
              >
                {st.name}
                {st.teacher && (
                  <div className="text-[9px] font-normal leading-tight text-slate-300">
                    {st.teacher}
                  </div>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MORSE_SEED.slotTimes.map((time, slot) => (
            <tr key={slot}>
              <td className="border border-slate-300 bg-slate-50 px-0.5 py-px text-center font-medium leading-none">
                {time}
              </td>
              {students.map((st) => {
                const cell = grid?.[st.id]?.[slot] ?? null;
                const swap =
                  rotation === undefined
                    ? undefined
                    : specialsLabels(
                        grid?.[st.id] ?? [],
                        entriesFor(specialsGrid, rotation, st.id),
                        rotation === "",
                      )[slot];
                const person = cell?.staffId
                  ? staff.find((x) => x.id === cell.staffId)
                  : undefined;
                return (
                  <td
                    key={st.id}
                    style={{ backgroundColor: scheduleCellColor(cell, staff) }}
                    className={`border border-slate-300 px-0.5 py-px text-center leading-none ${
                      cell?.absent ? "text-white" : ""
                    }`}
                  >
                    {swap ?? cell?.activity}
                    {cell?.service && !cell.absent && (
                      <div className="mt-px text-[8px] font-semibold uppercase leading-none tracking-wide text-slate-600">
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

      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700">
        <span className="font-bold uppercase tracking-wide">Key:</span>
        {activeStaff.map((s) => (
          <span key={s.id} className="flex items-center gap-1">
            <span
              className="inline-block h-3 w-5 rounded-sm border border-slate-300"
              style={{ backgroundColor: s.color }}
            />
            {s.name}
            {s.isTeacher ? " (teacher)" : " (para)"}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-3 w-5 rounded-sm border border-slate-300"
            style={{ backgroundColor: RELATED_SERVICE_COLOR }}
          />
          SLP / OT / PT pull-out
        </span>
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-3 w-5 rounded-sm border border-slate-300"
            style={{ backgroundColor: ABSENT_COLOR }}
          />
          Absent
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-5 rounded-sm border border-slate-300 bg-white" />
          No staff assigned
        </span>
      </div>

      {buses.length > 0 && (
        <div
          style={{ breakInside: "avoid" }}
          className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-slate-200 pt-0.5 text-[11px] text-slate-700"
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
