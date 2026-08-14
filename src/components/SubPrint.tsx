import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey } from "../types";
import { dateForDay, dayLabel, todayDayKey } from "../lib/days";
import { DayTabs } from "./DailyView";
import { StudentDaySchedule } from "./StudentDaySchedule";

interface Props {
  planId: string;
}

/**
 * A day sheet for a substitute or covering para: plain language, no
 * jargon, no IEP objectives — who's here, where everyone is all day,
 * what each group session looks like, and the logistics that keep the
 * room running (buses, feeding, staff).
 */
export function SubPrint({ planId }: Props) {
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const classInfo = usePlanStore((s) => s.classInfo);
  const buses = usePlanStore((s) => s.buses);
  const specialsGrid = usePlanStore((s) => s.specialsGrid);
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
    <div className="mx-auto max-w-3xl p-4 print:max-w-none print:p-0">
      <header className="mb-3 flex items-center justify-between no-print">
        <a
          href={`#/plan/${plan.id}`}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Weekly grid
        </a>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Print sub sheet
          </button>
        </div>
      </header>

      <div className="no-print">
        <DayTabs day={day} onSelect={setDay} />
      </div>

      <div className="mt-4 print:mt-0">
        <h1 className="text-2xl font-bold">
          Substitute day sheet — {dayLabel(day)}
        </h1>
        <p className="text-sm text-slate-600">
          Week of{" "}
          {plan.weekOf ? new Date(plan.weekOf).toLocaleDateString() : "—"} ·
          Room INT-R
        </p>

        {absentNames.length > 0 && (
          <p className="mt-2 rounded border border-rose-300 bg-rose-50 p-2 text-sm font-medium text-rose-800">
            Absent today: {absentNames.join(", ")}
          </p>
        )}

        <section className="mt-4">
          <h2 className="mb-1 border-b-2 border-slate-800 text-base font-bold uppercase tracking-wide">
            Need-to-know
          </h2>
          <div className="mb-2 grid gap-3 sm:grid-cols-2">
            <table className="border-collapse text-sm">
              <tbody>
                {buses.map((b) => (
                  <tr key={b.id}>
                    <td className="border border-slate-300 px-2 py-0.5 font-semibold">
                      {b.label}
                    </td>
                    <td className="border border-slate-300 px-2 py-0.5">
                      {b.riders}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="border-collapse text-sm">
              <tbody>
                {specialsGrid.days.map((day) => (
                  <tr key={day}>
                    <td className="border border-slate-300 px-2 py-0.5 font-semibold">
                      {day}
                    </td>
                    <td className="border border-slate-300 px-2 py-0.5">
                      {students
                        .map((st) => {
                          const has = (specialsGrid.cells[day]?.[st.id] ?? [])
                            .filter(Boolean)
                            .join("/");
                          return has ? `${st.name}: ${has}` : "";
                        })
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
            {classInfo}
          </pre>
        </section>

        <section className="mt-4">
          <h2 className="mb-2 border-b-2 border-slate-800 text-base font-bold uppercase tracking-wide">
            Group sessions today
          </h2>
          {sessions.length === 0 ? (
            <p className="text-sm italic text-slate-500">
              No group sessions planned.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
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
                    className="rounded border border-slate-300 p-2 text-sm"
                  >
                    <div className="font-bold">
                      {block.time} — {row.name || "Session"}
                    </div>
                    {cell.text && (
                      <div className="mt-0.5 whitespace-pre-line">
                        {cell.text}
                      </div>
                    )}
                    {steps.length > 0 && (
                      <ol className="mt-1 list-inside list-decimal">
                        {steps.map((s, i) => (
                          <li key={i}>{s.replace(/^\d+[.)]\s*/, "")}</li>
                        ))}
                      </ol>
                    )}
                    {materials.length > 0 && (
                      <div className="mt-1 text-xs text-slate-600">
                        <span className="font-semibold">Materials:</span>{" "}
                        {materials.join(", ")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-4">
          <h2 className="mb-2 border-b-2 border-slate-800 text-base font-bold uppercase tracking-wide">
            Where each student is, all day
          </h2>
          <StudentDaySchedule
            day={day}
            date={plan.weekOf ? dateForDay(plan.weekOf, day) : undefined}
            absentIds={absent}
          />
        </section>
      </div>
    </div>
  );
}
