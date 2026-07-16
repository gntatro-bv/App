import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey } from "../types";
import { DAYS } from "../types";
import { sessionHex } from "../lib/colors";
import { dateForDay, dayLabel } from "../lib/days";
import { formatDate } from "../lib/scheduling";

/**
 * One-page printable version of the daily lesson view: every session
 * that runs that day with its plan, steps, materials, and objective.
 */
export function DayPrint({ planId, day }: { planId: string; day: DayKey }) {
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const sessionTypes = usePlanStore((s) => s.sessionTypes);

  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [planId, day]);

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

  const date = plan.weekOf ? dateForDay(plan.weekOf, day) : null;
  const absent = plan.absences?.[day] ?? [];
  const absentNames = students
    .filter((s) => absent.includes(s.id))
    .map((s) => s.name);

  const sessions = plan.timeBlocks.flatMap((block) =>
    block.rows
      .filter((row) => {
        const cell = row.days[day];
        return Boolean(row.name || cell.text);
      })
      .map((row) => ({ block, row })),
  );

  return (
    <div className="mx-auto max-w-4xl p-4 print:max-w-none print:p-0">
      <style>{`@media print { @page { size: letter portrait; margin: 0.45in; } }`}</style>

      <header className="mb-3 flex items-center justify-between no-print">
        <a
          href={`#/day/${plan.id}`}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Back to daily view
        </a>
        <div className="flex items-center gap-1.5">
          {DAYS.map((d) => (
            <a
              key={d.key}
              href={`#/day-print/${plan.id}/${d.key}`}
              className={`rounded px-2.5 py-1.5 text-sm font-medium ${
                d.key === day
                  ? "bg-slate-800 text-white"
                  : "bg-slate-200 text-slate-600 hover:bg-slate-300"
              }`}
            >
              {d.label.slice(0, 3)}
            </a>
          ))}
          <button
            onClick={() => window.print()}
            className="ml-2 rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print
          </button>
        </div>
      </header>

      <h1 className="text-lg font-bold">
        Daily Lessons — {dayLabel(day)}
        {date ? `, ${formatDate(date)}` : ""}
      </h1>
      {absentNames.length > 0 && (
        <p className="mt-0.5 text-xs font-semibold text-rose-700">
          Absent: {absentNames.join(", ")}
        </p>
      )}

      <div className="mt-2 grid grid-cols-2 gap-2">
        {sessions.map(({ block, row }) => {
          const cell = row.days[day];
          const steps = row.steps[day]
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
          const materials = row.materials
            .filter((m) => m.text.trim() !== "")
            .map((m) => m.text);
          return (
            <div
              key={row.id}
              style={{ breakInside: "avoid" }}
              className="rounded border border-slate-300 text-[11px] leading-snug"
            >
              <div
                className="flex items-baseline gap-1.5 rounded-t px-1.5 py-0.5 text-slate-900"
                style={{ background: sessionHex(row.type, sessionTypes) }}
              >
                <span className="font-semibold">{block.time}</span>
                <span className="font-bold">
                  {row.name || "(untitled session)"}
                </span>
                {cell.completed && <span className="ml-auto">✓</span>}
              </div>
              <div className="flex flex-col gap-0.5 px-1.5 py-1">
                {cell.text && (
                  <div className="whitespace-pre-line">{cell.text}</div>
                )}
                {steps.length > 0 && (
                  <ol className="list-inside list-decimal">
                    {steps.map((s, i) => (
                      <li key={i}>{s.replace(/^\d+[.)]\s*/, "")}</li>
                    ))}
                  </ol>
                )}
                {row.objective && (
                  <div className="text-[10px] text-slate-600">
                    <span className="font-semibold">Goal:</span>{" "}
                    {row.objective}
                  </div>
                )}
                {materials.length > 0 && (
                  <div className="text-[10px] text-slate-600">
                    <span className="font-semibold">Materials:</span>{" "}
                    {materials.join(", ")}
                  </div>
                )}
                {row.notes && (
                  <div className="text-[10px] italic text-slate-500">
                    {row.notes}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {sessions.length === 0 && (
          <p className="col-span-2 p-6 text-center text-slate-500">
            Nothing planned for {dayLabel(day)}.
          </p>
        )}
      </div>
    </div>
  );
}
