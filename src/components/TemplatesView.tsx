import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { LessonTemplate } from "../types";

export function TemplatesView() {
  const templates = usePlanStore((s) => s.templates);
  const addTemplate = usePlanStore((s) => s.addTemplate);
  const [newName, setNewName] = useState("");

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex items-center gap-3">
        <a
          href="#/year"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Year Planner
        </a>
        <h1 className="text-xl font-bold">Lesson Templates</h1>
      </header>
      <p className="mb-4 text-sm text-slate-600">
        A template pre-fills a new lesson's sections and standards. Pick one
        in the "Add lesson" form on any course.
      </p>

      <div className="flex flex-col gap-3">
        {templates.map((t) => (
          <TemplateCard key={t.id} template={t} />
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          addTemplate(newName.trim());
          setNewName("");
        }}
        className="mt-4 flex gap-2"
      >
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New template name"
          className="w-64 rounded border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
          + Add template
        </button>
      </form>
    </div>
  );
}

function TemplateCard({ template }: { template: LessonTemplate }) {
  const updateTemplate = usePlanStore((s) => s.updateTemplate);
  const removeTemplate = usePlanStore((s) => s.removeTemplate);
  const [newSection, setNewSection] = useState("");

  const setSections = (sections: LessonTemplate["sections"]) =>
    updateTemplate(template.id, { sections });

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= template.sections.length) return;
    const sections = [...template.sections];
    [sections[i], sections[j]] = [sections[j], sections[i]];
    setSections(sections);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <input
          value={template.name}
          onChange={(e) =>
            updateTemplate(template.id, { name: e.target.value })
          }
          className="w-64 rounded border border-transparent px-1 text-base font-bold hover:border-slate-300 focus:border-slate-300 focus:outline-none"
        />
        <button
          onClick={() => {
            if (confirm(`Delete template "${template.name}"?`))
              removeTemplate(template.id);
          }}
          className="ml-auto rounded px-1.5 text-sm text-rose-600 hover:bg-rose-50"
        >
          ×
        </button>
      </div>

      <div className="flex flex-col gap-1">
        {template.sections.map((s, i) => (
          <div key={i} className="flex items-center gap-1.5 text-sm">
            <button
              onClick={() => move(i, -1)}
              className="rounded px-1 text-xs text-slate-400 hover:bg-slate-100"
              title="Move up"
            >
              ▲
            </button>
            <button
              onClick={() => move(i, 1)}
              className="rounded px-1 text-xs text-slate-400 hover:bg-slate-100"
              title="Move down"
            >
              ▼
            </button>
            <input
              value={s.name}
              onChange={(e) =>
                setSections(
                  template.sections.map((x, j) =>
                    j === i ? { ...x, name: e.target.value } : x,
                  ),
                )
              }
              className={`w-48 rounded border border-slate-200 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400 ${
                s.visible ? "" : "opacity-50"
              }`}
            />
            <input
              value={s.defaultContent}
              onChange={(e) =>
                setSections(
                  template.sections.map((x, j) =>
                    j === i ? { ...x, defaultContent: e.target.value } : x,
                  ),
                )
              }
              placeholder="Default content (optional)"
              className="w-full rounded border border-slate-200 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <button
              onClick={() =>
                setSections(
                  template.sections.map((x, j) =>
                    j === i ? { ...x, visible: !x.visible } : x,
                  ),
                )
              }
              title={s.visible ? "Shown by default" : "Hidden by default"}
              className="rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100"
            >
              {s.visible ? "👁" : "🚫"}
            </button>
            <button
              onClick={() =>
                setSections(template.sections.filter((_, j) => j !== i))
              }
              className="rounded px-1 text-rose-600 hover:bg-rose-50"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newSection.trim()) return;
            setSections([
              ...template.sections,
              { name: newSection.trim(), defaultContent: "", visible: true },
            ]);
            setNewSection("");
          }}
        >
          <input
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
            placeholder="+ add section"
            className="w-40 rounded border border-slate-300 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </form>
        <input
          value={template.standards}
          onChange={(e) =>
            updateTemplate(template.id, { standards: e.target.value })
          }
          placeholder="Default standards (optional)"
          className="w-64 rounded border border-slate-300 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </div>
    </div>
  );
}
