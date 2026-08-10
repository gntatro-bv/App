import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, ScheduleCell, StaffMember, Student } from "../types";
import { DAYS, SLOT_COUNT } from "../types";
import {
  ABSENT_COLOR,
  RELATED_SERVICE_COLOR,
  WEEK_EXTRA_COLOR,
  WEEK_GEN_ED_COLOR,
  WEEK_GEN_ED_NS_COLOR,
  serviceLabel,
  studentWeekCellColor,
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

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

/**
 * Every student's week as one self-contained file, a page per child, so
 * the whole set can go out to general-ed teachers in one pass instead of
 * printing them one at a time. Colors are inlined and the page is set to
 * print them, so what opens is what comes out of the printer.
 */
function weeksDocument(
  students: Student[],
  schedule: ReturnType<typeof usePlanStore.getState>["masterSchedule"],
  staff: StaffMember[],
  teacherColor: string,
  teacherName: string,
): string {
  const key = [
    [teacherColor, `INT-R (${teacherName})`],
    [WEEK_GEN_ED_COLOR, "Gen Ed — para with them"],
    [WEEK_GEN_ED_NS_COLOR, "Gen Ed — no support"],
    [RELATED_SERVICE_COLOR, "SLP / OT / PT"],
    [WEEK_EXTRA_COLOR, "Lunch / extracurricular"],
    [ABSENT_COLOR, "Absent"],
  ] as [string, string][];

  const page = (st: Student) => {
    const head = MORSE_SEED.slotTimes
      .map(
        (t, i) =>
          `<th>${i === 0 || i % 2 === 1 ? esc(t.split("-")[0]) : ""}</th>`,
      )
      .join("");
    const body = DAYS.map((d) => {
      const slots = schedule[d.key as DayKey]?.[st.id] ?? [];
      const tds = runsFor(slots)
        .map((run) => {
          const c = run.cell;
          const bg = studentWeekCellColor(c, staff);
          const ink = textOn(bg);
          if (!c)
            return `<td colspan="${run.span}" style="background:${bg}">·</td>`;
          const caption = c.absent
            ? "absent"
            : c.service
              ? serviceLabel[c.service]
              : "";
          return (
            `<td colspan="${run.span}" style="background:${bg};color:${ink}">` +
            `<b>${esc(c.activity || "—")}</b>` +
            `<i>${esc(caption)}</i>` +
            `<s>${esc(spanTime(run.start, run.span))}</s></td>`
          );
        })
        .join("");
      return `<tr><th class="day">${esc(d.label.slice(0, 3))}</th>${tds}</tr>`;
    }).join("");
    return `<section>
<h2>${esc(st.name)}${
      st.teacher ? `<span> — general-ed teacher: ${esc(st.teacher)}</span>` : ""
    }</h2>
<table><thead><tr><th class="day">Day</th>${head}</tr></thead><tbody>${body}</tbody></table>
<p class="key">${key
      .map(
        ([hex, label]) =>
          `<span><i style="background:${hex}"></i>${esc(label)}</span>`,
      )
      .join("")}</p>
</section>`;
  };

  return `<!doctype html>
<html><head><meta charset="utf-8">
<title>Student weekly schedules</title>
<style>
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font:12px/1.3 system-ui,sans-serif;margin:16px;color:#0f172a}
  section{break-after:page;page-break-after:always;margin-bottom:28px}
  section:last-child{break-after:auto;page-break-after:auto}
  h2{font-size:16px;margin:0 0 6px}
  h2 span{font-size:11px;font-weight:400;color:#475569}
  table{width:100%;border-collapse:collapse;table-layout:fixed}
  th,td{border:1px solid #64748b;padding:2px;text-align:center;vertical-align:middle}
  thead th{background:#1e293b;color:#fff;font-weight:400;font-size:8px}
  th.day{background:#f8fafc;color:#0f172a;font-weight:600;width:42px;font-size:10px}
  td{font-size:9px;line-height:1.15}
  td b{display:block;font-size:9.5px}
  td i{display:block;font-style:normal;font-size:7.5px;text-transform:uppercase;opacity:.8}
  td s{display:block;text-decoration:none;font-size:7.5px;opacity:.7}
  p.key{margin:6px 0 0;font-size:9px;color:#475569;display:flex;flex-wrap:wrap;gap:10px}
  p.key span{display:flex;align-items:center;gap:4px}
  p.key i{width:18px;height:11px;border:1px solid #94a3b8;border-radius:2px}
  @page{size:letter landscape;margin:.4in}
</style></head><body>
${students.map(page).join("\n")}
</body></html>`;
}

/**
 * One student's whole week: times across the top, days down the side —
 * the Program Schedule turned on its side for a single kid. Built to
 * hand to their general-ed teacher, so each block says what it is,
 * where the child is, and where the minutes count.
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
  const teacher = staff.find((s) => s.isTeacher);
  const teacherColor = teacher?.color ?? "#faca9c";
  const teacherName = teacher?.name ?? "teacher";

  const downloadAll = () => {
    const html = weeksDocument(
      students,
      schedule,
      staff,
      teacherColor,
      teacherName,
    );
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `student-weekly-schedules-${new Date()
      .toISOString()
      .slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
          <button
            onClick={downloadAll}
            title={`One file, a page each for all ${students.length} students`}
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            ⬇ Download all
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
          Weekly schedule — each block shows the activity, the time, and
          where the minutes count.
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
                    const bg = studentWeekCellColor(c, staff);
                    return (
                      <td
                        key={run.start}
                        colSpan={run.span}
                        title={`${spanTime(run.start, run.span)}${
                          c ? ` — ${c.activity}` : ""
                        }`}
                        style={{ backgroundColor: bg }}
                        className="border border-slate-500 p-1 text-center align-middle leading-tight"
                      >
                        {c ? (
                          <>
                            <div
                              className="font-semibold"
                              style={{ color: textOn(bg) }}
                            >
                              {c.activity || "—"}
                            </div>
                            {/* Backgrounds run from peach to black here, so
                                the captions take their ink from the fill. */}
                            <div
                              className="text-[9px] uppercase tracking-wide"
                              style={{ color: textOn(bg), opacity: 0.8 }}
                            >
                              {/* No para names — who covers a block changes
                                  often, and this sheet lives on someone
                                  else's wall. The color says the rest. */}
                              {c.absent
                                ? "absent"
                                : c.service
                                  ? serviceLabel[c.service]
                                  : ""}
                            </div>
                            <div
                              className="text-[9px] tabular-nums"
                              style={{ color: textOn(bg), opacity: 0.7 }}
                            >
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
        {(
          [
            [teacherColor, `INT-R (${teacherName})`],
            [WEEK_GEN_ED_COLOR, "Gen Ed — para with them"],
            [WEEK_GEN_ED_NS_COLOR, "Gen Ed — no support"],
            [RELATED_SERVICE_COLOR, "SLP / OT / PT"],
            [WEEK_EXTRA_COLOR, "Lunch / extracurricular"],
            [ABSENT_COLOR, "Absent"],
          ] as [string, string][]
        ).map(([hex, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-5 rounded border border-slate-400"
              style={{ backgroundColor: hex }}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
