import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { formatDate, mondayOfISO, schoolWeeks } from "../lib/scheduling";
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

  return (
    <div className="mx-auto max-w-4xl p-6">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-slate-900">SPED Planner</h1>
        <p className="mt-1 text-slate-600">
          Lesson plans, student schedules, and service minutes in one place.
        </p>
        <nav className="mt-3 flex flex-wrap gap-2">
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
      </section>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold">Backup</h2>
        <p className="mb-3 text-sm text-slate-500">
          Everything lives in this browser only. Download a backup regularly —
          restoring it brings back all plans, students, and schedules.
        </p>
        <BackupControls />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Saved plans</h2>
        {plans.length === 0 ? (
          <p className="text-slate-500">No plans yet. Create one above.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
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
      </section>
    </div>
  );
}
