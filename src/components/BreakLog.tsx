import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { BreakLogEntry } from "../types";
import { todayISO } from "../lib/days";
import { dayKeyOf, formatDate, sessionDays } from "../lib/scheduling";
import { staffTimeMinutes } from "./StaffTimeStrip";

type Tri = "got" | "missed" | undefined;

function TriButton({
  value,
  onChange,
}: {
  value: Tri;
  onChange: (v: Tri) => void;
}) {
  const next: Record<string, Tri> = {
    unset: "got",
    got: "missed",
    missed: undefined,
  };
  const key = value ?? "unset";
  return (
    <button
      onClick={() => onChange(next[key])}
      className={`w-20 rounded border px-2 py-1 text-xs font-semibold ${
        value === "got"
          ? "border-green-400 bg-green-100 text-green-800"
          : value === "missed"
            ? "border-rose-400 bg-rose-100 text-rose-800"
            : "border-slate-300 bg-white text-slate-400"
      }`}
    >
      {value === "got" ? "✓ Got it" : value === "missed" ? "✗ Missed" : "—"}
    </button>
  );
}

/**
 * The teacher's duty-free lunch / plan-time record: mark each day got
 * or missed, add notes, and print the running tally for admin.
 */
export function BreakLog() {
  const calendar = usePlanStore((s) => s.calendar);
  const staffTime = usePlanStore((s) => s.staffTime);
  const staff = usePlanStore((s) => s.staff);
  const breakLog = usePlanStore((s) => s.breakLog);
  const setBreakLog = usePlanStore((s) => s.setBreakLog);
  const [showAll, setShowAll] = useState(false);

  const today = todayISO();
  const teacher = staff.find((s) => s.isTeacher);
  const past = sessionDays(calendar)
    .filter((d) => d <= today)
    .reverse();
  const dates = showAll ? past : past.slice(0, 30);

  const missedLunch = Object.entries(breakLog).filter(
    ([, e]) => e.lunch === "missed",
  );
  const missedPlan = Object.entries(breakLog).filter(
    ([, e]) => e.plan === "missed",
  );

  const scheduledFor = (date: string) => {
    const dk = dayKeyOf(date);
    if (!dk || !teacher) return { lunch: 0, plan: 0 };
    return staffTimeMinutes(staffTime[dk]?.[teacher.id]);
  };

  return (
    <div className="mx-auto max-w-4xl p-4 print:max-w-none print:p-0">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/schedule"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Program Schedule
          </a>
          <h1 className="text-xl font-bold">Lunch & Plan Log</h1>
        </div>
        <button
          onClick={() => window.print()}
          className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          🖨 Print for admin
        </button>
      </header>

      <div className="mb-4 hidden print:block">
        <h1 className="text-xl font-bold">
          Duty-free lunch & plan time record — {teacher?.name ?? "Teacher"}
        </h1>
        <p className="text-sm text-slate-600">
          Printed {formatDate(today)} · contractual: 30-min lunch, 60-min
          plan per day
        </p>
      </div>

      <section className="mb-4 flex flex-wrap gap-3">
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2">
          <div className="text-2xl font-bold text-rose-700 tabular-nums">
            {missedLunch.length}
          </div>
          <div className="text-xs font-medium text-rose-800">
            lunches missed
          </div>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2">
          <div className="text-2xl font-bold text-rose-700 tabular-nums">
            {missedPlan.length}
          </div>
          <div className="text-xs font-medium text-rose-800">
            plan times missed
          </div>
        </div>
        <p className="max-w-xs self-center text-xs text-slate-500 no-print">
          Mark each day below. "Scheduled short" flags days where the
          Program Schedule itself doesn't give you a full lunch or plan.
        </p>
      </section>

      <div className="overflow-auto rounded border border-slate-300 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="border border-slate-700 p-1.5 text-left">Date</th>
              <th className="border border-slate-700 p-1.5">Scheduled</th>
              <th className="border border-slate-700 p-1.5">Lunch</th>
              <th className="border border-slate-700 p-1.5">Plan</th>
              <th className="border border-slate-700 p-1.5 text-left">Note</th>
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => {
              const entry: BreakLogEntry = breakLog[date] ?? { note: "" };
              const sched = scheduledFor(date);
              const short = sched.lunch < 30 || sched.plan < 60;
              return (
                <tr key={date} className={date === today ? "bg-indigo-50" : ""}>
                  <td className="whitespace-nowrap border border-slate-200 p-1.5 font-medium tabular-nums">
                    {formatDate(date)}
                  </td>
                  <td className="border border-slate-200 p-1.5 text-center text-xs">
                    {short ? (
                      <span
                        className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800"
                        title={`Schedule gives L ${sched.lunch}/30, P ${sched.plan}/60`}
                      >
                        ⚠ short (L{sched.lunch} P{sched.plan})
                      </span>
                    ) : (
                      <span className="text-green-700">✓ full</span>
                    )}
                  </td>
                  <td className="border border-slate-200 p-1.5 text-center">
                    <TriButton
                      value={entry.lunch}
                      onChange={(v) => setBreakLog(date, { lunch: v })}
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 text-center">
                    <TriButton
                      value={entry.plan}
                      onChange={(v) => setBreakLog(date, { plan: v })}
                    />
                  </td>
                  <td className="border border-slate-200 p-0">
                    <input
                      value={entry.note}
                      onChange={(e) =>
                        setBreakLog(date, { note: e.target.value })
                      }
                      placeholder="e.g. covered Carol's group, no sub"
                      className="w-full bg-transparent p-1.5 text-xs placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                    />
                  </td>
                </tr>
              );
            })}
            {dates.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  No school days yet — the log starts with the term.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!showAll && past.length > 30 && (
        <button
          onClick={() => setShowAll(true)}
          className="mt-2 rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 no-print"
        >
          Show all {past.length} days
        </button>
      )}
    </div>
  );
}
