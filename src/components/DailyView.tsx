import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { DAYS, type DayKey, type SessionRow, type TimeBlock } from "../types";
import { sessionColor } from "../lib/colors";
import { dateForDay, todayDayKey } from "../lib/days";
import { uid } from "../lib/defaults";
import { AbsenceChips } from "./AbsenceChips";
import { StudentDaySchedule } from "./StudentDaySchedule";

interface Props {
  planId: string;
}

export function DailyView({ planId }: Props) {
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

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <a
            href={`#/plan/${plan.id}`}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Weekly grid
          </a>
          <span className="text-sm text-slate-500">
            Week of{" "}
            {plan.weekOf ? new Date(plan.weekOf).toLocaleDateString() : "—"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`#/day-print/${plan.id}/${day}`}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print this day
          </a>
          <a
            href={`#/para/${plan.id}`}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Para view
          </a>
        </div>
      </header>

      <DayTabs day={day} onSelect={setDay} />

      <div className="mt-3 no-print">
        <AbsenceChips planId={plan.id} day={day} />
      </div>

      <details className="mt-3 rounded border border-slate-200 bg-white p-2 no-print">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Student schedules today
        </summary>
        <div className="mt-2">
          <StudentDaySchedule
            day={day}
            date={plan.weekOf ? dateForDay(plan.weekOf, day) : undefined}
            absentIds={plan.absences?.[day] ?? []}
            compact
          />
        </div>
      </details>

      <div className="mt-4 flex flex-col gap-3">
        {plan.timeBlocks.map((block) =>
          block.rows.map((row) => (
            <SessionCard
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

export function DayTabs({
  day,
  onSelect,
}: {
  day: DayKey;
  onSelect: (d: DayKey) => void;
}) {
  return (
    <div className="flex gap-1 no-print">
      {DAYS.map((d) => (
        <button
          key={d.key}
          onClick={() => onSelect(d.key)}
          className={`flex-1 rounded-t px-2 py-2 text-sm font-medium ${
            d.key === day
              ? "bg-slate-900 text-white"
              : "bg-slate-200 text-slate-600 hover:bg-slate-300"
          }`}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}

function SessionCard({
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
  const unavailable = cell.style === "unavailable";

  return (
    <div
      className={`overflow-hidden rounded-lg border bg-white shadow-sm ${
        cell.completed ? "border-green-400" : "border-slate-200"
      } ${unavailable ? "opacity-50" : ""}`}
    >
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 ${sessionColor[row.type]}`}
      >
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold text-slate-600">
            {block.time}
          </span>
          <span className="text-sm font-bold">
            {row.name || "(untitled session)"}
          </span>
          {cell.style === "pullout" && (
            <span className="rounded bg-orange-400 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              Pull-out
            </span>
          )}
        </div>
        <button
          onClick={() =>
            updateDayCell(planId, block.id, row.id, day, {
              completed: !cell.completed,
            })
          }
          className={`rounded px-2 py-1 text-xs font-medium ${
            cell.completed
              ? "bg-green-600 text-white hover:bg-green-700"
              : "border border-slate-400 bg-white/70 text-slate-700 hover:bg-white"
          }`}
        >
          {cell.completed ? "✓ Done" : "Mark done"}
        </button>
      </div>

      {unavailable ? (
        <div className="px-3 py-2 text-sm italic text-slate-500">
          Unavailable this day
        </div>
      ) : (
        <div className="grid gap-3 px-3 py-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-semibold uppercase tracking-wide text-slate-500">
              Today's plan
            </span>
            <textarea
              value={cell.text}
              onChange={(e) =>
                updateDayCell(planId, block.id, row.id, day, {
                  text: e.target.value,
                })
              }
              rows={2}
              className="rounded border border-slate-200 p-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-semibold uppercase tracking-wide text-slate-500">
              IEP goal / objective
            </span>
            <input
              value={row.objective}
              onChange={(e) =>
                updateRow(planId, block.id, row.id, {
                  objective: e.target.value,
                })
              }
              placeholder="e.g. decode CVC words with 80% accuracy"
              className="rounded border border-slate-200 p-2 text-sm placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>

          <div className="flex flex-col gap-1 text-xs">
            <span className="font-semibold uppercase tracking-wide text-slate-500">
              Materials
            </span>
            <MaterialsChecklist
              row={row}
              onChange={(materials) =>
                updateRow(planId, block.id, row.id, { materials })
              }
            />
          </div>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold uppercase tracking-wide text-slate-500">
              Steps (one per line)
            </span>
            <textarea
              value={row.steps[day]}
              onChange={(e) =>
                updateRow(planId, block.id, row.id, {
                  steps: { ...row.steps, [day]: e.target.value },
                })
              }
              rows={3}
              placeholder={"1. Warm-up\n2. Main activity\n3. Wrap-up"}
              className="rounded border border-slate-200 p-2 text-sm placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-semibold uppercase tracking-wide text-slate-500">
              Notes
            </span>
            <textarea
              value={row.notes}
              onChange={(e) =>
                updateRow(planId, block.id, row.id, { notes: e.target.value })
              }
              rows={2}
              className="rounded border border-slate-200 p-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>

          <CopyDayControls
            planId={planId}
            blockId={block.id}
            rowId={row.id}
            day={day}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Carry this day's plan text + steps to other days. The IEP objective,
 * materials, and notes already apply to the whole week.
 */
function CopyDayControls({
  planId,
  blockId,
  rowId,
  day,
}: {
  planId: string;
  blockId: string;
  rowId: string;
  day: DayKey;
}) {
  const copyDayContent = usePlanStore((s) => s.copyDayContent);
  const [copied, setCopied] = useState("");
  const others = DAYS.filter((d) => d.key !== day);

  const copy = (toDays: DayKey[], label: string) => {
    copyDayContent(planId, blockId, rowId, day, toDays);
    setCopied(label);
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:col-span-2">
      <span className="font-semibold uppercase tracking-wide text-slate-500">
        Copy today's plan & steps to:
      </span>
      {others.map((d) => (
        <button
          key={d.key}
          onClick={() => copy([d.key], d.label)}
          className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
        >
          {d.label.slice(0, 3)}
        </button>
      ))}
      <button
        onClick={() =>
          copy(
            others.map((d) => d.key),
            "rest of the week",
          )
        }
        className="rounded border border-indigo-300 bg-indigo-50 px-2 py-1 font-medium text-indigo-700 hover:bg-indigo-100"
      >
        Rest of week
      </button>
      {copied && (
        <span className="font-medium text-green-700">
          ✓ Copied to {copied}
        </span>
      )}
    </div>
  );
}

function MaterialsChecklist({
  row,
  onChange,
}: {
  row: SessionRow;
  onChange: (materials: SessionRow["materials"]) => void;
}) {
  const [adding, setAdding] = useState("");
  const items = row.materials.filter((m) => m.text.trim() !== "");

  return (
    <div className="flex flex-col gap-1">
      {items.length === 0 && (
        <span className="text-slate-400">No materials listed.</span>
      )}
      {items.map((m) => (
        <label
          key={m.id}
          className="group flex items-center gap-2 text-sm font-normal normal-case tracking-normal"
        >
          <input
            type="checkbox"
            checked={m.checked}
            onChange={() =>
              onChange(
                row.materials.map((x) =>
                  x.id === m.id ? { ...x, checked: !x.checked } : x,
                ),
              )
            }
            className="h-4 w-4 accent-green-600"
          />
          <span className={m.checked ? "text-slate-400 line-through" : ""}>
            {m.text}
          </span>
          <button
            type="button"
            onClick={() =>
              onChange(row.materials.filter((x) => x.id !== m.id))
            }
            title="Remove"
            className="ml-auto px-1 text-xs text-rose-600 opacity-0 group-hover:opacity-100"
          >
            ×
          </button>
        </label>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          onChange([
            ...items,
            { id: uid(), text: adding.trim(), checked: false },
          ]);
          setAdding("");
        }}
        className="flex gap-1"
      >
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          placeholder="+ add item"
          className="w-full rounded border border-slate-200 px-2 py-1 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </form>
    </div>
  );
}
