import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Course, DayKey } from "../types";
import { DAYS } from "../types";
import { courseLook } from "../lib/colors";
import {
  assignDates,
  formatDate,
  overflowCount,
  rotationOf,
} from "../lib/scheduling";

interface Props {
  courseId: string;
}

export function CourseView({ courseId }: Props) {
  const course = usePlanStore((s) =>
    s.courses.find((c) => c.id === courseId),
  );
  const calendar = usePlanStore((s) => s.calendar);
  const templates = usePlanStore((s) => s.templates);
  const litSkills = usePlanStore((s) => s.litSkills);
  /** Where this group is working, for the chip beside the name. */
  const litLabel = (() => {
    const at = course?.literacy?.throughSkillId;
    if (!at) return "Set the scope & sequence";
    const i = litSkills.findIndex((x) => x.id === at);
    return i < 0
      ? "Set the scope & sequence"
      : `${litSkills[i].label} · ${i + 1} of ${litSkills.length}`;
  })();
  const store = usePlanStore();
  const canUndo = usePlanStore((s) => s.courseHistory.length > 0);

  const [newTitle, setNewTitle] = useState("");
  const [templateId, setTemplateId] = useState<string>("");
  const [bumpTarget, setBumpTarget] = useState<string | null>(null);
  const [bumpN, setBumpN] = useState(1);
  const [showSettings, setShowSettings] = useState(false);

  if (!course) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-600">Course not found.</p>
        <a href="#/year" className="mt-2 inline-block text-indigo-600 underline">
          Back to Year Planner
        </a>
      </div>
    );
  }

  const sched = assignDates(calendar, course);
  const overflowNow = sched.filter((s) => s.date === null).length;
  const look = courseLook(course, store.students, store.sessionTypes);

  /** Bump with overflow warning when the shift pushes lessons off the end. */
  const doBump = (itemId: string, n: number) => {
    if (n > 0) {
      const i = course.items.findIndex((it) => it.id === itemId);
      if (i < 0) return;
      const hypothetical = [...course.items];
      hypothetical.splice(
        i,
        0,
        ...Array.from({ length: n }, (_, k) => ({
          id: `tmp${k}`,
          kind: "gap" as const,
          label: "",
        })),
      );
      const after = overflowCount(calendar, course, hypothetical);
      if (
        after > overflowNow &&
        !confirm(
          `This bump pushes ${after} lesson${after === 1 ? "" : "s"} past the last class day (they stay in the list as “unscheduled”). Continue?`,
        )
      )
        return;
    }
    store.beginCourseStroke();
    store.bumpItem(course.id, itemId, n);
    setBumpTarget(null);
  };

  const doExtend = (lessonId: string, n: number) => {
    const i = course.items.findIndex((it) => it.id === lessonId);
    if (i < 0) return;
    const hypothetical = [...course.items];
    hypothetical.splice(
      i + 1,
      0,
      ...Array.from({ length: n }, (_, k) => ({
        id: `tmp${k}`,
        kind: "gap" as const,
        label: "",
      })),
    );
    const after = overflowCount(calendar, course, hypothetical);
    if (
      after > overflowNow &&
      !confirm(
        `Extending pushes ${after} lesson${after === 1 ? "" : "s"} past the last class day (they stay listed as “unscheduled”). Continue?`,
      )
    )
      return;
    store.beginCourseStroke();
    store.extendLesson(course.id, lessonId, n);
  };

  return (
    <div className="mx-auto max-w-4xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <a
            href="#/year"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Year Planner
          </a>
          <h1 className="text-xl font-bold">{course.name}</h1>
          {course.literacy && (
            <a
              data-course-literacy
              href={`#/literacy?course=${course.id}`}
              title="The scope and sequence, and how far along this group is working"
              className="rounded-full bg-violet-100 px-2.5 py-1 text-sm font-semibold text-violet-800 hover:bg-violet-200"
            >
              📖 {litLabel}
            </a>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => store.undoCourses()}
            disabled={!canUndo}
            title="Undo last change"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              canUndo
                ? "border-slate-300 hover:bg-slate-100"
                : "cursor-not-allowed border-slate-200 text-slate-300"
            }`}
          >
            ↩ Undo
          </button>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            ⚙ Settings
          </button>
        </div>
      </header>

      {showSettings && <CourseSettings course={course} />}

      {overflowNow > 0 && (
        <p className="mb-3 rounded border border-rose-300 bg-rose-50 p-2 text-sm font-medium text-rose-800">
          ⚠ {overflowNow} lesson{overflowNow === 1 ? "" : "s"} fall past the
          last class day and are unscheduled — remove open days, extend the
          term, or trim lessons.
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        {sched.length === 0 && (
          <p className="p-6 text-center text-sm text-slate-500">
            No lessons yet — add the first one below.
          </p>
        )}
        {sched.map(({ item, date, pinned }) => {
          const rotation = date ? rotationOf(calendar, date) : "";
          return (
            <div
              key={item.id}
              className={`flex items-center gap-2 border-b border-slate-100 px-3 py-2 ${
                date === null ? "bg-rose-50" : ""
              }`}
            >
              <div className="w-28 shrink-0 text-xs tabular-nums">
                {date ? (
                  <>
                    <span className="font-semibold">{formatDate(date)}</span>
                    {rotation && (
                      <span className="ml-1 rounded bg-slate-200 px-1 text-[10px] font-bold">
                        {rotation}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="font-semibold text-rose-700">
                    Unscheduled
                  </span>
                )}
              </div>

              {item.kind === "gap" ? (
                <>
                  <span className="flex-1 text-sm italic text-slate-400">
                    — {item.label || "Open day"} —
                  </span>
                  <button
                    onClick={() => {
                      store.beginCourseStroke();
                      store.removeItem(course.id, item.id);
                    }}
                    title="Remove open day (pulls later lessons earlier)"
                    className="rounded px-1.5 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    ×
                  </button>
                </>
              ) : (
                <>
                  <a
                    href={`#/lesson/${course.id}/${item.id}`}
                    className={`flex-1 truncate rounded px-2 py-1 text-sm font-medium hover:ring-1 hover:ring-indigo-300 ${look.className}`}
                    style={look.style}
                  >
                    {pinned && <span title="Locked to date">🔒 </span>}
                    {item.title || "(untitled lesson)"}
                    {item.tags.length > 0 && (
                      <span className="ml-2 text-[10px] font-normal text-slate-500">
                        {item.tags.map((t) => `#${t}`).join(" ")}
                      </span>
                    )}
                  </a>

                  {pinned ? (
                    <input
                      type="date"
                      value={item.pinnedDate}
                      onChange={(e) => {
                        store.beginCourseStroke();
                        store.setPinned(course.id, item.id, e.target.value);
                      }}
                      className="rounded border border-slate-300 px-1 py-0.5 text-xs"
                      title="Locked date"
                    />
                  ) : (
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => doBump(item.id, -1)}
                        title="Bump back one class period (uses an open day before it)"
                        className="rounded px-1.5 py-0.5 text-xs hover:bg-slate-100"
                      >
                        ◀
                      </button>
                      <button
                        onClick={() => doBump(item.id, 1)}
                        title="Bump forward one class period"
                        className="rounded px-1.5 py-0.5 text-xs hover:bg-slate-100"
                      >
                        ▶
                      </button>
                      <button
                        onClick={() => {
                          setBumpTarget(
                            bumpTarget === item.id ? null : item.id,
                          );
                          setBumpN(2);
                        }}
                        title="Bump by N periods"
                        className="rounded px-1 py-0.5 text-xs hover:bg-slate-100"
                      >
                        ±N
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => doExtend(item.id, 1)}
                    title="Extend: copy this lesson to the next period, shifting the rest forward"
                    className="rounded px-1.5 py-0.5 text-xs hover:bg-slate-100"
                  >
                    ⧉
                  </button>
                  <button
                    onClick={() => {
                      store.beginCourseStroke();
                      store.setPinned(
                        course.id,
                        item.id,
                        pinned ? null : date,
                      );
                    }}
                    disabled={!pinned && !date}
                    title={
                      pinned
                        ? "Unlock (rejoin the flow)"
                        : "Lock to this date (bumps flow around it)"
                    }
                    className="rounded px-1.5 py-0.5 text-xs hover:bg-slate-100"
                  >
                    {pinned ? "🔓" : "🔒"}
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Delete "${item.title || "this lesson"}"?`)) {
                        store.beginCourseStroke();
                        store.removeItem(course.id, item.id);
                      }
                    }}
                    title="Delete lesson"
                    className="rounded px-1.5 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    ×
                  </button>
                </>
              )}

              {bumpTarget === item.id && (
                <div className="flex items-center gap-1 rounded border border-indigo-300 bg-indigo-50 px-2 py-1">
                  <input
                    type="number"
                    min={1}
                    value={bumpN}
                    onChange={(e) =>
                      setBumpN(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-12 rounded border border-slate-300 px-1 py-0.5 text-xs"
                  />
                  <button
                    onClick={() => doBump(item.id, -bumpN)}
                    className="rounded bg-white px-1.5 py-0.5 text-xs hover:bg-slate-100"
                  >
                    ◀ back
                  </button>
                  <button
                    onClick={() => doBump(item.id, bumpN)}
                    className="rounded bg-white px-1.5 py-0.5 text-xs hover:bg-slate-100"
                  >
                    fwd ▶
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newTitle.trim()) return;
          store.beginCourseStroke();
          store.addLesson(course.id, templateId || null, newTitle.trim());
          setNewTitle("");
        }}
        className="mt-3 flex flex-wrap items-end gap-2"
      >
        <label className="flex flex-col text-sm">
          <span className="mb-1 text-slate-700">New lesson</span>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Lesson title"
            className="w-64 rounded border border-slate-300 px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </label>
        {/* A structured literacy lesson has a fixed shape, so there is
            no template to choose — saying so beats a dropdown that
            silently does nothing. */}
        {course.literacy ? (
          <p
            data-lit-lesson-note
            className="mb-1 max-w-sm text-xs text-slate-600"
          >
            Comes ready with the fourteen components in order — handwriting
            through reading — so there is no template to pick.
          </p>
        ) : (
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">Template</span>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1.5"
            >
              <option value="">(none)</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
          + Add lesson
        </button>
      </form>

      <p className="mt-3 text-xs text-slate-500">
        ▶/◀ bump one class period · ±N bumps several · ⧉ extends (copies the
        lesson forward) · 🔒 locks a lesson to its date so shifts flow around
        it. Open days are placeholders you can delete to pull lessons
        earlier.
      </p>
    </div>
  );
}

function CourseSettings({ course }: { course: Course }) {
  const students = usePlanStore((s) => s.students);
  const calendar = usePlanStore((s) => s.calendar);
  const updateCourse = usePlanStore((s) => s.updateCourse);
  const removeCourse = usePlanStore((s) => s.removeCourse);
  const setCourseSkipDate = usePlanStore((s) => s.setCourseSkipDate);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);
  const [skipDate, setSkipDate] = useState("");
  const [skipReason, setSkipReason] = useState("");

  const toggle = <T,>(arr: T[], v: T): T[] =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col text-sm">
          <span className="mb-1 text-slate-700">Course name</span>
          <input
            value={course.name}
            onChange={(e) => updateCourse(course.id, { name: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1.5"
          />
        </label>
        <label className="flex flex-col text-sm">
          <span className="mb-1 text-slate-700">Color / subject</span>
          <select
            value={course.type}
            onChange={(e) =>
              updateCourse(course.id, {
                type: e.target.value as Course["type"],
              })
            }
            className="rounded border border-slate-300 px-2 py-1.5"
          >
            {sessionTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>

        <div className="text-sm">
          <span className="mb-1 block text-slate-700">Students</span>
          <div className="flex flex-wrap gap-1">
            {students.map((st) => {
              const on = course.studentIds.includes(st.id);
              return (
                <button
                  key={st.id}
                  onClick={() =>
                    updateCourse(course.id, {
                      studentIds: toggle(course.studentIds, st.id),
                    })
                  }
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                    on
                      ? "border-indigo-400 bg-indigo-100 text-indigo-800"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {st.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-sm">
          <span className="mb-1 block text-slate-700">Meets on</span>
          <div className="flex gap-1">
            {DAYS.map((d) => {
              const on = course.meetingDays.includes(d.key);
              return (
                <button
                  key={d.key}
                  onClick={() =>
                    updateCourse(course.id, {
                      meetingDays: toggle(
                        course.meetingDays,
                        d.key,
                      ) as DayKey[],
                    })
                  }
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    on
                      ? "bg-slate-800 text-white"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {d.label.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {calendar.esyStart && calendar.esyEnd && (
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={!!course.includeEsy}
                onChange={(e) =>
                  updateCourse(course.id, { includeEsy: e.target.checked })
                }
                className="h-4 w-4 accent-indigo-600"
              />
              ☀️ Meets during ESY too — lessons keep flowing into the ESY
              window
            </label>
          )}
          {calendar.rotationLabels.length > 0 && (
            <div className="mt-2">
              <span className="mb-1 block text-slate-700">
                Rotation days (none = all)
              </span>
              <div className="flex gap-1">
                {calendar.rotationLabels.map((r) => {
                  const on = course.meetingRotation.includes(r);
                  return (
                    <button
                      key={r}
                      onClick={() =>
                        updateCourse(course.id, {
                          meetingRotation: toggle(course.meetingRotation, r),
                        })
                      }
                      className={`rounded px-2 py-1 text-xs font-bold ${
                        on
                          ? "bg-slate-800 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <span className="mb-1 block text-sm text-slate-700">
          Skip dates for this course only (assembly, field trip…)
        </span>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!skipDate) return;
            setCourseSkipDate(course.id, skipDate, skipReason.trim() || "Skipped");
            setSkipDate("");
            setSkipReason("");
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="date"
            value={skipDate}
            onChange={(e) => setSkipDate(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1 text-sm"
          />
          <input
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
            placeholder="Reason"
            className="w-40 rounded border border-slate-300 px-2 py-1 text-sm"
          />
          <button className="rounded bg-slate-800 px-2.5 py-1 text-sm text-white hover:bg-slate-900">
            + Skip
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(course.skipDates)
            .sort()
            .map(([d, reason]) => (
              <span
                key={d}
                className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs"
              >
                {formatDate(d)} · {reason}
                <button
                  onClick={() => setCourseSkipDate(course.id, d, null)}
                  className="text-rose-600"
                >
                  ×
                </button>
              </span>
            ))}
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <button
          onClick={() => {
            if (confirm(`Delete course "${course.name}" and all its lessons?`)) {
              removeCourse(course.id);
              window.location.hash = "#/year";
            }
          }}
          className="rounded border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
        >
          Delete course
        </button>
      </div>
    </section>
  );
}
