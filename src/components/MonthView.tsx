import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Course, Lesson } from "../types";
import { DAYS } from "../types";
import { courseLook } from "../lib/colors";
import { todayISO } from "../lib/days";
import { assignDates, formatDate, parseISO, rotationOf } from "../lib/scheduling";

interface DayLessons {
  course: Course;
  lesson: Lesson;
}

function ym(iso: string): string {
  return iso.slice(0, 7);
}

function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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

/** Monday of the week containing this date. */
function mondayOf(iso: string): string {
  const d = parseISO(iso);
  const wd = d.getDay();
  d.setDate(d.getDate() - (wd === 0 ? 6 : wd - 1));
  return toISO(d);
}

function shiftDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Mon–Fri of the week starting at `monday`. */
function weekDates(monday: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => shiftDays(monday, i));
}

function weekLabel(monday: string): string {
  const a = parseISO(monday);
  const b = parseISO(shiftDays(monday, 4));
  return `${a.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${b.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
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

/**
 * Calendar: every course's lessons laid out on real dates, in a month or
 * week layout. Lessons can be dragged to another day — dropping locks
 * (pins) the lesson to that date and the rest of the sequence flows
 * around it, exactly like the 🔒 pin in the course view.
 */
export function MonthView() {
  const calendar = usePlanStore((s) => s.calendar);
  const courses = usePlanStore((s) => s.courses);
  const students = usePlanStore((s) => s.students);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const setPinned = usePlanStore((s) => s.setPinned);
  const addLesson = usePlanStore((s) => s.addLesson);
  const beginCourseStroke = usePlanStore((s) => s.beginCourseStroke);
  const undoCourses = usePlanStore((s) => s.undoCourses);
  const canUndo = usePlanStore((s) => s.courseHistory.length > 0);
  const weekInfoEnabled = usePlanStore((s) => s.weekInfoEnabled);
  const weekInfoFields = usePlanStore((s) => s.weekInfoFields);
  const weekThemes = usePlanStore((s) => s.weekThemes);
  const monthThemes = usePlanStore((s) => s.monthThemes);
  const setWeekTheme = usePlanStore((s) => s.setWeekTheme);
  const setMonthTheme = usePlanStore((s) => s.setMonthTheme);

  const today = todayISO();
  const anchor =
    today >= calendar.termStart && today <= calendar.termEnd
      ? today
      : calendar.termStart || today;
  const [view, setView] = useState<"month" | "week">("month");
  const [month, setMonth] = useState(ym(anchor));
  const [weekStart, setWeekStart] = useState(() => mondayOf(anchor));
  const [dragOver, setDragOver] = useState<string | null>(null);
  /** Date a new lesson is being created on (course picker open). */
  const [newLessonDate, setNewLessonDate] = useState<string | null>(null);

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

  /** Chip look: one kid → their color; several kids → grey; else type color. */
  const chipStyle = (course: Course) => courseLook(course, students, sessionTypes);

  const onDrop = (date: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    try {
      const { c, l, d } = JSON.parse(e.dataTransfer.getData("text/plain"));
      if (typeof c !== "string" || typeof l !== "string" || d === date) return;
      beginCourseStroke();
      setPinned(c, l, date);
    } catch {
      /* not a lesson payload */
    }
  };

  /** New lesson locked to `date`, then straight into the editor. */
  const createLesson = (courseId: string, date: string) => {
    beginCourseStroke();
    const id = addLesson(courseId, null, "");
    setPinned(courseId, id, date);
    setNewLessonDate(null);
    window.location.hash = `#/lesson/${courseId}/${id}`;
  };

  const openNewLesson = (date: string) => {
    if (courses.length === 0) {
      window.location.hash = "#/year"; // create a course first
      return;
    }
    if (courses.length === 1) createLesson(courses[0].id, date);
    else setNewLessonDate(date);
  };

  const renderCell = (date: string | null, di: number, tall: boolean) => {
    if (date === null) {
      return <td key={di} className="border border-slate-200 bg-slate-50" />;
    }
    const inTerm = date >= calendar.termStart && date <= calendar.termEnd;
    const noSchool = calendar.noSchoolDays[date];
    const rotation = inTerm && !noSchool ? rotationOf(calendar, date) : "";
    const dayLessons = lessonsByDate.get(date) ?? [];
    const isToday = date === today;
    const modified = !!overrides[date];
    const droppable = inTerm && !noSchool;
    return (
      <td
        key={di}
        data-date={date}
        onDragOver={
          droppable
            ? (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOver !== date) setDragOver(date);
              }
            : undefined
        }
        onDragLeave={() => setDragOver((v) => (v === date ? null : v))}
        onDrop={droppable ? (e) => onDrop(date, e) : undefined}
        onClick={droppable ? () => openNewLesson(date) : undefined}
        title={droppable ? "Click to add a lesson on this day" : undefined}
        className={`${tall ? "h-72" : "h-28"} group border border-slate-300 p-1 align-top ${
          noSchool || !inTerm ? "bg-slate-100" : "cursor-pointer bg-white"
        } ${isToday ? "outline outline-2 -outline-offset-2 outline-indigo-500" : ""} ${
          dragOver === date ? "ring-2 ring-inset ring-indigo-400 bg-indigo-50" : ""
        }`}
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
          {tall && (
            <span className="text-[10px] text-slate-400">
              {parseISO(date).toLocaleDateString(undefined, { month: "short" })}
            </span>
          )}
          {rotation && (
            <span className="rounded bg-slate-200 px-1 text-[10px] font-bold">
              {rotation}
            </span>
          )}
          {modified && (
            <a
              href="#/schedule"
              onClick={(e) => e.stopPropagation()}
              title="Schedule changed for this date"
              className="text-[10px] font-semibold text-amber-600"
            >
              ✎
            </a>
          )}
          {droppable && (
            <span className="ml-auto hidden text-[10px] font-semibold text-indigo-400 group-hover:inline">
              + lesson
            </span>
          )}
        </div>
        {noSchool ? (
          <div className="text-[11px] font-medium italic text-slate-500">
            {noSchool}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 overflow-hidden">
            {dayLessons.map(({ course, lesson }) => {
              const look = chipStyle(course);
              return (
                <a
                  key={lesson.id}
                  href={`#/lesson/${course.id}/${lesson.id}`}
                  data-lesson={lesson.id}
                  draggable
                  onClick={(e) => e.stopPropagation()}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "text/plain",
                      JSON.stringify({ c: course.id, l: lesson.id, d: date }),
                    );
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  title={`${course.name}: ${lesson.title} — drag to another day to move it`}
                  className={`cursor-grab rounded px-1 py-0.5 text-[11px] font-medium leading-tight hover:ring-1 hover:ring-indigo-400 active:cursor-grabbing ${
                    tall ? "whitespace-normal" : "truncate"
                  } ${look.className}`}
                  style={look.style}
                >
                  {lesson.pinnedDate ? "🔒 " : ""}
                  {tall && (
                    <span className="mr-1 text-[10px] font-semibold opacity-70">
                      {course.name}:
                    </span>
                  )}
                  {lesson.title || "(untitled)"}
                </a>
              );
            })}
          </div>
        )}
      </td>
    );
  };

  const weeks = view === "month" ? monthWeeks(month) : [weekDates(weekStart)];
  const periodLabel =
    view === "month" ? monthLabel(month) : weekLabel(weekStart);

  const nav = (delta: number) => {
    if (view === "month") setMonth(shiftMonth(month, delta));
    else setWeekStart(shiftDays(weekStart, delta * 7));
  };
  const goToday = () => {
    if (view === "month") setMonth(ym(today));
    else setWeekStart(mondayOf(today));
  };
  const switchView = (v: "month" | "week") => {
    if (v === view) return;
    if (v === "week") {
      // Land on today's week when it's in the displayed month, else the
      // month's first week that has weekdays in it.
      const first = monthWeeks(month)[0]?.find((d) => d !== null);
      setWeekStart(mondayOf(ym(today) === month ? today : first ?? `${month}-01`));
    } else {
      setMonth(ym(shiftDays(weekStart, 2))); // midweek picks the right month
    }
    setView(v);
  };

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
          <h1 className="text-xl font-bold">Calendar</h1>
          <span className="text-lg font-semibold text-slate-600">
            {periodLabel}
          </span>
          {weekInfoEnabled && (() => {
            const themeYm = view === "month" ? month : weekStart.slice(0, 7);
            const label = parseISO(`${themeYm}-01`).toLocaleDateString(
              undefined,
              { month: "long" },
            );
            return (
              <label className="flex items-center gap-1.5 text-sm text-slate-600">
                📌
                <span className="font-semibold">{label} theme:</span>
                <input
                  value={monthThemes[themeYm] ?? ""}
                  onChange={(e) => setMonthTheme(themeYm, e.target.value)}
                  placeholder="e.g. Community helpers"
                  className="w-44 rounded border border-slate-300 px-2 py-1"
                />
              </label>
            );
          })()}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="mr-1 flex overflow-hidden rounded border border-slate-300">
            <button
              onClick={() => switchView("month")}
              className={`px-3 py-1.5 text-sm font-medium ${
                view === "month"
                  ? "bg-slate-800 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              Month
            </button>
            <button
              onClick={() => switchView("week")}
              className={`px-3 py-1.5 text-sm font-medium ${
                view === "week"
                  ? "bg-slate-800 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              Week
            </button>
          </div>
          <button
            onClick={undoCourses}
            disabled={!canUndo}
            title="Undo the last lesson move"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              canUndo
                ? "border-slate-300 hover:bg-slate-100"
                : "cursor-not-allowed border-slate-200 text-slate-300"
            }`}
          >
            ↩ Undo
          </button>
          <button
            onClick={() => nav(-1)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ◀
          </button>
          <button
            onClick={goToday}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Today
          </button>
          <button
            onClick={() => nav(1)}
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
              {weekInfoEnabled && (
                <th className="w-36 border border-slate-700 p-1.5 text-sm">
                  Weekly
                </th>
              )}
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
                {weekInfoEnabled &&
                  (() => {
                    const first = week.find((d) => d !== null);
                    if (!first)
                      return (
                        <td className="border border-slate-200 bg-slate-50" />
                      );
                    const monday = mondayOf(first);
                    const vals = weekThemes[monday] ?? [];
                    return (
                      <td className="w-36 border border-slate-300 bg-indigo-50/40 p-1 align-top">
                        <div className="flex flex-col gap-1">
                          {weekInfoFields.map((f, i) => (
                            <label key={i} className="flex flex-col">
                              <span className="text-[9px] font-bold uppercase tracking-wide text-indigo-700">
                                {f}
                              </span>
                              <textarea
                                value={vals[i] ?? ""}
                                onChange={(e) =>
                                  setWeekTheme(monday, i, e.target.value)
                                }
                                rows={view === "week" ? 3 : 1}
                                className="w-full resize-none rounded border border-indigo-100 bg-white/70 p-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-400"
                              />
                            </label>
                          ))}
                        </div>
                      </td>
                    );
                  })()}
                {week.map((date, di) => renderCell(date, di, view === "week"))}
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
          {courses.map((c) => {
            const look = chipStyle(c);
            return (
              <a
                key={c.id}
                href={`#/course/${c.id}`}
                className={`rounded px-1.5 py-0.5 font-medium hover:ring-1 hover:ring-indigo-400 ${look.className}`}
                style={look.style}
              >
                {c.name}
              </a>
            );
          })}
          <span className="ml-auto">
            Click a day to add a lesson · Drag a lesson to another day to
            move it (🔒 = locked to that date) · ✎ = schedule changed ·
            gray = no school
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

      {newLessonDate && (
        <div
          onClick={() => setNewLessonDate(null)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-xl"
          >
            <h2 className="mb-1 text-base font-bold">
              New lesson — {formatDate(newLessonDate)}
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Which course is this lesson for?
            </p>
            <div className="flex flex-col gap-1.5">
              {courses.map((c) => {
                const look = chipStyle(c);
                return (
                  <button
                    key={c.id}
                    onClick={() => createLesson(c.id, newLessonDate)}
                    className={`rounded px-3 py-2 text-left text-sm font-semibold hover:ring-2 hover:ring-indigo-400 ${look.className}`}
                    style={look.style}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setNewLessonDate(null)}
              className="mt-3 w-full rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
