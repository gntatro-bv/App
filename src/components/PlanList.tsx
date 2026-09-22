import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { formatDate, mondayOfISO, schoolWeeks } from "../lib/scheduling";
import { fmtWhen } from "../lib/days";
import type { PlanSort, WeeklyPlan } from "../types";
import { BackupControls } from "./BackupControls";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatWeek(iso: string): string {
  if (!iso) return "(no date)";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function PlanList() {
  const plans = usePlanStore((s) => s.plans);
  const calendar = usePlanStore((s) => s.calendar);
  const createPlan = usePlanStore((s) => s.createPlan);
  const deletePlan = usePlanStore((s) => s.deletePlan);
  const duplicatePlan = usePlanStore((s) => s.duplicatePlan);
  const weekTemplate = usePlanStore((s) => s.defaultWeek);
  const clearDefaultWeek = usePlanStore((s) => s.clearDefaultWeek);

  // Only real school weeks are offered: every option is a Monday, and
  // weeks outside the term or entirely no-school (breaks) are skipped.
  const weeks = schoolWeeks(calendar);
  const thisMonday = mondayOfISO(todayISO());
  const defaultWeek =
    weeks.find((w) => w.monday >= thisMonday)?.monday ??
    weeks[weeks.length - 1]?.monday ??
    thisMonday;
  const [newDate, setNewDate] = useState(defaultWeek);

  const handleCreate = (useSample: boolean) => {
    const id = createPlan(mondayOfISO(newDate), useSample);
    window.location.hash = `#/plan/${id}`;
  };

  const planSort = usePlanStore((s) => s.planSort);
  const setPlanSort = usePlanStore((s) => s.setPlanSort);
  const setPlanArchived = usePlanStore((s) => s.setPlanArchived);

  const sortPlans = (list: WeeklyPlan[]) => {
    const arr = [...list];
    if (planSort === "week-asc") {
      // Current/next week first, future below it, past weeks at the
      // bottom (most recent past first).
      const upcoming = arr
        .filter((p) => p.weekOf && mondayOfISO(p.weekOf) >= thisMonday)
        .sort((a, b) => (a.weekOf < b.weekOf ? -1 : 1));
      const past = arr
        .filter((p) => !p.weekOf || mondayOfISO(p.weekOf) < thisMonday)
        .sort((a, b) => (a.weekOf > b.weekOf ? -1 : 1));
      return [...upcoming, ...past];
    }
    if (planSort === "week-desc")
      return arr.sort((a, b) => (a.weekOf > b.weekOf ? -1 : 1));
    if (planSort === "modified")
      return arr.sort((a, b) => (a.updatedAt > b.updatedAt ? -1 : 1));
    return arr.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
  };
  const activePlans = sortPlans(plans.filter((p) => !p.archived));
  const archivedPlans = sortPlans(plans.filter((p) => p.archived));

  return (
    <div className="mx-auto max-w-4xl p-6">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-slate-900">SPED Planner</h1>
        <p className="mt-1 text-slate-600">
          Lesson plans, student schedules, and service minutes in one place.
        </p>
        <nav className="mt-3 flex flex-wrap gap-2">
          <a
            href="#/classroom"
            className="rounded bg-amber-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600"
          >
            🙋 Morning meeting
          </a>
          <a
            href="#/rotations"
            className="rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-black"
          >
            🔄 Rotations
          </a>
          <a
            href="#/literacy"
            data-nav-literacy
            className="rounded bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-800"
          >
            📖 Literacy
          </a>
          <a
            href="#/schedule"
            className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
          >
            Program schedule
          </a>
          <a
            href="#/students"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            Students & minutes
          </a>
          <a
            href="#/year"
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Year planner
          </a>
          <a
            href="#/data"
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            📊 Data tracker
          </a>
          <a
            href="#/settings"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            ⚙ Settings
          </a>
        </nav>
      </header>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">Create a new plan</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">Week of (Mondays only)</span>
            {weeks.length > 0 ? (
              <select
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="rounded border border-slate-300 px-3 py-2"
              >
                {weeks.map((w) => (
                  <option key={w.monday} value={w.monday}>
                    Week of {formatDate(w.monday)}
                    {w.classDayCount < 5
                      ? ` · ${w.classDayCount} school day${w.classDayCount === 1 ? "" : "s"}`
                      : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(mondayOfISO(e.target.value))}
                className="rounded border border-slate-300 px-3 py-2"
              />
            )}
          </label>
          <button
            onClick={() => handleCreate(false)}
            className="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            + New week plan
          </button>
        </div>
        {weekTemplate ? (
          <p className="mt-2 text-xs text-slate-500">
            ⭐ New weeks start from your default week (saved{" "}
            {fmtWhen(weekTemplate.savedAt)}).{" "}
            <button
              onClick={() => clearDefaultWeek()}
              className="underline hover:text-slate-700"
            >
              Clear default
            </button>
          </p>
        ) : (
          <p className="mt-2 text-xs text-slate-400">
            Tip: open any weekly plan and press ⭐ Set as default week — new
            weeks will start with those groups and blocks pre-filled.
          </p>
        )}
      </section>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold">Backup & end of year</h2>
        <p className="mb-3 text-sm text-slate-500">
          Everything lives in this browser only. Save all data regularly (and
          at the end of the year) — restoring the file brings everything back.
          Delete all data only when you're resetting for a new school year,
          after saving.
        </p>
        <BackupControls />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Saved plans</h2>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Sort
            <select
              value={planSort}
              onChange={(e) => setPlanSort(e.target.value as PlanSort)}
              className="rounded border border-slate-300 px-2 py-1 text-sm"
            >
              <option value="week-asc">Soonest week first</option>
              <option value="week-desc">Latest week first</option>
              <option value="modified">Last modified</option>
              <option value="created">Date created</option>
            </select>
          </label>
        </div>
        {plans.length === 0 ? (
          <p className="text-slate-500">No plans yet. Create one above.</p>
        ) : activePlans.length === 0 ? (
          <p className="text-slate-500">
            All plans are archived — see the archive below.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {activePlans.map((p) => (
              <li
                key={p.id}
                className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <div className="text-sm text-slate-500">Week of</div>
                    <div className="text-lg font-semibold">
                      {formatWeek(p.weekOf)}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-500">
                  {p.timeBlocks.length} time blocks • updated{" "}
                  {new Date(p.updatedAt).toLocaleDateString()}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={`#/plan/${p.id}`}
                    className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    Open
                  </a>
                  <a
                    href={`#/day/${p.id}`}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    Daily
                  </a>
                  <a
                    href={`#/para/${p.id}`}
                    className="rounded border border-emerald-300 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
                  >
                    Para
                  </a>
                  <a
                    href={`#/prep/${p.id}`}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    Prep
                  </a>
                  <a
                    href={`#/sub/${p.id}`}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    Sub
                  </a>
                  <a
                    href={`#/print/${p.id}`}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    Print
                  </a>
                  <button
                    onClick={() => {
                      const newId = duplicatePlan(p.id);
                      if (newId) window.location.hash = `#/plan/${newId}`;
                    }}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    Duplicate
                  </button>
                  <button
                    onClick={() => setPlanArchived(p.id, true)}
                    title="Hide from this list (kept in the archive below)"
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  >
                    📦 Archive
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Delete this plan?")) deletePlan(p.id);
                    }}
                    className="rounded border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {archivedPlans.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer text-sm font-semibold text-slate-600 hover:text-slate-800">
              📦 Archived plans ({archivedPlans.length})
            </summary>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {archivedPlans.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <span className="text-sm text-slate-600">
                    Week of{" "}
                    <span className="font-semibold">
                      {formatWeek(p.weekOf)}
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-1.5">
                    <a
                      href={`#/plan/${p.id}`}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                    >
                      Open
                    </a>
                    <button
                      onClick={() => setPlanArchived(p.id, false)}
                      className="rounded border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      Unarchive
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* Which build this device is running — makes "did the deploy land?"
          answerable at a glance instead of by guessing. */}
      <p className="mt-6 text-center text-xs text-slate-400 no-print">
        build {__BUILD_STAMP__}
      </p>
    </div>
  );
}
