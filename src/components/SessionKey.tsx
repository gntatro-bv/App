import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The session-type legend, now editable: rename subjects, pick their row
 * colors (swatch or hex), add new ones, or remove ones you don't use. */
export function SessionKey() {
  const types = usePlanStore((s) => s.sessionTypes);
  const addSessionType = usePlanStore((s) => s.addSessionType);
  const updateSessionType = usePlanStore((s) => s.updateSessionType);
  const removeSessionType = usePlanStore((s) => s.removeSessionType);
  const [editing, setEditing] = useState(false);

  return (
    <div className="mt-4 rounded border border-slate-300 bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Session Key
        </div>
        <button
          onClick={() => setEditing(!editing)}
          className="no-print rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
        >
          {editing ? "Done" : "✎ Edit key"}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-col gap-1.5">
          {types.map((t) => (
            <div
              key={t.id}
              data-type-id={t.id}
              className="flex items-center gap-1.5 text-xs"
            >
              <input
                type="color"
                value={HEX.test(t.color) ? t.color : "#e2e8f0"}
                onChange={(e) =>
                  updateSessionType(t.id, { color: e.target.value })
                }
                title="Row color on the weekly plan"
                className="h-6 w-8 cursor-pointer rounded border border-slate-300"
              />
              <input
                value={t.color}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  updateSessionType(t.id, {
                    color: v === "" || v.startsWith("#") ? v : `#${v}`,
                  });
                }}
                placeholder="#hex"
                className="w-20 rounded border border-slate-200 px-1 py-0.5 font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
              <input
                value={t.label}
                onChange={(e) =>
                  updateSessionType(t.id, { label: e.target.value })
                }
                className="w-40 rounded border border-slate-200 px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
              <button
                onClick={() => {
                  if (
                    confirm(
                      `Remove "${t.label}" from the dropdown?\n\nRows already set to it keep working but show "(removed subject)" and lose their color.`,
                    )
                  )
                    removeSessionType(t.id);
                }}
                title="Remove subject"
                className="px-1 text-rose-600 hover:bg-rose-50"
              >
                ×
              </button>
            </div>
          ))}
          <button
            onClick={() => addSessionType()}
            className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
          >
            + Add subject
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3 text-xs">
          {types.map((t) => (
            <div key={t.id} className="flex items-center gap-1.5">
              <span
                className="inline-block h-4 w-6 rounded border border-slate-300"
                style={{ background: t.color }}
              />
              <span>{t.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
