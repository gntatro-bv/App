import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Course, Lesson } from "../types";
import { sessionHex } from "../lib/colors";
import { assignDates, formatDate } from "../lib/scheduling";

interface Hit {
  course: Course;
  lesson: Lesson;
  date: string | null;
  where: string[];
}

/** Case-insensitive full-text search across every lesson in every course. */
export function SearchView() {
  const courses = usePlanStore((s) => s.courses);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);
  const calendar = usePlanStore((s) => s.calendar);
  const duplicateLessonInto = usePlanStore((s) => s.duplicateLessonInto);
  const beginCourseStroke = usePlanStore((s) => s.beginCourseStroke);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");

  const hits = useMemo((): Hit[] => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: Hit[] = [];
    for (const course of courses) {
      const dates = new Map(
        assignDates(calendar, course).map((s) => [s.item.id, s.date]),
      );
      for (const item of course.items) {
        if (item.kind !== "lesson") continue;
        const where: string[] = [];
        const has = (text: string, label: string) => {
          if (text.toLowerCase().includes(q)) where.push(label);
        };
        has(item.title, "title");
        for (const s of item.sections) has(s.content, s.name || "section");
        has(item.notes, "notes");
        has(item.standards, "standards");
        has(item.tags.join(" "), "tags");
        for (const a of item.attachments) has(a.title, "attachment");
        if (where.length > 0) {
          out.push({
            course,
            lesson: item,
            date: dates.get(item.id) ?? null,
            where,
          });
        }
      }
    }
    return out;
  }, [query, courses, calendar]);

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex items-center gap-3">
        <a
          href="#/year"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Year Planner
        </a>
        <h1 className="text-xl font-bold">Search Lessons</h1>
      </header>

      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search titles, sections, notes, standards, tags, attachments…"
        className="mb-4 w-full rounded border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-1 focus:ring-indigo-400"
      />

      {query.trim().length >= 2 && (
        <p className="mb-2 text-sm text-slate-500">
          {hits.length} match{hits.length === 1 ? "" : "es"}
        </p>
      )}
      {copied && (
        <p className="mb-2 text-sm font-medium text-green-700">{copied}</p>
      )}

      <div className="flex flex-col gap-2">
        {hits.map(({ course, lesson, date, where }) => (
          <div
            key={lesson.id}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-sm"
          >
            <a
              href={`#/lesson/${course.id}/${lesson.id}`}
              className="min-w-0 flex-1 rounded px-2 py-1.5 text-slate-900 hover:ring-1 hover:ring-indigo-300"
              style={{ background: sessionHex(course.type, sessionTypes) }}
            >
              <div className="truncate text-sm font-semibold">
                {lesson.title || "(untitled lesson)"}
              </div>
              <div className="text-xs text-slate-600">
                {course.name} · {date ? formatDate(date) : "unscheduled"} ·
                found in {where.slice(0, 3).join(", ")}
              </div>
            </a>
            <select
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                beginCourseStroke();
                duplicateLessonInto(e.target.value, lesson);
                const target = courses.find((c) => c.id === e.target.value);
                setCopied(
                  `Copied "${lesson.title || "lesson"}" to the end of ${target?.name ?? "course"}.`,
                );
                e.target.value = "";
              }}
              className="rounded border border-slate-300 px-1.5 py-1 text-xs"
              title="Duplicate this lesson into a course"
            >
              <option value="">Copy to…</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        {query.trim().length >= 2 && hits.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500">
            Nothing found for “{query.trim()}”.
          </p>
        )}
      </div>
    </div>
  );
}
