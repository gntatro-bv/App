import { uid } from "../lib/defaults";
import { MAX_LEVELS, MIN_LEVELS, setLevelCount } from "../lib/rubrics";
import type { RubricDef } from "../types";

/**
 * Setting up the rubric a goal offers.
 *
 * The levels are named once for the whole rubric, not per category: a
 * rater taps a column, and a grid whose columns mean something
 * different on every row is a grid nobody reads carefully. What varies
 * per rubric is how MANY columns there are — a yes/working-on-it/got-it
 * needs three, a detailed behaviour scale wants six.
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
  const setLevels = (n: number) =>
    onChange({ ...rubric, levels: setLevelCount(rubric, n) });

  return (
    <div
      data-rubric-editor
      className="mb-2 ml-1 rounded-lg border border-sky-200 bg-sky-50/70 p-2 text-xs"
    >
      <div className="mb-2 flex items-center gap-2">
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
        <span className="text-slate-500">
          Low to high — the last column is the top score.
        </span>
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

      <div className="mb-1 font-semibold text-sky-900">
        What they rate ({rubric.categories.length})
      </div>
      <div className="flex flex-col gap-1">
        {rubric.categories.map((cat) => (
          <div key={cat.id} className="flex items-start gap-1">
            <div className="flex flex-1 flex-col gap-0.5">
              <input
                data-rubric-cat={cat.id}
                value={cat.label}
                placeholder="Category — what they're judging"
                onChange={(e) =>
                  onChange({
                    ...rubric,
                    categories: rubric.categories.map((c) =>
                      c.id === cat.id ? { ...c, label: e.target.value } : c,
                    ),
                  })
                }
                className="rounded border border-sky-200 px-1 py-0.5 font-medium"
              />
              <input
                value={cat.help ?? ""}
                placeholder="Optional: a line of explanation for staff who don't know the IEP"
                onChange={(e) =>
                  onChange({
                    ...rubric,
                    categories: rubric.categories.map((c) =>
                      c.id === cat.id
                        ? { ...c, help: e.target.value || undefined }
                        : c,
                    ),
                  })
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
      <button
        data-add-rubric-cat
        onClick={() =>
          onChange({
            ...rubric,
            categories: [
              ...rubric.categories,
              { id: uid(), label: "" },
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
