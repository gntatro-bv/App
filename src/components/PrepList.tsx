import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey } from "../types";
import { sessionHex } from "../lib/colors";
import { dayLabel, todayDayKey } from "../lib/days";
import { DayTabs } from "./DailyView";

interface Props {
  planId: string;
}

/**
 * Everything to gather for one day, across all sessions — one shared
 * checklist (checked state is the same list the session cards use).
 */
export function PrepList({ planId }: Props) {
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
  const updateRow = usePlanStore((s) => s.updateRow);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);
  const [day, setDay] = useState<DayKey>(todayDayKey());

  if (!plan) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-600">Plan not found.</p>
        <a href="#/" className="mt-2 inline-block text-indigo-600 underline">
          Back to list
        </a>
      </div>
    );
  }

  // Sessions this day that have materials listed.
  const groups = plan.timeBlocks.flatMap((block) =>
    block.rows
      .filter((row) => row.materials.some((m) => m.text.trim() !== ""))
      .map((row) => ({ block, row })),
  );
  const total = groups.reduce(
    (n, g) => n + g.row.materials.filter((m) => m.text.trim() !== "").length,
    0,
  );
  const done = groups.reduce(
    (n, g) =>
      n + g.row.materials.filter((m) => m.text.trim() !== "" && m.checked).length,
    0,
  );

  return (
    <div className="mx-auto max-w-2xl p-4">
      <header className="mb-4 no-print">
        <div className="mb-3 flex items-center justify-between gap-2">
          <a
            href={`#/plan/${plan.id}`}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Weekly grid
          </a>
          <button
            onClick={() => window.print()}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Print
          </button>
        </div>
        <h1 className="text-2xl font-bold">Prep list — {dayLabel(day)}</h1>
        <p className="text-sm text-slate-500">
          {done}/{total} gathered · shared with the session checklists
        </p>
      </header>

      <DayTabs day={day} onSelect={setDay} />

      <div className="mt-4 flex flex-col gap-3">
        {groups.length === 0 && (
          <p className="p-6 text-center text-slate-500">
            No materials listed for {dayLabel(day)}.
          </p>
        )}
        {groups.map(({ block, row }) => (
          <div
            key={row.id}
            className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
          >
            <div
              className="flex items-baseline gap-2 px-3 py-1.5 text-slate-900"
              style={{ background: sessionHex(row.type, sessionTypes) }}
            >
              <span className="text-xs font-semibold text-slate-600">
                {block.time}
              </span>
              <span className="text-sm font-bold">
                {row.name || "(untitled session)"}
              </span>
            </div>
            <div className="flex flex-col gap-1.5 px-3 py-2">
              {row.materials
                .filter((m) => m.text.trim() !== "")
                .map((m) => (
                  <label key={m.id} className="flex items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={m.checked}
                      onChange={() =>
                        updateRow(plan.id, block.id, row.id, {
                          materials: row.materials.map((x) =>
                            x.id === m.id ? { ...x, checked: !x.checked } : x,
                          ),
                        })
                      }
                      className="h-5 w-5 accent-green-600"
                    />
                    <span
                      className={m.checked ? "text-slate-400 line-through" : ""}
                    >
                      {m.text}
                    </span>
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
