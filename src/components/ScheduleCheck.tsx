import { useEffect, useMemo } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { todayISO } from "../lib/days";
import { runChecks, type Finding, type Severity } from "../lib/scheduleCheck";

const TONE: Record<Severity, { chip: string; card: string; word: string }> = {
  problem: {
    chip: "bg-rose-600 text-white",
    card: "border-rose-200 bg-rose-50/40",
    word: "Problem",
  },
  warning: {
    chip: "bg-amber-500 text-white",
    card: "border-amber-200 bg-amber-50/40",
    word: "Worth a look",
  },
  note: {
    chip: "bg-slate-500 text-white",
    card: "border-slate-200 bg-white",
    word: "Note",
  },
};

/**
 * Everything the week can be checked for by arithmetic, on one page.
 *
 * It reads whichever week is live, so it checks a test schedule exactly
 * as it checks the real one — and it runs on the device, so nothing about
 * a child leaves the laptop to produce it.
 */
export function ScheduleCheck() {
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const staffTime = usePlanStore((s) => s.staffTime);
  const scenarios = usePlanStore((s) => s.scenarios);
  const activeId = usePlanStore((s) => s.activeScenarioId);

  const testName = scenarios.find((x) => x.id === activeId)?.name ?? null;

  const dismissals = usePlanStore((s) => s.checkDismissals);
  const markCheckOff = usePlanStore((s) => s.markCheckOff);
  const clearCheckMarks = usePlanStore((s) => s.clearCheckMarks);
  const pruneCheckMarks = usePlanStore((s) => s.pruneCheckMarks);

  const all = useMemo(
    () => runChecks({ students, staff, schedule, staffTime }),
    [students, staff, schedule, staffTime],
  );

  /**
   * Marking something off is not the same as fixing it.
   *
   * It hides the row for the rest of today's check — "seen it, not now" —
   * and it is back tomorrow if it is still true. Ticks whose finding has
   * gone are pruned, so a list of them cannot build up behind the page,
   * and so re-ticking works if the same problem returns next week.
   */
  const today = todayISO();
  const isOff = (f: Finding) => dismissals[f.id] === today;
  const findings = all.filter((f) => !isOff(f));
  const marked = all.filter(isOff);

  useEffect(() => {
    pruneCheckMarks(all.map((f) => f.id));
  }, [all, pruneCheckMarks]);

  const counts = {
    problem: findings.filter((f) => f.severity === "problem").length,
    warning: findings.filter((f) => f.severity === "warning").length,
  };

  /**
   * Problems first, then the softer stuff, and grouped by kind inside
   * each. Grouping by kind alone would pull a warning up next to the
   * problems, because one kind (minutes) produces both.
   */
  const buckets: { severity: Severity; groups: { kind: string; items: Finding[] }[] }[] =
    (["problem", "warning", "note"] as Severity[])
      .map((severity) => {
        const groups: { kind: string; items: Finding[] }[] = [];
        for (const f of findings.filter((x) => x.severity === severity)) {
          const g = groups.find((x) => x.kind === f.kind);
          if (g) g.items.push(f);
          else groups.push({ kind: f.kind, items: [f] });
        }
        return { severity, groups };
      })
      .filter((b) => b.groups.length > 0);

  return (
    <div
      className={`mx-auto max-w-5xl p-4 ${
        testName ? "bg-amber-50 ring-4 ring-inset ring-amber-300" : ""
      }`}
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/schedule"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Program Schedule
          </a>
          <h1 className="text-xl font-bold">Schedule check</h1>
        </div>
        {marked.length > 0 && (
          <button
            data-new-check
            onClick={clearCheckMarks}
            title="Bring back everything you have marked off and go through the lot again"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            ↩ Start a fresh check ({marked.length})
          </button>
        )}
        <button
          onClick={() => window.print()}
          className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          🖨 Print
        </button>
      </header>

      <p className="mb-3 text-sm text-slate-600">
        Checking{" "}
        {testName ? (
          <span className="rounded bg-amber-200 px-1.5 py-0.5 font-semibold text-amber-900">
            🧪 {testName}
          </span>
        ) : (
          <span className="font-semibold">the real schedule</span>
        )}
        . Runs on this device — nothing is sent anywhere.
      </p>

      <div data-check-summary className="mb-4 flex flex-wrap gap-2">
        <span
          className={`rounded px-2.5 py-1 text-sm font-bold ${
            counts.problem ? TONE.problem.chip : "bg-emerald-600 text-white"
          }`}
        >
          {counts.problem} problem{counts.problem === 1 ? "" : "s"}
        </span>
        <span
          className={`rounded px-2.5 py-1 text-sm font-bold ${
            counts.warning ? TONE.warning.chip : "bg-slate-200 text-slate-600"
          }`}
        >
          {counts.warning} worth a look
        </span>
      </div>

      {marked.length > 0 && (
        <div
          data-marked-off
          className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-2.5 no-print"
        >
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            Marked off today ({marked.length})
            <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">
              — back tomorrow if they are still here
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {marked.map((f) => (
              <button
                key={f.id}
                data-unmark={f.id}
                onClick={() => markCheckOff(f.id, false)}
                title="Put it back on the list"
                className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600 line-through hover:no-underline hover:text-slate-900"
              >
                {f.title} ↩
              </button>
            ))}
          </div>
        </div>
      )}

      {findings.length === 0 ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-8 text-center font-medium text-emerald-800">
          {marked.length > 0
            ? "Nothing left on the list — everything else is marked off above."
            : `Nothing to flag. Every adult has their break, nobody is in two
               places at once, every block has someone on it, and every
               child's minutes are met. 🎉`}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {buckets.map((b) => (
            <div key={b.severity} data-check-bucket={b.severity}>
              <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-800">
                <span className={`rounded px-2 py-0.5 text-xs ${TONE[b.severity].chip}`}>
                  {TONE[b.severity].word}
                </span>
                <span className="text-sm font-normal text-slate-500">
                  {b.groups.reduce((n, g) => n + g.items.length, 0)} item
                  {b.groups.reduce((n, g) => n + g.items.length, 0) === 1 ? "" : "s"}
                </span>
              </h2>
              <div className="flex flex-col gap-4">
          {b.groups.map((g) => (
            <section key={g.kind} data-check-group={g.kind}>
              <h3 className="mb-1.5 text-sm font-bold uppercase tracking-wide text-slate-600">
                {g.kind}
                <span className="ml-1.5 font-normal normal-case text-slate-400">
                  ({g.items.length})
                </span>
              </h3>
              <div className="flex flex-col gap-1.5">
                {g.items.map((f) => (
                  <div
                    key={f.id}
                    data-finding={f.id}
                    data-severity={f.severity}
                    className={`rounded-lg border p-2.5 ${TONE[f.severity].card}`}
                  >
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-semibold text-slate-800">
                        {f.title}
                      </span>
                      {f.where && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-xs font-medium text-slate-600">
                          {f.where}
                        </span>
                      )}
                      <button
                        data-mark-off={f.id}
                        onClick={() => markCheckOff(f.id, true)}
                        title="Seen it — hide it for the rest of today's check. It comes back tomorrow if it is still here."
                        className="ml-auto rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100 no-print"
                      >
                        ✓ Mark off
                      </button>
                    </div>
                    <p className="mt-0.5 text-sm leading-snug text-slate-600">
                      {f.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
