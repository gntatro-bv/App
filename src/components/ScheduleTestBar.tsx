import { useState } from "react";
import { promotionToUndo, usePlanStore } from "../state/usePlanStore";
import { minutesDashboard, type MinutesByService } from "../lib/minutes";
import { DAYS, SERVICES, type MasterSchedule, type Scenario } from "../types";
import { MORSE_SEED } from "../lib/morseSeed";

/** Minute totals per student, for one week of the master grid. */
function totalsFor(
  schedule: MasterSchedule,
  students: ReturnType<typeof usePlanStore.getState>["students"],
) {
  const rows = minutesDashboard(students, schedule);
  return new Map(rows.map((r) => [r.student.id, r]));
}

/** Every cell that differs between two weeks, in reading order. */
function changedCells(
  a: MasterSchedule,
  b: MasterSchedule,
  students: { id: string; name: string }[],
) {
  const out: {
    day: string;
    slot: number;
    time: string;
    student: string;
    from: string;
    to: string;
  }[] = [];
  const label = (c: unknown) => {
    const cell = c as { activity?: string; absent?: boolean } | null;
    if (!cell) return "—";
    if (cell.absent) return "absent";
    return cell.activity?.trim() || "(blank)";
  };
  for (const d of DAYS)
    for (const st of students) {
      const from = a[d.key]?.[st.id] ?? [];
      const to = b[d.key]?.[st.id] ?? [];
      for (let i = 0; i < Math.max(from.length, to.length); i++) {
        const x = JSON.stringify(from[i] ?? null);
        const y = JSON.stringify(to[i] ?? null);
        if (x === y) continue;
        out.push({
          day: d.label ?? d.key,
          slot: i,
          time: MORSE_SEED.slotTimes[i] ?? `slot ${i}`,
          student: st.name,
          from: label(from[i]),
          to: label(to[i]),
        });
      }
    }
  return out;
}

const fmtDelta = (n: number) =>
  n === 0 ? "—" : `${n > 0 ? "+" : ""}${n} min`;

/**
 * Test schedules: named "what if" copies of the whole week that can be
 * painted on, measured, and printed without touching the real one.
 *
 * The switch itself lives in the store — entering a test parks the real
 * week and puts the test in its place, so the grid, the minutes maths,
 * printing and undo all carry on reading the same fields. Nothing else
 * in the app needs to know which week it is looking at. The exception is
 * pushing, which is refused outright while a test is open.
 */
