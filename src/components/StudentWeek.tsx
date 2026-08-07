import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, ScheduleCell } from "../types";
import { DAYS, SLOT_COUNT } from "../types";
import {
  ABSENT_COLOR,
  RELATED_SERVICE_COLOR,
  scheduleCellColor,
  serviceLabel,
  textOn,
} from "../lib/colors";
import { MORSE_SEED } from "../lib/morseSeed";

/** One run of identical blocks on a day, as a cell spanning `span` slots. */
interface Run {
  cell: ScheduleCell | null;
  start: number;
  span: number;
}

/** Collapse a day's 28 slots into runs of identical blocks. */
function runsFor(slots: (ScheduleCell | null)[]): Run[] {
  const out: Run[] = [];
  const key = (c: ScheduleCell | null) =>
    c
      ? `${c.activity}|${c.service}|${c.staffId ?? ""}|${c.absent ? "a" : ""}`
      : "";
  for (let i = 0; i < SLOT_COUNT; i++) {
    const c = slots[i] ?? null;
    const last = out[out.length - 1];
    if (last && key(last.cell) === key(c)) last.span++;
    else out.push({ cell: c, start: i, span: 1 });
  }
  return out;
}

/** "9:00-9:15" + "9:30-9:45" → "9:00–9:45" */
function spanTime(start: number, span: number): string {
  const from = MORSE_SEED.slotTimes[start]?.split("-")[0] ?? "";
  const to = MORSE_SEED.slotTimes[start + span - 1]?.split("-")[1] ?? "";
  return `${from}–${to}`;
}

/**
 * One student's whole week: times across the top, days down the side —
 * the Program Schedule turned on its side for a single kid. Built to
 * hand to their general-ed teacher, so each block says what it is,
 * where the child is, and who has them.
 */
export function StudentWeek({ studentId }: { studentId?: string }) {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const staff = usePlanStore((s) => s.staff);

  const [picked, setPicked] = useState(
    studentId ?? students[0]?.id ?? "",
  );
  const student = students.find((s) => s.id === picked) ?? students[0];
  const index = students.findIndex((s) => s.id === student?.id);

  if (!student)
    return (
      <div className="mx-auto max-w-3xl p-6 text-center text-slate-600">
        No students on the roster yet.
      </div>
    );

  return (
    <div className="mx-auto max-w-[1500px] p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/schedule"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Schedule
          </a>
          <h1 className="text-xl font-bold">Student week</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setPicked(students[index - 1]?.id ?? picked)}
            disabled={index <= 0}
            className={`rounded border px-2 py-1.5 text-sm ${
              index <= 0
                ? "cursor-not-allowed border-slate-200 text-slate-300"
                : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            ◀
          </button>
          <select
            value={student.id}
            onChange={(e) => setPicked(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setPicked(students[index + 1]?.id ?? picked)}
            disabled={index >= students.length - 1}
            className={`rounded border px-2 py-1.5 text-sm ${
              index >= students.length - 1
                ? "cursor-not-allowed border-slate-200 text-slate-300"
                : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            ▶
          </button>
          <button
            onClick={() => window.print()}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print
          </button>
        </div>
      </header>

      <div className="mb-2">
        <h2 className="text-lg font-bold">
          {student.name}
          {student.teacher && (
            <span className="ml-2 text-sm font-normal text-slate-600">
              general-ed teacher: {student.teacher}
            </span>
          )}
        </h2>
        <p className="text-xs text-slate-500">
          Weekly schedule — each block shows the activity, where they are,
          and who has them.
        </p>
      </div>

      <div className="overflow-auto rounded border border-slate-500 bg-white">
        <table className="w-full border-collapse text-[11px] print:text-[8px]">
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="sticky left-0 z-10 w-16 border border-slate-700 bg-slate-800 p-1">
                Day
              </th>
              {MORSE_SEED.slotTimes.map((t, i) => (
                <th
                  key={i}
                  title={t}
                  className="border border-slate-700 p-0.5 text-[9px] font-normal"
                >
                  {/* Label the :00 and :30 marks so the ruler stays legible */}
                  {i === 0 || i % 2 === 1 ? t.split("-")[0] : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((d) => {
              const slots = schedule[d.key as DayKey]?.[student.id] ?? [];
              return (
                <tr key={d.key}>
                  <td className="sticky left-0 z-10 border border-slate-500 bg-slate-50 p-1 text-center font-semibold">
                    {d.label.slice(0, 3)}
                  </td>
                  {runsFor(slots).map((run) => {
                    const c = run.cell;
                    const person = c?.staffId
                      ? staff.find((x) => x.id === c.staffId)
                      : undefined;
                    const bg = scheduleCellColor(c, staff);
                    const related =
                      c?.service === "speech" ||
                      c?.service === "ot" ||
                      c?.service === "pt";
                    return (
                      <td
                        key={run.start}
                        colSpan={run.span}
                        title={`${spanTime(run.start, run.span)}${
                          c ? ` — ${c.activity}` : ""
                        }`}
                        style={{ backgroundColor: bg }}
                        className={`border border-slate-500 p-1 text-center align-middle leading-tight ${
                          c?.absent || related ? "" : ""
                        }`}
                      >
                        {c ? (
                          <>
                            <div
                              className="font-semibold"
                              style={{
                                color: c.absent
                                  ? "#fff"
                                  : textOn(related ? RELATED_SERVICE_COLOR : bg),
                              }}
                            >
                              {c.activity || "—"}
                            </div>
                            <div className="text-[9px] uppercase tracking-wide text-slate-700">
                              {c.absent
                                ? "absent"
                                : [
                                    c.service ? serviceLabel[c.service] : null,
                                    person?.name,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </div>
                            <div className="text-[9px] tabular-nums text-slate-600">
                              {spanTime(run.start, run.span)}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">·</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="font-semibold uppercase tracking-wide text-slate-500">
          Key:
        </span>
        {staff
          .filter((s) => s.active)
          .map((s) => (
            <span key={s.id} className="flex items-center gap-1.5">
              <span
                className="inline-block h-3.5 w-5 rounded border border-slate-400"
                style={{ backgroundColor: s.color }}
              />
              {s.name}
            </span>
          ))}
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-5 rounded border border-slate-400"
            style={{ backgroundColor: RELATED_SERVICE_COLOR }}
          />
          SLP / OT / PT
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-5 rounded border border-slate-400"
            style={{ backgroundColor: ABSENT_COLOR }}
          />
          Absent
        </span>
      </div>
    </div>
  );
}
