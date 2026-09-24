import { uid } from "../lib/defaults";
import { MAX_LEVELS, MIN_LEVELS, resizeLevels } from "../lib/rubrics";
import type { RubricDef } from "../types";

/**
 * Setting up the rubric a goal offers.
 *
 * Two shapes, because two kinds of goal need two kinds of rubric:
 *
 * - **Shared** names the levels once and judges every category against
 *   those same words. Quick to write and quick to tap.
 * - **Written out** gives every box its own words. Executive functioning
 *   is the case that needs it — "usually" means something different for
 *   starting a task than it does for packing a bag, and a shared column
 *   quietly asks two different questions under one heading.
 *
 * Switching between them never throws anything away: the level names
 * stay, and cells already written stay with their category, so a rubric
 * can be tried both ways.
 */
export function RubricEditor({
  rubric,
  onChange,
  onRemove,
}: {
  rubric: RubricDef;
  onChange: (next: RubricDef) => void;
  onRemove: () => void;
}) {
  const cells = rubric.style === "cells";
  const setLevels = (n: number) => onChange(resizeLevels(rubric, n));

  const setCell = (catId: string, i: number, text: string) =>
    onChange({
      ...rubric,
      categories: rubric.categories.map((c) => {
        if (c.id !== catId) return c;
        const next = Array.from(
          { length: rubric.levels.length },
          (_, k) => c.cells?.[k] ?? "",
        );
        next[i] = text;
        return { ...c, cells: next };
      }),
    });

  const patchCat = (catId: string, patch: Record<string, unknown>) =>
    onChange({
      ...rubric,
      categories: rubric.categories.map((c) =>
        c.id === catId ? { ...c, ...patch } : c,
      ),
    });

  return (
    <div
      data-rubric-editor
      className="mb-2 ml-1 rounded-lg border border-sky-200 bg-sky-50/70 p-2 text-xs"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-semibold text-sky-900">Scale</span>
        <select
          data-rubric-levels
          value={rubric.levels.length}
          onChange={(e) => setLevels(Number(e.target.value))}
          className="rounded border border-sky-200 bg-white px-1 py-0.5"
        >
          {Array.from(
            { length: MAX_LEVELS - MIN_LEVELS + 1 },
            (_, i) => i + MIN_LEVELS,
          ).map((n) => (
            <option key={n} value={n}>
              {n} levels
            </option>
          ))}
        </select>
        <div className="flex overflow-hidden rounded border border-sky-300">
          <button
            data-rubric-style="shared"
            onClick={() => onChange({ ...rubric, style: "shared" })}
            className={`px-2 py-0.5 font-medium ${
              cells ? "bg-white text-sky-800" : "bg-sky-700 text-white"
            }`}
          >
            Same words for every category
          </button>
          <button
            data-rubric-style="cells"
            onClick={() => onChange({ ...rubric, style: "cells" })}
            className={`px-2 py-0.5 font-medium ${
              cells ? "bg-sky-700 text-white" : "bg-white text-sky-800"
            }`}
          >
            Write out every box
          </button>
        </div>
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {rubric.levels.map((label, i) => (
          <label key={i} className="flex items-center gap-1">
            <span className="rounded bg-sky-200 px-1 font-bold text-sky-900 tabular-nums">
              {i + 1}
            </span>
            <input
              data-rubric-level={i + 1}
              value={label}
              onChange={(e) => {
                const levels = [...rubric.levels];
                levels[i] = e.target.value;
                onChange({ ...rubric, levels });
              }}
              className="w-28 rounded border border-sky-200 px-1 py-0.5"
            />
          </label>
        ))}
      </div>
      <p className="mb-2 text-[11px] text-slate-600">
        {cells
          ? "The level names are the column headings; what staff read and tap is what you type in each box. An empty box falls back to the heading, so a half-written rubric still works."
          : "Low to high — the last column is the top score. Every category is judged against these same words."}
      </p>

      <div className="mb-1 font-semibold text-sky-900">
        What they rate ({rubric.categories.length})
      </div>

      {cells ? (
        <div className="flex flex-col gap-2">
          {rubric.categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded border border-sky-200 bg-white/70 p-1.5"
            >
              <div className="mb-1 flex items-start gap-1">
                <input
                  data-rubric-cat={cat.id}
                  value={cat.label}
                  placeholder="Category — what they're judging"
                  onChange={(e) => patchCat(cat.id, { label: e.target.value })}
                  className="flex-1 rounded border border-sky-200 px-1 py-0.5 font-medium"
                />
                <button
                  onClick={() =>
                    onChange({
                      ...rubric,
                      categories: rubric.categories.filter(
                        (c) => c.id !== cat.id,
                      ),
                    })
                  }
                  title="Remove this category"
                  className="px-1 font-bold text-rose-600"
                >
                  ×
                </button>
              </div>
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${rubric.levels.length}, minmax(0, 1fr))`,
                }}
              >
                {rubric.levels.map((label, i) => (
                  <div key={i} className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-medium text-slate-500">
                      {i + 1} · {label}
                    </span>
                    <textarea
                      data-rubric-cell={`${cat.id}|${i + 1}`}
                      value={cat.cells?.[i] ?? ""}
                      rows={3}
                      placeholder={`What a ${i + 1} looks like here`}
                      onChange={(e) => setCell(cat.id, i, e.target.value)}
                      className="rounded border border-sky-200 px-1 py-0.5 text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {rubric.categories.map((cat) => (
            <div key={cat.id} className="flex items-start gap-1">
              <div className="flex flex-1 flex-col gap-0.5">
                <input
                  data-rubric-cat={cat.id}
                  value={cat.label}
                  placeholder="Category — what they're judging"
                  onChange={(e) => patchCat(cat.id, { label: e.target.value })}
                  className="rounded border border-sky-200 px-1 py-0.5 font-medium"
                />
                <input
                  value={cat.help ?? ""}
                  placeholder="Optional: a line of explanation for staff who don't know the IEP"
                  onChange={(e) =>
                    patchCat(cat.id, { help: e.target.value || undefined })
                  }
                  className="rounded border border-sky-100 px-1 py-0.5 text-[11px] text-slate-600"
                />
              </div>
              <button
                onClick={() =>
                  onChange({
                    ...rubric,
                    categories: rubric.categories.filter((c) => c.id !== cat.id),
                  })
                }
                title="Remove this category"
                className="px-1 font-bold text-rose-600"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        data-add-rubric-cat
        onClick={() =>
          onChange({
            ...rubric,
            categories: [
              ...rubric.categories,
              {
                id: uid(),
                label: "",
                ...(cells
                  ? { cells: rubric.levels.map(() => "") }
                  : {}),
              },
            ],
          })
        }
        className="mt-1 rounded bg-sky-200 px-2 py-0.5 font-medium text-sky-900 hover:bg-sky-300"
      >
        + Add category
      </button>
      <a
        href="#/rubrics"
        className="ml-2 rounded bg-white px-2 py-0.5 font-medium text-sky-800 underline"
      >
        Send this to staff →
      </a>
      <button
        data-rubric-remove
        onClick={() => {
          if (
            confirm(
              "Take the rubric off this goal? Rounds already sent keep their own copy and their answers.",
            )
          )
            onRemove();
        }}
        className="ml-2 rounded px-2 py-0.5 font-medium text-rose-600 hover:bg-rose-50"
      >
        Remove rubric
      </button>
      {rubric.categories.length === 0 && (
        <div className="mt-1 text-slate-500">
          A rubric with no categories has nothing to tap — add at least one.
        </div>
      )}
    </div>
  );
}
