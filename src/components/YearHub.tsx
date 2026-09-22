import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { courseLook } from "../lib/colors";
import {
  assignDates,
  classDays,
  formatDate,
} from "../lib/scheduling";

/** Year Planner hub: courses (lesson sequences) + calendar at a glance. */
export function YearHub() {
  const calendar = usePlanStore((s) => s.calendar);
  const courses = usePlanStore((s) => s.courses);
  const students = usePlanStore((s) => s.students);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);
  const addCourse = usePlanStore((s) => s.addCourse);
  const [newName, setNewName] = useState("");
  const [newLiteracy, setNewLiteracy] = useState(false);

  const days = classDays(calendar);
  const today = new Date().toISOString().slice(0, 10);
  const remaining = days.filter((d) => d >= today).length;

  return (
    <div className="mx-auto max-w-4xl p-4">
      <header className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <a
              href="#/"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              ← Home
            </a>
            <h1 className="text-2xl font-bold">Year Planner</h1>
          </div>
          <nav className="flex flex-wrap gap-2">
            <a
              href="#/year/month"
              className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
            >
              🗓 Calendar
            </a>
            <a
              href="#/year/calendar"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              📅 Date Input
            </a>
            <a
              href="#/templates"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              Templates
            </a>
            <a
              href="#/search"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              🔍 Search
            </a>
            <a
              href="#/year/export"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              Export
            </a>
          </nav>
        </div>
        <p className="text-sm text-slate-600">
          {calendar.termStart && calendar.termEnd ? (
            <>
              Term {formatDate(calendar.termStart)} –{" "}
              {formatDate(calendar.termEnd)} · {days.length} class days (
              {remaining} remaining) ·{" "}
              {Object.keys(calendar.noSchoolDays).length} no-school days
            </>
          ) : (
            <>
              No term dates set —{" "}
              <a href="#/year/calendar" className="text-indigo-600 underline">
                enter them in Date Input
              </a>{" "}
              first.
            </>
          )}
        </p>
      </header>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Courses</h2>
        {courses.length === 0 && (
          <p className="mb-3 text-slate-500">
            A course is an ordered lesson sequence for one student or a
            group. Create one below.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {courses.map((course) => {
            const sched = assignDates(calendar, course);
            const lessons = sched.filter((s) => s.item.kind === "lesson");
            const next = lessons.find((s) => s.date && s.date >= today);
            const overflow = sched.filter((s) => s.date === null).length;
            const names = course.studentIds
              .map((id) => students.find((st) => st.id === id)?.name)
              .filter(Boolean)
              .join(", ");
            const look = courseLook(course, students, sessionTypes);
            return (
              <a
                key={course.id}
                href={`#/course/${course.id}`}
                className="rounded-lg border border-slate-200 bg-white shadow-sm hover:border-indigo-300"
              >
                <div
                  className={`rounded-t-lg px-3 py-2 font-bold ${look.className}`}
                  style={look.style}
                >
                  {course.name}
                </div>
                <div className="flex flex-col gap-1 px-3 py-2 text-xs text-slate-600">
                  <span>{names || "No students assigned"}</span>
                  <span>
                    {lessons.length} lessons ·{" "}
                    {course.meetingDays.map((d) => d[0].toUpperCase() + d[1]).join(" ")}
                  </span>
                  {next && next.item.kind === "lesson" && (
                    <span>
                      Next: <b>{next.item.title || "(untitled)"}</b> ·{" "}
                      {formatDate(next.date!)}
                    </span>
                  )}
                  {overflow > 0 && (
                    <span className="w-fit rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-700">
                      ⚠ {overflow} past last class day
                    </span>
                  )}
                </div>
              </a>
            );
          })}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            const id = addCourse(newName.trim(), newLiteracy);
            setNewName("");
            window.location.hash = `#/course/${id}`;
          }}
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New course name (e.g. Emery Reading)"
            className="w-72 rounded border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          {/* What KIND of lessons this group has. A structured literacy
              course gets the fourteen components in order and the scope
              and sequence; anything else gets the usual free sections. */}
          <span className="flex overflow-hidden rounded border border-slate-300">
            {([false, true] as const).map((v) => (
              <button
                key={String(v)}
                type="button"
                data-course-format={v ? "literacy" : "standard"}
                aria-pressed={newLiteracy === v}
                onClick={() => setNewLiteracy(v)}
                className={`px-2.5 py-1.5 text-sm font-medium ${
                  newLiteracy === v
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {v ? "📖 Structured literacy" : "Ordinary lessons"}
              </button>
            ))}
          </span>
          <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
            + Create course
          </button>
          <p className="w-full text-xs text-slate-500">
            {newLiteracy
              ? "Lessons come ready with the fourteen components in order, and the group works from your scope and sequence."
              : "Lessons start from whichever template you pick, as they always have."}
          </p>
        </form>
      </section>
    </div>
  );
}
