import { useLayoutEffect, useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { BreakLogEntry } from "../types";
import { todayISO } from "../lib/days";
import { dayKeyOf, formatDate, sessionDays } from "../lib/scheduling";
import { staffTimeMinutes } from "./StaffTimeStrip";

type Tri = "got" | "partial" | "missed" | undefined;

/** Contractual minutes owed per day. */
const FULL = { lunch: 30, plan: 60 };

/**
 * One got/partial/missed control for a lunch or plan. Cycles
 * unset → got → partial → missed → unset; when partial, a minutes box
 * captures how much was actually received (e.g. half a plan = 30).
 */
function BreakCell({
  kind,
  value,
  min,
  onStatus,
  onMin,
}: {
  kind: "lunch" | "plan";
  value: Tri;
  min: number | undefined;
  onStatus: (v: Tri) => void;
  onMin: (v: number | undefined) => void;
}) {
  const next: Record<string, Tri> = {
    unset: "got",
    got: "partial",
    partial: "missed",
    missed: undefined,
  };
  const key = value ?? "unset";
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        onClick={() => onStatus(next[key])}
        className={`w-20 rounded border px-2 py-1 text-xs font-semibold ${
          value === "got"
            ? "border-green-400 bg-green-100 text-green-800"
            : value === "partial"
              ? "border-amber-400 bg-amber-100 text-amber-800"
              : value === "missed"
                ? "border-rose-400 bg-rose-100 text-rose-800"
                : "border-slate-300 bg-white text-slate-400"
        }`}
      >
        {value === "got"
          ? "✓ Got it"
          : value === "partial"
            ? "◑ Partial"
            : value === "missed"
              ? "✗ Missed"
              : "—"}
      </button>
      {value === "partial" && (
        <label className="flex items-center gap-1 text-[11px] text-slate-500">
          <input
            type="number"
            min={0}
            max={FULL[kind]}
            value={min ?? ""}
            onChange={(e) => {
              const t = e.target.value.trim();
              onMin(t === "" ? undefined : Math.max(0, Number(t) || 0));
            }}
            placeholder="?"
            title="Minutes you actually got"
            className="w-12 rounded border border-amber-300 px-1 py-0.5 text-right tabular-nums"
          />
          <span>of {FULL[kind]}</span>
        </label>
      )}
    </div>
  );
}

/**
 * A note that grows to fit what is written in it.
 *
 * This was an <input>, which cannot wrap by definition: on screen you
 * could scroll along it, and on paper it printed the first line's worth
 * and clipped the rest mid-word. On a record of missed duty-free time
 * the note IS the evidence — "Missed due to coverage needs and testing"
 * losing its second half defeats the point of printing it.
 *
 * The textarea handles the screen. Print gets a plain wrapped block
 * instead: a textarea's height is measured against the screen layout,
 * and the print column is a different width, so re-measuring at print
 * time is a race the text sometimes loses.
 */
function NoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. covered a para's group, no sub"
        className="no-print block w-full resize-none overflow-hidden bg-transparent p-1.5 text-xs leading-snug placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-400"
      />
      <div className="hidden whitespace-pre-wrap break-words p-1.5 text-xs leading-snug print:block">
        {value}
      </div>
    </>
  );
}

/**
 * The teacher's duty-free lunch / plan-time record: mark each day got,
 * partial, or missed (with minutes), add notes, and print the running
 * tally for admin. Any past day stays editable — mark it after the fact
 * (e.g. a para left early and you lost coverage).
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

  const entries = Object.values(breakLog);
  const count = (which: "lunch" | "plan", status: "missed" | "partial") =>
    entries.filter((e) => e[which] === status).length;
  const shortBy = (e: BreakLogEntry, which: "lunch" | "plan") =>
    e[which] === "missed"
      ? FULL[which]
      : e[which] === "partial"
        ? Math.max(0, FULL[which] - (which === "lunch" ? e.lunchMin ?? 0 : e.planMin ?? 0))
        : 0;
  const owed = entries.reduce(
    (sum, e) => sum + shortBy(e, "lunch") + shortBy(e, "plan"),
    0,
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
            {count("lunch", "missed")}
            {count("lunch", "partial") > 0 && (
              <span className="text-sm font-semibold text-amber-700">
                {" "}
                +{count("lunch", "partial")} partial
              </span>
            )}
          </div>
          <div className="text-xs font-medium text-rose-800">
            lunches missed
          </div>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2">
          <div className="text-2xl font-bold text-rose-700 tabular-nums">
            {count("plan", "missed")}
            {count("plan", "partial") > 0 && (
              <span className="text-sm font-semibold text-amber-700">
                {" "}
                +{count("plan", "partial")} partial
              </span>
            )}
          </div>
          <div className="text-xs font-medium text-rose-800">
            plan times missed
          </div>
        </div>
        <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2">
          <div className="text-2xl font-bold text-slate-800 tabular-nums">
            {owed}
            <span className="text-sm font-semibold text-slate-500"> min</span>
          </div>
          <div className="text-xs font-medium text-slate-600">owed to you</div>
        </div>
        <p className="max-w-xs self-center text-xs text-slate-500 no-print">
          Mark each day got / partial / missed — past days stay editable, so
          you can update one after the fact. "Scheduled short" flags days the
          Program Schedule itself doesn't give a full lunch or plan.
        </p>
      </section>

      <div className="overflow-auto rounded border border-slate-300 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-800 text-white">
              {/* Fixed widths for the four narrow columns so the note
                  takes whatever is left — it is the one that runs long. */}
              <th className="w-28 border border-slate-700 p-1.5 text-left">Date</th>
              <th className="w-32 border border-slate-700 p-1.5">Scheduled</th>
              <th className="w-28 border border-slate-700 p-1.5">Lunch</th>
              <th className="w-28 border border-slate-700 p-1.5">Plan</th>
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
                    <BreakCell
                      kind="lunch"
                      value={entry.lunch}
                      min={entry.lunchMin}
                      onStatus={(v) =>
                        setBreakLog(date, {
                          lunch: v,
                          ...(v === "partial" ? {} : { lunchMin: undefined }),
                        })
                      }
                      onMin={(v) => setBreakLog(date, { lunchMin: v })}
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 text-center">
                    <BreakCell
                      kind="plan"
                      value={entry.plan}
                      min={entry.planMin}
                      onStatus={(v) =>
                        setBreakLog(date, {
                          plan: v,
                          ...(v === "partial" ? {} : { planMin: undefined }),
                        })
                      }
                      onMin={(v) => setBreakLog(date, { planMin: v })}
                    />
                  </td>
                  <td className="border border-slate-200 p-0 align-top">
                    <NoteField
                      value={entry.note}
                      onChange={(v) => setBreakLog(date, { note: v })}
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
