import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Course, Lesson } from "../types";
import { DAYS } from "../types";
import { sessionColor } from "../lib/colors";
import { todayISO } from "../lib/days";
import { assignDates, rotationOf } from "../lib/scheduling";

interface DayLessons {
  course: Course;
  lesson: Lesson;
}

function ym(iso: string): string {
  return iso.slice(0, 7);
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Mon–Fri weeks covering the month; days outside the month are null. */
function monthWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  // Monday of the week containing the 1st.
  const monday = new Date(y, m - 1, 1);
  const wd = monday.getDay();
  monday.setDate(monday.getDate() - (wd === 0 ? 6 : wd - 1));

  const weeks: (string | null)[][] = [];
  while (monday <= last) {
    const week: (string | null)[] = [];
    for (let i = 0; i < 5; i++) {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      week.push(
        d.getMonth() === m - 1
          ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
          : null,
      );
    }
    if (week.some((x) => x !== null)) weeks.push(week);
    monday.setDate(monday.getDate() + 7);
  }
  return weeks;
}

/** Month calendar: every course's lessons laid out on real dates. */
export function MonthView() {
  const calendar = usePlanStore((s) => s.calendar);
  const courses = usePlanStore((s) => s.courses);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const today = todayISO();
  const [month, setMonth] = useState(
    ym(today >= calendar.termStart && today <= calendar.termEnd
      ? today
      : calendar.termStart || today),
  );

  const lessonsByDate = useMemo(() => {
    const map = new Map<string, DayLessons[]>();
    for (const course of courses) {
      for (const s of assignDates(calendar, course)) {
        if (s.item.kind !== "lesson" || !s.date) continue;
        const list = map.get(s.date) ?? [];
        list.push({ course, lesson: s.item });
        map.set(s.date, list);
      }
    }
    return map;
  }, [courses, calendar]);

  const weeks = monthWeeks(month);

  return (
    <div className="mx-auto max-w-6xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="#/year"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Year Planner
          </a>
          <h1 className="text-xl font-bold">{monthLabel(month)}</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMonth(shiftMonth(month, -1))}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ◀
          </button>
          <button
            onClick={() => setMonth(ym(today))}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Today
          </button>
          <button
            onClick={() => setMonth(shiftMonth(month, 1))}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ▶
          </button>
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-slate-800 text-white">
              {DAYS.map((d) => (
                <th key={d.key} className="border border-slate-700 p-1.5 text-sm">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, wi) => (
              <tr key={wi}>
                {week.map((date, di) => {
                  if (date === null) {
                    return (
                      <td
                        key={di}
                        className="border border-slate-200 bg-slate-50"
                      />
                    );
                  }
                  const inTerm =
                    date >= calendar.termStart && date <= calendar.termEnd;
                  const noSchool = calendar.noSchoolDays[date];
                  const rotation = inTerm && !noSchool ? rotationOf(calendar, date) : "";
                  const dayLessons = lessonsByDate.get(date) ?? [];
                  const isToday = date === today;
                  const modified = !!overrides[date];
                  return (
                    <td
                      key={di}
                      className={`h-28 border border-slate-300 p-1 align-top ${
                        noSchool || !inTerm ? "bg-slate-100" : "bg-white"
                      } ${isToday ? "outline outline-2 -outline-offset-2 outline-indigo-500" : ""}`}
                    >
                      <div className="mb-0.5 flex items-center gap-1 text-xs">
                        <span
                          className={`font-bold ${
                            isToday
                              ? "rounded-full bg-indigo-600 px-1.5 text-white"
                              : "text-slate-700"
                          }`}
                        >
                          {Number(date.slice(8, 10))}
                        </span>
                        {rotation && (
                          <span className="rounded bg-slate-200 px-1 text-[10px] font-bold">
                            {rotation}
                          </span>
                        )}
                        {modified && (
                          <a
                            href="#/schedule"
                            title="Schedule changed for this date"
                            className="text-[10px] font-semibold text-amber-600"
                          >
                            ✎
                          </a>
                        )}
                      </div>
                      {noSchool ? (
                        <div className="text-[11px] font-medium italic text-slate-500">
                          {noSchool}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-0.5 overflow-hidden">
                          {dayLessons.map(({ course, lesson }) => (
                            <a
                              key={lesson.id}
                              href={`#/lesson/${course.id}/${lesson.id}`}
                              title={`${course.name}: ${lesson.title}`}
                              className={`truncate rounded px-1 py-0.5 text-[11px] font-medium leading-tight hover:ring-1 hover:ring-indigo-400 ${sessionColor[course.type]}`}
                            >
                              {lesson.pinnedDate ? "🔒 " : ""}
                              {lesson.title || "(untitled)"}
                            </a>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {courses.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="font-semibold uppercase tracking-wide text-slate-500">
            Courses:
          </span>
          {courses.map((c) => (
            <a
              key={c.id}
              href={`#/course/${c.id}`}
              className={`rounded px-1.5 py-0.5 font-medium hover:ring-1 hover:ring-indigo-400 ${sessionColor[c.type]}`}
            >
              {c.name}
            </a>
          ))}
          <span className="ml-auto">
            ✎ = schedule changed that day · gray = no school
          </span>
        </div>
      )}
      {courses.length === 0 && (
        <p className="mt-4 text-sm text-slate-500">
          No courses yet —{" "}
          <a href="#/year" className="text-indigo-600 underline">
            create one in the Year Planner
          </a>{" "}
          and its lessons will appear here.
        </p>
      )}
    </div>
  );
}
