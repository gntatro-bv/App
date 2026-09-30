import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { coverageFor, coverageSummary } from "../lib/assessmentCoverage";
import type { GoalCoverage } from "../lib/assessmentCoverage";
import { defaultPeriod, reportPeriods } from "../lib/reportPeriods";

/**
 * How often each goal has actually been assessed.
 *
 * The count alone flatters a goal written in September and punishes one
 * written last week, so every rate is per week across the goal's own
 * span, and a goal with a single score gets no rate at all. What the
 * page is really for is the two columns at the right: the goals nobody
 * has touched, and the ones that stalled after a good start.
 */
export function AssessmentReport() {
  const students = usePlanStore((s) => s.students).filter((s) => !s.archived);
  const today = todayISO();
  const [picked, setPicked] = useState<string[]>(() => students.map((s) => s.id));
  const [byStudent, setByStudent] = useState(true);

  const calendar = usePlanStore((s) => s.calendar);
  const periods = useMemo(
    () => reportPeriods(calendar, today),
    [calendar, today],
  );
  const [periodId, setPeriodId] = useState(() => defaultPeriod(periods, today));
  const period =
    periods.find((p) => p.id === periodId) ?? periods[periods.length - 1];

  const rows = useMemo(
    () => coverageFor(students, picked, today, period),
    [students, picked, today, period],
  );
  const summary = coverageSummary(rows);
  const all = picked.length === students.length;

  const groups = byStudent
    ? students
        .filter((s) => picked.includes(s.id))
        .map((s) => ({
          name: s.name,
          rows: rows.filter((r) => r.studentId === s.id),
        }))
    : [{ name: "", rows: [...rows].sort((a, b) => a.times - b.times) }];

  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/data"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Data Tracker
          </a>
          <div>
            <h1 className="text-xl font-bold">How often goals are assessed</h1>
            <p data-period-range className="text-xs text-slate-500">
              {period
                ? `${period.label} · ${formatDate(period.start)} – ${formatDate(period.end)}${
                    period.end > today ? " (measured to today)" : ""
                  }`
                : ""}
            </p>
          </div>
        </div>
        <select
          data-period
          value={periodId}
          onChange={(e) => setPeriodId(e.target.value)}
          className="rounded border border-slate-300 px-2 py-1.5 text-sm"
        >
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <button
          onClick={() => window.print()}
          className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          🖨 Print
        </button>
      </header>

      <section className="mb-4 rounded-lg border border-slate-200 bg-white p-3 no-print">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              data-pick-all
              checked={all}
              ref={(el) => {
                if (el) el.indeterminate = !all && picked.length > 0;
              }}
              onChange={(e) =>
                setPicked(e.target.checked ? students.map((s) => s.id) : [])
              }
              className="h-4 w-4 accent-indigo-600"
            />
            All ({students.length})
          </label>
          <span className="flex overflow-hidden rounded border border-slate-300">
            {([true, false] as const).map((v) => (
              <button
                key={String(v)}
                data-report-mode={v ? "student" : "group"}
                aria-pressed={byStudent === v}
                onClick={() => setByStudent(v)}
                className={`px-2.5 py-1 text-xs font-medium ${
                  byStudent === v
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {v ? "One list per child" : "Whole group together"}
              </button>
            ))}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {students.map((s) => (
            <label key={s.id} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                data-pick={s.name}
                checked={picked.includes(s.id)}
                onChange={(e) =>
                  setPicked(
                    e.target.checked
                      ? [...picked, s.id]
                      : picked.filter((x) => x !== s.id),
                  )
                }
                className="h-4 w-4 accent-indigo-600"
              />
              {s.name}
            </label>
          ))}
        </div>
      </section>

      <section data-summary className="mb-4 flex flex-wrap gap-2">
        <Chip label={`${summary.goals} goals`} />
        <Chip label={`${summary.scores} scores`} />
        <Chip
          label={`${summary.never} not assessed`}
          tone={summary.never ? "rose" : "slate"}
        />
        {summary.neverHere > 0 && (
          <Chip
            label={`${summary.neverHere} of those were assessed outside this period`}
            tone="amber"
          />
        )}
        <Chip
          label={`${summary.stale} untouched 2+ weeks`}
          tone={summary.stale ? "amber" : "slate"}
        />
        {summary.perWeek !== null && (
          <Chip label={`${summary.perWeek.toFixed(1)} a week on average`} />
        )}
      </section>

      <p className="mb-3 text-xs text-slate-500 no-print">
        "A week" is scores divided by the weeks of this period that have
        actually happened — a period still running is measured to today, not
        to its end date. "Longest gap" counts from the last score before the
        period started, so a stretch that straddles the break is not cut in
        half by the calendar.
      </p>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          {picked.length === 0
            ? "Tick a child to see their goals."
            : "No goals on the children picked."}
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g, i) => (
            <section key={g.name || i}>
              {g.name && (
                <h2 className="mb-1 text-base font-bold text-slate-800">
                  {g.name}
                  <span className="ml-2 text-sm font-normal text-slate-500">
                    {g.rows.length} goal{g.rows.length === 1 ? "" : "s"}
                  </span>
                </h2>
              )}
              <Table rows={g.rows} showWho={!byStudent} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({ label, tone = "slate" }: { label: string; tone?: string }) {
  const c =
    tone === "rose"
      ? "bg-rose-600 text-white"
      : tone === "amber"
        ? "bg-amber-500 text-white"
        : "bg-slate-200 text-slate-700";
  return <span className={`rounded px-2.5 py-1 text-sm font-bold ${c}`}>{label}</span>;
}

function Table({ rows, showWho }: { rows: GoalCoverage[]; showWho: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-slate-800 text-left text-white">
            {showWho && <th className="border border-slate-700 p-1.5">Child</th>}
            <th className="border border-slate-700 p-1.5">Goal</th>
            <th className="border border-slate-700 p-1.5 text-right">Times</th>
            <th className="border border-slate-700 p-1.5 text-right">A week</th>
            <th className="border border-slate-700 p-1.5">Last</th>
            <th className="border border-slate-700 p-1.5 text-right">Longest gap</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={`${r.studentId}:${r.goal.id}`}
              data-row={`${r.studentName}:${r.goal.label}`}
              className={
                r.times === 0
                  ? "bg-rose-50"
                  : (r.daysSince ?? 0) > 14
                    ? "bg-amber-50"
                    : "bg-white"
              }
            >
              {showWho && (
                <td className="border border-slate-300 p-1.5 font-medium">
                  {r.studentName}
                </td>
              )}
              <td className="border border-slate-300 p-1.5">
                {r.goal.label}
                {r.paused && (
                  <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-600">
                    paused
                  </span>
                )}
              </td>
              <td
                data-times
                className="border border-slate-300 p-1.5 text-right font-bold tabular-nums"
              >
                {r.times}
              </td>
              <td
                data-per-week
                className="border border-slate-300 p-1.5 text-right tabular-nums"
              >
                {/* Zero is a real answer inside a window: the
                    denominator is the period, not the data. */}
                {r.times === 0 ? (
                  <span className="font-medium text-rose-700">0</span>
                ) : (
                  r.perWeek?.toFixed(1)
                )}
              </td>
              <td className="border border-slate-300 p-1.5">
                {r.last ? (
                  <>
                    {formatDate(r.last)}
                    <span className="ml-1 text-xs text-slate-500">
                      {r.daysSince === 0 ? "today" : `${r.daysSince}d ago`}
                    </span>
                  </>
                ) : r.onlyOutside ? (
                  // Assessed, just not in this window. Calling that
                  // "never" would be a lie the report tells about its
                  // own date range.
                  <span
                    className="font-medium text-amber-700"
                    title="This goal has scores, but none inside the period you are looking at"
                  >
                    not this period
                  </span>
                ) : (
                  <span className="font-medium text-rose-700">never</span>
                )}
              </td>
              <td className="border border-slate-300 p-1.5 text-right tabular-nums text-slate-600">
                {r.longestGap === null ? "—" : `${r.longestGap}d`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
