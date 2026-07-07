import { useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { Attachment, Lesson } from "../types";
import { uid } from "../lib/defaults";
import { assignDates, formatDate } from "../lib/scheduling";

interface Props {
  courseId: string;
  lessonId: string;
}

/** Files bigger than this become too heavy for localStorage. */
const FILE_CAP_BYTES = 300 * 1024;

export function LessonEditor({ courseId, lessonId }: Props) {
  const course = usePlanStore((s) =>
    s.courses.find((c) => c.id === courseId),
  );
  const calendar = usePlanStore((s) => s.calendar);
  const updateLesson = usePlanStore((s) => s.updateLesson);

  const lesson = course?.items.find(
    (it): it is Lesson => it.id === lessonId && it.kind === "lesson",
  );

  if (!course || !lesson) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-600">Lesson not found.</p>
        <a href="#/year" className="mt-2 inline-block text-indigo-600 underline">
          Back to Year Planner
        </a>
      </div>
    );
  }

  const patch = (p: Parameters<typeof updateLesson>[2]) =>
    updateLesson(course.id, lesson.id, p);

  const scheduled = assignDates(calendar, course).find(
    (s) => s.item.id === lesson.id,
  );

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <a
          href={`#/course/${course.id}`}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← {course.name}
        </a>
        <span className="text-sm text-slate-500">
          {scheduled?.date
            ? `Scheduled ${formatDate(scheduled.date)}${scheduled.pinned ? " 🔒" : ""}`
            : "Unscheduled (past last class day)"}
        </span>
      </header>

      <input
        value={lesson.title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Lesson title"
        className="mb-4 w-full rounded border border-slate-300 px-3 py-2 text-xl font-bold focus:outline-none focus:ring-1 focus:ring-indigo-400"
      />

      <SectionList lesson={lesson} onPatch={patch} />

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col text-sm">
          <span className="mb-1 font-semibold uppercase tracking-wide text-slate-500">
            Standards
          </span>
          <textarea
            value={lesson.standards}
            onChange={(e) => patch({ standards: e.target.value })}
            rows={2}
            className="rounded border border-slate-300 p-2 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </label>
        <label className="flex flex-col text-sm">
          <span className="mb-1 font-semibold uppercase tracking-wide text-slate-500">
            Notes
          </span>
          <textarea
            value={lesson.notes}
            onChange={(e) => patch({ notes: e.target.value })}
            rows={2}
            className="rounded border border-slate-300 p-2 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </label>
      </div>

      <label className="mt-4 flex flex-col text-sm">
        <span className="mb-1 font-semibold uppercase tracking-wide text-slate-500">
          Tags (comma-separated — used by search & export)
        </span>
        <input
          value={lesson.tags.join(", ")}
          onChange={(e) =>
            patch({
              tags: e.target.value
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            })
          }
          placeholder="unit-3, phonics"
          className="rounded border border-slate-300 px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </label>

      <Attachments lesson={lesson} onPatch={patch} />
    </div>
  );
}

function SectionList({
  lesson,
  onPatch,
}: {
  lesson: Lesson;
  onPatch: (p: { sections: Lesson["sections"] }) => void;
}) {
  const [newName, setNewName] = useState("");
  const set = (sections: Lesson["sections"]) => onPatch({ sections });

  return (
    <div className="flex flex-col gap-2">
      {lesson.sections.map((s) => (
        <div
          key={s.id}
          className={`rounded border border-slate-200 bg-white p-2 ${
            s.visible ? "" : "opacity-50"
          }`}
        >
          <div className="mb-1 flex items-center gap-2">
            <input
              value={s.name}
              onChange={(e) =>
                set(
                  lesson.sections.map((x) =>
                    x.id === s.id ? { ...x, name: e.target.value } : x,
                  ),
                )
              }
              className="w-48 rounded border border-transparent px-1 text-sm font-semibold hover:border-slate-300 focus:border-slate-300 focus:outline-none"
            />
            <button
              onClick={() =>
                set(
                  lesson.sections.map((x) =>
                    x.id === s.id ? { ...x, visible: !x.visible } : x,
                  ),
                )
              }
              title={s.visible ? "Hide from exports/prints" : "Show"}
              className="ml-auto rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100"
            >
              {s.visible ? "👁 shown" : "🚫 hidden"}
            </button>
            <button
              onClick={() =>
                set(lesson.sections.filter((x) => x.id !== s.id))
              }
              title="Remove section"
              className="rounded px-1.5 text-sm text-rose-600 hover:bg-rose-50"
            >
              ×
            </button>
          </div>
          <textarea
            value={s.content}
            onChange={(e) =>
              set(
                lesson.sections.map((x) =>
                  x.id === s.id ? { ...x, content: e.target.value } : x,
                ),
              )
            }
            rows={2}
            className="w-full rounded border border-slate-200 p-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          set([
            ...lesson.sections,
            { id: uid(), name: newName.trim(), content: "", visible: true },
          ]);
          setNewName("");
        }}
        className="flex gap-2"
      >
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="+ add section (e.g. Do Now)"
          className="w-56 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </form>
    </div>
  );
}

function Attachments({
  lesson,
  onPatch,
}: {
  lesson: Lesson;
  onPatch: (p: { attachments: Attachment[] }) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  const addFile = (file: File) => {
    if (file.size > FILE_CAP_BYTES) {
      setMessage(
        `"${file.name}" is ${Math.round(file.size / 1024)} KB — too big to store in the app (limit ${FILE_CAP_BYTES / 1024} KB). Upload it to Drive and attach the link instead.`,
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onPatch({
        attachments: [
          ...lesson.attachments,
          {
            id: uid(),
            title: file.name,
            url: "",
            kind: "file",
            dataUrl: String(reader.result),
          },
        ],
      });
      setMessage("");
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="mt-4">
      <span className="mb-1 block text-sm font-semibold uppercase tracking-wide text-slate-500">
        Attachments
      </span>
      <div className="flex flex-col gap-1.5">
        {lesson.attachments.map((a) => (
          <div
            key={a.id}
            className="flex items-center gap-2 rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
          >
            <span>{a.kind === "file" ? "📎" : "🔗"}</span>
            {a.kind === "link" ? (
              <a
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="truncate text-indigo-600 underline"
              >
                {a.title || a.url}
              </a>
            ) : (
              <a
                href={a.dataUrl}
                download={a.title}
                className="truncate text-indigo-600 underline"
              >
                {a.title}
              </a>
            )}
            <button
              onClick={() =>
                onPatch({
                  attachments: lesson.attachments.filter(
                    (x) => x.id !== a.id,
                  ),
                })
              }
              className="ml-auto rounded px-1.5 text-rose-600 hover:bg-rose-50"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!url.trim()) return;
          const u = url.trim().match(/^https?:\/\//)
            ? url.trim()
            : `https://${url.trim()}`;
          onPatch({
            attachments: [
              ...lesson.attachments,
              { id: uid(), title: title.trim() || u, url: u, kind: "link" },
            ],
          });
          setUrl("");
          setTitle("");
        }}
        className="mt-2 flex flex-wrap items-center gap-2"
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          className="w-64 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Link title (searchable)"
          className="w-48 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        <button className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900">
          + Add link
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          📎 Attach small file
        </button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) addFile(f);
            e.target.value = "";
          }}
        />
      </form>
      {message && <p className="mt-1 text-xs text-rose-700">{message}</p>}
      <p className="mt-1 text-xs text-slate-500">
        Files are stored inside the app (small ones only). For worksheets and
        slides, prefer links to Drive.
      </p>
    </section>
  );
}
