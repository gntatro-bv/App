import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Course, Lesson } from "../types";
import { assignDates, formatDate } from "../lib/scheduling";

type Scope = "day" | "week" | "range" | "tag" | "keyword";

interface Fields {
  sections: boolean;
  standards: boolean;
  notes: boolean;
  tags: boolean;
  attachments: boolean;
}

interface Row {
  course: Course;
  lesson: Lesson;
  date: string | null;
}

function addDaysISO(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

/** Print-to-PDF export with user-selected scope and fields. */
export function YearExport() {
  const courses = usePlanStore((s) => s.courses);
  const calendar = usePlanStore((s) => s.calendar);

  const today = new Date().toISOString().slice(0, 10);
  const [scope, setScope] = useState<Scope>("week");
  const [day, setDay] = useState(today);
  const [rangeStart, setRangeStart] = useState(today);
  const [rangeEnd, setRangeEnd] = useState(addDaysISO(today, 13));
  const [tag, setTag] = useState("");
  const [keyword, setKeyword] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [fields, setFields] = useState<Fields>({
    sections: true,
    standards: true,
    notes: true,
    tags: false,
    attachments: true,
  });

  const rows = useMemo((): Row[] => {
    const out: Row[] = [];
    for (const course of courses) {
      if (courseFilter && course.id !== courseFilter) continue;
      for (const s of assignDates(calendar, course)) {
        if (s.item.kind !== "lesson") continue;
        const lesson = s.item;
        const date = s.date;
        let keep = false;
        switch (scope) {
          case "day":
            keep = date === day;
            break;
          case "week": {
            const end = addDaysISO(day, 6);
            keep = !!date && date >= day && date <= end;
            break;
          }
          case "range":
            keep = !!date && date >= rangeStart && date <= rangeEnd;
            break;
          case "tag":
            keep =
              tag.trim() !== "" &&
              lesson.tags.some(
                (t) => t.toLowerCase() === tag.trim().toLowerCase(),
              );
            break;
          case "keyword": {
            const q = keyword.trim().toLowerCase();
            keep =
              q !== "" &&
              [
                lesson.title,
                lesson.notes,
                lesson.standards,
                lesson.tags.join(" "),
                ...lesson.sections.map((x) => x.content),
                ...lesson.attachments.map((a) => a.title),
              ]
                .join(" ")
                .toLowerCase()
                .includes(q);
            break;
          }
        }
        if (keep) out.push({ course, lesson, date });
      }
    }
    return out.sort((a, b) =>
      a.date === b.date
        ? a.course.name.localeCompare(b.course.name)
        : (a.date ?? "9999") < (b.date ?? "9999")
          ? -1
          : 1,
    );
  }, [courses, calendar, scope, day, rangeStart, rangeEnd, tag, keyword, courseFilter]);

  const toggle = (k: keyof Fields) =>
    setFields({ ...fields, [k]: !fields[k] });

  return (
    <div className="mx-auto max-w-3xl p-4 print:max-w-none print:p-0">
      <header className="mb-4 flex items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/year"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Year Planner
          </a>
          <h1 className="text-xl font-bold">Export / Print</h1>
        </div>
        <button
          onClick={() => window.print()}
          disabled={rows.length === 0}
          className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Print / Save as PDF
        </button>
      </header>

      <section className="mb-4 rounded-lg border border-slate-200 bg-white p-3 shadow-sm no-print">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {(
            [
              ["day", "Single day"],
              ["week", "Week"],
              ["range", "Date range"],
              ["tag", "Unit / tag"],
              ["keyword", "Keyword"],
            ] as [Scope, string][]
          ).map(([s, label]) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={`rounded px-2.5 py-1 text-sm font-medium ${
                scope === s
                  ? "bg-slate-800 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          {(scope === "day" || scope === "week") && (
            <label className="flex items-center gap-1.5">
              {scope === "week" ? "Week starting" : "Day"}
              <input
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1"
              />
            </label>
          )}
          {scope === "range" && (
            <>
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1"
              />
              →
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1"
              />
            </>
          )}
          {scope === "tag" && (
            <input
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="tag, e.g. unit-3"
              className="rounded border border-slate-300 px-2 py-1"
            />
          )}
          {scope === "keyword" && (
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="keyword"
              className="rounded border border-slate-300 px-2 py-1"
            />
          )}
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2 flex flex-wrap gap-3 border-t border-slate-100 pt-2 text-sm">
          <span className="text-slate-500">Include:</span>
          {(
            [
              ["sections", "Sections"],
              ["standards", "Standards"],
              ["notes", "Notes"],
              ["tags", "Tags"],
              ["attachments", "Attachments"],
            ] as [keyof Fields, string][]
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={fields[k]}
                onChange={() => toggle(k)}
                className="accent-indigo-600"
              />
              {label}
            </label>
          ))}
        </div>
      </section>

      <p className="mb-2 text-sm text-slate-500 no-print">
        {rows.length} lesson{rows.length === 1 ? "" : "s"} in scope.
      </p>

      {/* Printable body */}
      <div className="flex flex-col gap-3">
        {rows.map(({ course, lesson, date }) => (
          <div
            key={lesson.id}
            className="rounded border border-slate-300 p-3 text-sm"
            style={{ breakInside: "avoid" }}
          >
            <div className="mb-1 flex items-baseline justify-between gap-2 border-b border-slate-200 pb-1">
              <span className="font-bold">
                {lesson.title || "(untitled lesson)"}
              </span>
              <span className="text-xs text-slate-500">
                {course.name} · {date ? formatDate(date) : "unscheduled"}
              </span>
            </div>
            {fields.sections &&
              lesson.sections
                .filter((s) => s.visible && s.content.trim())
                .map((s) => (
                  <div key={s.id} className="mt-1">
                    <span className="font-semibold">{s.name}: </span>
                    <span className="whitespace-pre-line">{s.content}</span>
                  </div>
                ))}
            {fields.standards && lesson.standards.trim() && (
              <div className="mt-1 text-xs text-slate-600">
                <span className="font-semibold">Standards:</span>{" "}
                {lesson.standards}
              </div>
            )}
            {fields.notes && lesson.notes.trim() && (
              <div className="mt-1 text-xs text-slate-600">
                <span className="font-semibold">Notes:</span> {lesson.notes}
              </div>
            )}
            {fields.tags && lesson.tags.length > 0 && (
              <div className="mt-1 text-xs text-slate-600">
                {lesson.tags.map((t) => `#${t}`).join(" ")}
              </div>
            )}
            {fields.attachments && lesson.attachments.length > 0 && (
              <div className="mt-1 text-xs text-slate-600">
                <span className="font-semibold">Resources:</span>{" "}
                {lesson.attachments
                  .map((a) => (a.kind === "link" ? `${a.title} (${a.url})` : a.title))
                  .join(" · ")}
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <p className="py-8 text-center text-slate-500 no-print">
            Nothing in scope — adjust the filters above.
          </p>
        )}
      </div>
    </div>
  );
}