export function ScheduleTestBar() {
  const scenarios = usePlanStore((s) => s.scenarios);
  const activeId = usePlanStore((s) => s.activeScenarioId);
  const parked = usePlanStore((s) => s.parkedSchedule);
  const master = usePlanStore((s) => s.masterSchedule);
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);

  const createScenario = usePlanStore((s) => s.createScenario);
  const enterScenario = usePlanStore((s) => s.enterScenario);
  const duplicateScenario = usePlanStore((s) => s.duplicateScenario);
  const renameScenario = usePlanStore((s) => s.renameScenario);
  const deleteScenario = usePlanStore((s) => s.deleteScenario);
  const promoteScenario = usePlanStore((s) => s.promoteScenario);
  const makeScenarioReal = usePlanStore((s) => s.makeScenarioReal);
  const lastPromotion = usePlanStore((s) => s.lastPromotion);
  const undoable = promotionToUndo({ lastPromotion, scenarios });

  const [open, setOpen] = useState<"none" | "diff" | "compare" | "restore">(
    "none",
  );
  const [done, setDone] = useState("");
  const [against, setAgainst] = useState<string>("");

  const active = scenarios.find((x) => x.id === activeId) ?? null;

  const newTest = () => {
    const name = prompt(
      "Name this test schedule",
      `Test ${new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })}`,
    );
    if (name === null) return;
    createScenario(name);
    setOpen("none");
  };

  const promote = () => {
    if (!active) return;
    if (
      !confirm(
        `Make "${active.name}" the real schedule?\n\nThe week it replaces is kept as a test called "Replaced ${new Date().toLocaleDateString(
          undefined,
          { month: "short", day: "numeric" },
        )}", so you can switch back to it.`,
      )
    )
      return;
    promoteScenario();
    setOpen("none");
  };

  const remove = () => {
    if (!active) return;
    if (!confirm(`Delete the test schedule "${active.name}"? `)) return;
    deleteScenario(active.id);
    setOpen("none");
  };

  return (
    <div
      data-test-bar
      className={`mb-3 rounded-lg border p-2 ${
        active
          ? "border-amber-400 bg-amber-100"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`text-sm font-bold ${
            active ? "text-amber-900" : "text-slate-600"
          }`}
        >
          {active ? "🧪 TEST SCHEDULE" : "🧪 Test schedules"}
        </span>

        <select
          data-test-pick
          value={activeId ?? ""}
          onChange={(e) => enterScenario(e.target.value || null)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          <option value="">Real schedule</option>
          {scenarios.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>

        <button
          onClick={newTest}
          data-test-new
          className={`rounded px-2 py-1 text-sm font-medium ${
            active
              ? "border border-slate-300 bg-white hover:bg-slate-100"
              : "bg-indigo-600 text-white hover:bg-indigo-700"
          }`}
        >
          + New test
        </button>

        {!active && scenarios.length > 0 && (
          <button
            data-undo-promote
            onClick={() => {
              setDone("");
              setOpen(open === "restore" ? "none" : "restore");
            }}
            title="Make one of your saved weeks the real schedule again — nothing is deleted either way"
            className={`rounded border px-2 py-1 text-sm font-medium ${
              undoable
                ? "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                : "border-slate-300 bg-white hover:bg-slate-100"
            }`}
          >
            ↩ Put a week back
          </button>
        )}

        {active && (
          <>
            <button
              onClick={() => setOpen(open === "diff" ? "none" : "diff")}
              data-test-diff
              className="rounded border border-amber-400 bg-white px-2 py-1 text-sm hover:bg-amber-50"
            >
              {open === "diff" ? "Hide changes" : "What changed"}
            </button>
            {scenarios.length > 1 && (
              <button
                onClick={() => setOpen(open === "compare" ? "none" : "compare")}
                data-test-compare
                className="rounded border border-amber-400 bg-white px-2 py-1 text-sm hover:bg-amber-50"
              >
                Compare
              </button>
            )}
            <button
              onClick={() => duplicateScenario(active.id)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-sm hover:bg-slate-100"
            >
              Duplicate
            </button>
            <button
              onClick={() => {
                const n = prompt("Rename this test schedule", active.name);
                if (n !== null) renameScenario(active.id, n);
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-sm hover:bg-slate-100"
            >
              Rename
            </button>
            <a
              href="#/schedule/print-week"
              data-test-print-week
              title="Every day of this test week, Monday to Friday, one page each — marked TEST on the paper"
              className="rounded border border-indigo-600 bg-white px-2 py-1 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
            >
              🖨 Print every day
            </a>
            <button
              onClick={promote}
              data-test-promote
              className="rounded bg-emerald-600 px-2 py-1 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Make this the real schedule
            </button>
            <button
              onClick={remove}
              className="rounded px-2 py-1 text-sm text-rose-700 hover:bg-rose-50"
            >
              Delete
            </button>
            <button
              onClick={() => enterScenario(null)}
              data-test-exit
              className="ml-auto rounded border border-amber-500 bg-amber-500 px-2 py-1 text-sm font-medium text-white hover:bg-amber-600"
            >
              ← Back to the real schedule
            </button>
          </>
        )}
      </div>

      {active ? (
        <p className="mt-1 text-xs text-amber-900">
          Nothing here touches the real schedule. Pushing to paras and the
          board is off while a test is open.
        </p>
      ) : (
        <p className="mt-1 text-xs text-slate-500">
          A test is a copy of the whole week — grid and para lunch/plan —
          that you can paint on, measure and print without touching the
          real schedule. Make one, try the idea, then keep it or bin it.
        </p>
      )}

      {!active && open === "restore" && (
        <div
          data-restore-panel
          className="mt-2 rounded border border-slate-300 bg-white p-2"
        >
          <p className="mb-1 text-xs text-slate-600">
            Pick the week you want to be the real schedule. The week that
            is real now is kept as a test called{" "}
            <span className="font-semibold">Replaced …</span> —{" "}
            <span className="font-semibold">nothing is deleted</span>.
          </p>
          <div className="flex flex-col gap-1">
            {[...scenarios]
              .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
              .map((x) => {
                const differs = changedCells(
                  master,
                  x.masterSchedule,
                  students.map((st) => ({ id: st.id, name: st.name })),
                ).length;
                const isReplaced = x.id === undoable?.snapshotId;
                return (
                  <div
                    key={x.id}
                    data-restore-row={x.name}
                    className={`flex flex-wrap items-center gap-2 rounded border p-1.5 ${
                      isReplaced
                        ? "border-rose-300 bg-rose-50"
                        : "border-slate-200"
                    }`}
                  >
                    <span className="font-semibold text-slate-800">
                      {x.name}
                    </span>
                    {isReplaced && (
                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                        the week you replaced
                      </span>
                    )}
                    <span className="text-xs text-slate-500">
                      saved{" "}
                      {x.createdAt
                        ? new Date(x.createdAt).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : "—"}
                    </span>
                    <span
                      className={`text-xs ${
                        differs ? "font-semibold text-slate-700" : "text-slate-400"
                      }`}
                    >
                      {differs
                        ? `${differs} block${differs === 1 ? "" : "s"} differ from the real schedule`
                        : "identical to the real schedule"}
                    </span>
                    <button
                      data-restore-pick={x.name}
                      onClick={() => {
                        if (
                          !confirm(
                            `Make "${x.name}" the real schedule?\n\n` +
                              `The week that is real now is kept as a test called "Replaced …".\n` +
                              `Nothing is deleted either way.`,
                          )
                        )
                          return;
                        // Undoing the promotion proper is a true
                        // reversal: the week going back to being a test
                        // gets the name it had. Any other choice is a
                        // fresh swap, so it takes the generic label.
                        makeScenarioReal(
                          x.id,
                          isReplaced ? undoable?.testName : undefined,
                        );
                        setOpen("none");
                        setDone(
                          `The real schedule is now the week saved as “${x.name}”.`,
                        );
                      }}
                      className="ml-auto rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      Make this the real one
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {done && (
        <p
          data-restore-done
          className="mt-2 rounded border border-emerald-300 bg-emerald-50 p-2 text-xs text-emerald-900"
        >
          ✓ {done} If the grid looks unchanged, check you are on{" "}
          <span className="font-semibold">Default week</span> rather than a
          specific date — a per-date override is kept whichever week is real,
          because it records a day that actually happened.
        </p>
      )}

      {active && open === "diff" && parked && (
        <Diff
          title={`"${active.name}" vs the real schedule`}
          fromName="real"
          toName={active.name}
          from={parked.masterSchedule}
          to={master}
          students={students}
          showCells
        />
      )}

      {active && open === "compare" && (
        <div className="mt-2 rounded border border-amber-300 bg-white p-2">
          <label className="text-xs text-slate-600">
            Compare "{active.name}" against{" "}
            <select
              data-test-against
              value={against}
              onChange={(e) => setAgainst(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-sm"
            >
              <option value="">— pick a test —</option>
              {scenarios
                .filter((x) => x.id !== active.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          {(() => {
            const other = scenarios.find((x) => x.id === against);
            if (!other) return null;
            return (
              <Diff
                title={`"${other.name}" → "${active.name}"`}
                fromName={other.name}
                toName={active.name}
                from={other.masterSchedule}
                to={master}
                students={students}
              />
            );
          })()}
        </div>
      )}
    </div>
  );
}

/** Minutes side by side, plus optionally the cells that moved. */
function Diff({
  title,
  fromName,
  toName,
  from,
  to,
  students,
  showCells = false,
}: {
  title: string;
  fromName: string;
  toName: string;
  from: MasterSchedule;
  to: MasterSchedule;
  students: ReturnType<typeof usePlanStore.getState>["students"];
  showCells?: boolean;
}) {
  const a = totalsFor(from, students);
  const b = totalsFor(to, students);
  const cells = showCells
    ? changedCells(from, to, students.map((s) => ({ id: s.id, name: s.name })))
    : [];

  // Only services someone actually has a target for — the rest is noise.
  const used = SERVICES.filter((s) =>
    students.some((st) => (st.targets[s.key] ?? 0) > 0),
  );

  const moved = students.filter((st) => {
    const x = a.get(st.id)?.scheduled ?? ({} as MinutesByService);
    const y = b.get(st.id)?.scheduled ?? ({} as MinutesByService);
    return used.some((s) => (x[s.key] ?? 0) !== (y[s.key] ?? 0));
  });

  return (
    <div data-test-diff-panel className="mt-2 overflow-x-auto">
      <p className="mb-1 text-xs font-semibold text-slate-700">{title}</p>
      {moved.length === 0 ? (
        <p className="text-xs text-slate-500">
          No service minutes change between {fromName} and {toName}.
        </p>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700">
              <th className="border border-slate-200 p-1 text-left">Student</th>
              {used.map((s) => (
                <th key={s.key} className="border border-slate-200 p-1">
                  {s.label}
                </th>
              ))}
              <th className="border border-slate-200 p-1">Still short?</th>
            </tr>
          </thead>
          <tbody>
            {moved.map((st) => {
              const before = a.get(st.id)!;
              const after = b.get(st.id)!;
              return (
                <tr key={st.id} data-test-diff-row={st.name}>
                  <td className="border border-slate-200 p-1 font-medium">
                    {st.name}
                  </td>
                  {used.map((s) => {
                    const d =
                      after.scheduled[s.key] - before.scheduled[s.key];
                    return (
                      <td
                        key={s.key}
                        className={`border border-slate-200 p-1 text-center tabular-nums ${
                          d > 0
                            ? "bg-emerald-50 text-emerald-800"
                            : d < 0
                              ? "bg-rose-50 text-rose-800"
                              : "text-slate-400"
                        }`}
                      >
                        {fmtDelta(d)}
                      </td>
                    );
                  })}
                  <td className="border border-slate-200 p-1 text-center">
                    {after.short ? (
                      <span className="font-semibold text-rose-700">
                        yes
                        {before.short ? "" : " (was fine)"}
                      </span>
                    ) : (
                      <span className="font-semibold text-emerald-700">
                        no{before.short ? " — fixed" : ""}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {showCells && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600">
            {cells.length} cell{cells.length === 1 ? "" : "s"} changed
          </summary>
          <div className="mt-1 max-h-48 overflow-y-auto">
            {cells.map((c, i) => (
              <div
                key={i}
                className="flex flex-wrap gap-x-2 border-b border-slate-100 py-0.5 text-xs last:border-0"
              >
                <span className="w-20 shrink-0 font-medium text-slate-600">
                  {c.day}
                </span>
                <span className="w-20 shrink-0 tabular-nums text-slate-500">
                  {c.time}
                </span>
                <span className="w-24 shrink-0 font-medium">{c.student}</span>
                <span className="text-slate-500">
                  {c.from} <span className="text-slate-300">→</span>{" "}
                  <span className="text-slate-800">{c.to}</span>
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** The name of the open test schedule, for anything that prints. */
export function useTestName(): string | null {
  const id = usePlanStore((s) => s.activeScenarioId);
  const scenarios = usePlanStore((s) => s.scenarios);
  return scenarios.find((x) => x.id === id)?.name ?? null;
}

export type { Scenario };
