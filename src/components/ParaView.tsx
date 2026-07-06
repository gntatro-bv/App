import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, SessionRow, TimeBlock } from "../types";
import { sessionColor } from "../lib/colors";
import { dayLabel, todayDayKey } from "../lib/days";
import { AbsenceChips } from "./AbsenceChips";
import { DayTabs } from "./DailyView";

interface Props {
  planId: string;
}

/**
 * Simplified read-mostly screen for paraprofessionals on the shared
 * classroom device. Shows what/when/materials and allows check-offs, but
 * hides IEP objectives and teacher notes.
 */
export function ParaView({ planId }: Props) {
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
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

  const visible = plan.timeBlocks
    .map((block) => ({
      block,
      rows: block.rows.filter(
        (r) => r.days[day].style !== "unavailable",
      ),
    }))
    .filter((b) => b.rows.length > 0);

  return (
    <div className="mx-auto max-w-2xl p-4">
      <header className="mb-4 no-print">
        <div className="mb-3 flex items-center justify-between gap-2">
          <a
            href={`#/plan/${plan.id}`}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Teacher view
          </a>
          <button
            onClick={() => window.print()}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Print
          </button>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          {dayLabel(day)}'s Schedule
        </h1>
        <p className="text-sm text-slate-500">
          Week of{" "}
          {plan.weekOf ? new Date(plan.weekOf).toLocaleDateString() : "—"} ·
          check things off as they happen
        </p>
      </header>

      <DayTabs day={day} onSelect={setDay} />

      <div className="mt-3 no-print">
        <AbsenceChips planId={plan.id} day={day} />
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {visible.length === 0 && (
          <p className="p-6 text-center text-slate-500">
            Nothing scheduled for {dayLabel(day)}.
          </p>
        )}
        {visible.map(({ block, rows }) =>
          rows.map((row) => (
            <ParaCard
              key={row.id}
              planId={plan.id}
              block={block}
              row={row}
              day={day}
            />
          )),
        )}
      </div>
    </div>
  );
}

function ParaCard({
  planId,
  block,
  row,
  day,
}: {
  planId: string;
  block: TimeBlock;
  row: SessionRow;
  day: DayKey;
}) {
  const updateRow = usePlanStore((s) => s.updateRow);
  const updateDayCell = usePlanStore((s) => s.updateDayCell);
  const cell = row.days[day];
  const materials = row.materials.filter((m) => m.text.trim() !== "");
  const steps = row.steps[day]
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div
      className={`overflow-hidden rounded-lg border-2 bg-white shadow-sm ${
        cell.completed ? "border-green-500" : "border-slate-200"
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 px-4 py-3 ${sessionColor[row.type]}`}
      >
        <div>
          <div className="text-xs font-semibold text-slate-600">
            {block.time}
          </div>
          <div
            className={`text-base font-bold ${
              cell.completed ? "text-slate-500 line-through" : ""
            }`}
          >
            {row.name || "(untitled session)"}
          </div>
        </div>
        <button
          onClick={() =>
            updateDayCell(planId, block.id, row.id, day, {
              completed: !cell.completed,
            })
          }
          className={`min-w-[96px] rounded-lg px-3 py-2.5 text-sm font-semibold ${
            cell.completed
              ? "bg-green-600 text-white hover:bg-green-700"
              : "border-2 border-slate-400 bg-white/80 text-slate-700 hover:bg-white"
          }`}
        >
          {cell.completed ? "✓ Done" : "Mark done"}
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 py-3">
        {cell.style === "pullout" && (
          <span className="w-fit rounded bg-orange-400 px-2 py-0.5 text-xs font-semibold text-white">
            Pull-out service
          </span>
        )}
        {cell.text && (
          <p className="whitespace-pre-line text-sm text-slate-800">
            {cell.text}
          </p>
        )}
        {steps.length > 0 && (
          <ol className="list-inside list-decimal text-sm text-slate-700">
            {steps.map((s, i) => (
              <li key={i}>{s.replace(/^\d+[.)]\s*/, "")}</li>
            ))}
          </ol>
        )}
        {materials.length > 0 && (
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Materials
            </div>
            <div className="flex flex-col gap-1.5">
              {materials.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-2.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={m.checked}
                    onChange={() =>
                      updateRow(planId, block.id, row.id, {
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
        )}
      </div>
    </div>
  );
}
