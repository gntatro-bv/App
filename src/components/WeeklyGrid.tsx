import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import {
  flaggedGroups,
  inSession,
  mondayOfISO,
  parseISO,
  schoolWeeks,
} from "../lib/scheduling";
import { MORSE_SEED } from "../lib/morseSeed";
import { dateForDay } from "../lib/days";
import { DAYS } from "../types";
import { TimeBlockRow } from "./TimeBlockRow";
import { SessionKey } from "./SessionKey";

interface Props {
  planId: string;
}

export function WeeklyGrid({ planId }: Props) {
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
  const plans = usePlanStore((s) => s.plans);
  const calendar = usePlanStore((s) => s.calendar);
  const addTimeBlock = usePlanStore((s) => s.addTimeBlock);
  const updateWeekOf = usePlanStore((s) => s.updateWeekOf);
  const createPlan = usePlanStore((s) => s.createPlan);
  const setDefaultWeekFromPlan = usePlanStore((s) => s.setDefaultWeekFromPlan);
  const students = usePlanStore((s) => s.students);
  const masterSchedule = usePlanStore((s) => s.masterSchedule);
  const addScheduleGroupToPlan = usePlanStore((s) => s.addScheduleGroupToPlan);
  const [newTime, setNewTime] = useState("");
  const [starSaved, setStarSaved] = useState(false);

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

  // Each weekday's real date, plus why it's blocked (holiday from Date
  // Input, or the date falls outside the school year).
  const dayInfo = DAYS.map((d) => {
    const date = plan.weekOf ? dateForDay(plan.weekOf, d.key) : null;
    const noSchool = date
      ? calendar.noSchoolDays[date] ??
        (calendar.termStart && calendar.termEnd && !inSession(calendar, date)
          ? "Not in school year"
          : null)
      : null;
    return { key: d.key, label: d.label, date, noSchool };
  });
  const blockedDays = Object.fromEntries(
    dayInfo.filter((d) => d.noSchool).map((d) => [d.key, d.noSchool!]),
  );

  // Schedule blocks flagged "needs a plan" that aren't already a row here.
  const missingGroups = flaggedGroups(
    masterSchedule,
    students,
    MORSE_SEED.slotTimes,
  ).filter(
    (g) =>
      !plan.timeBlocks.some(
        (b) => b.time === g.time && b.rows.some((r) => r.name === g.activity),
      ),
  );

  // Last/Next week stepping: walk the school-year's week list (skips
  // break weeks); outside the year, fall back to plain ±7 days.
  const weeks = schoolWeeks(calendar);
  const curMonday = plan.weekOf ? mondayOfISO(plan.weekOf) : null;
  const wi = curMonday ? weeks.findIndex((w) => w.monday === curMonday) : -1;
  const neighborMonday = (delta: 1 | -1): string | null => {
    if (wi >= 0) return weeks[wi + delta]?.monday ?? null;
    if (!curMonday) return null;
    const d = parseISO(curMonday);
    d.setDate(d.getDate() + delta * 7);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  const planFor = (m: string | null) =>
    m ? plans.find((p) => p.weekOf && mondayOfISO(p.weekOf) === m) : undefined;
  const goWeek = (delta: 1 | -1) => {
    const m = neighborMonday(delta);
    if (!m) return;
    const existing = planFor(m);
    window.location.hash = `#/plan/${existing ? existing.id : createPlan(m, false)}`;
  };
  const weekNavTitle = (delta: 1 | -1) => {
    const m = neighborMonday(delta);
    if (!m) return "No more school weeks that way";
    return planFor(m)
      ? `Open the plan for the week of ${m}`
      : `Start a blank plan for the week of ${m}`;
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← All plans
          </a>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-700">Week of:</span>
            <input
              type="date"
              value={plan.weekOf}
              onChange={(e) =>
                e.target.value &&
                updateWeekOf(plan.id, mondayOfISO(e.target.value))
              }
              title="Snaps to the Monday of the picked week"
              className="rounded border border-slate-300 px-2 py-1"
            />
          </label>
          <button
            onClick={() => goWeek(-1)}
            disabled={!neighborMonday(-1)}
            title={weekNavTitle(-1)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            ← Last week
          </button>
          <button
            onClick={() => goWeek(1)}
            disabled={!neighborMonday(1)}
            title={weekNavTitle(1)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            Next week →
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setDefaultWeekFromPlan(plan.id);
              setStarSaved(true);
              setTimeout(() => setStarSaved(false), 2500);
            }}
            title="Save this week's time blocks and groups as the starting point for every new week"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              starSaved
                ? "border-amber-400 bg-amber-100 text-amber-800"
                : "border-slate-300 hover:bg-slate-50"
            }`}
          >
            {starSaved ? "⭐ Saved as default!" : "⭐ Set as default week"}
          </button>
          <a
            href={`#/day/${plan.id}`}
            className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
          >
            Daily view
          </a>
          <a
            href={`#/para/${plan.id}`}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Para view
          </a>
          <a
            href={`#/prep/${plan.id}`}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            Prep list
          </a>
          <a
            href={`#/sub/${plan.id}`}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            Sub sheet
          </a>
          <a
            href={`#/print/${plan.id}`}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Print / Export
          </a>
        </div>
      </header>

      {missingGroups.length > 0 && (
        <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 no-print">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-amber-900">
              📋 From your schedule — {missingGroups.length} group
              {missingGroups.length === 1 ? "" : "s"} need a plan
            </span>
            <button
              onClick={() =>
                missingGroups.forEach((g) =>
                  addScheduleGroupToPlan(plan.id, g.time, g.activity),
                )
              }
              className="rounded bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700"
            >
              Add all
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missingGroups.map((g) => (
              <button
                key={g.key}
                onClick={() =>
                  addScheduleGroupToPlan(plan.id, g.time, g.activity)
                }
                title={`${g.studentNames.join(", ")} — tap to add a row`}
                className="rounded border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                ＋ {g.time} · {g.activity}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-auto rounded border border-slate-300 bg-white">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border-r border-slate-700 p-2 text-left" colSpan={3}>
                <div className="text-[10px] uppercase tracking-wide text-slate-300">
                  Week of
                </div>
                <div className="text-base">
                  {plan.weekOf
                    ? new Date(plan.weekOf).toLocaleDateString()
                    : "—"}
                </div>
              </th>
              <th
                className="border-l border-slate-700 p-2 text-center text-base font-bold"
                colSpan={DAYS.length + 2}
              >
                WEEKLY LESSON PLAN
              </th>
            </tr>
            <tr className="bg-slate-800 text-white">
              <th className="w-20 border border-slate-700 p-1.5">Time</th>
              <th className="w-40 border border-slate-700 p-1.5">
                Session / Prep
              </th>
              <th className="w-16 border border-slate-700 p-1.5">Status</th>
              {dayInfo.map((d) => (
                <th
                  key={d.key}
                  className={`border border-slate-700 p-1.5 ${
                    d.noSchool ? "bg-slate-600" : ""
                  }`}
                >
                  <div className="text-[15px] font-bold leading-tight">
                    {d.label}
                  </div>
                  {d.date && (
                    <div
                      className={`text-[11px] font-normal ${
                        d.noSchool ? "text-slate-400" : "text-slate-300"
                      }`}
                    >
                      {parseISO(d.date).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                  )}
                  {d.noSchool && (
                    <div className="text-[9px] font-semibold uppercase tracking-wide text-amber-300">
                      {d.noSchool}
                    </div>
                  )}
                </th>
              ))}
              <th className="w-28 border border-slate-700 p-1.5">Materials</th>
              <th className="w-28 border border-slate-700 p-1.5">Notes</th>
            </tr>
          </thead>
          <tbody>
            {plan.timeBlocks.map((block) => (
              <TimeBlockRow
                key={block.id}
                planId={plan.id}
                block={block}
                blockedDays={blockedDays}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2 no-print">
        <label className="flex flex-col text-sm">
          <span className="text-slate-700">Add a time block</span>
          <input
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            placeholder="e.g. 3:30–4:00"
            className="rounded border border-slate-300 px-3 py-1.5"
          />
        </label>
        <button
          onClick={() => {
            if (!newTime.trim()) return;
            addTimeBlock(plan.id, newTime.trim());
            setNewTime("");
          }}
          className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
        >
          + Add block
        </button>
      </div>

      <SessionKey />
    </div>
  );
}
