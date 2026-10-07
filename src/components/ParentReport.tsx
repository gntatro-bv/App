import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { GoalDef, Student } from "../types";
import { todayISO } from "../lib/days";
import { formatDate, parseISO } from "../lib/scheduling";

const LINE = "#2563eb";

interface Quarter {
  label: string;
  start: string;
  end: string;
}

/** Slice the term into quarters using the calendar's quarter-end dates. */
export function quartersOf(
  termStart: string,
  termEnd: string,
  quarterEnds: string[],
): Quarter[] {
  const ends = [...quarterEnds].filter(Boolean).sort();
  if (ends.length === 0)
    return [{ label: "Full year", start: termStart, end: termEnd }];
  const out: Quarter[] = [];
  let start = termStart;
  ends.forEach((end, i) => {
    out.push({ label: `Quarter ${i + 1}`, start, end });
    const next = parseISO(end);
    next.setDate(next.getDate() + 1);
    const p = (n: number) => String(n).padStart(2, "0");
    start = `${next.getFullYear()}-${p(next.getMonth() + 1)}-${p(next.getDate())}`;
  });
  if (start <= termEnd)
    out.push({ label: `Quarter ${ends.length + 1}`, start, end: termEnd });
  return out;
}

/** The periods a report can be scoped to, newest machinery first. */
function periodsFor(
  calendar: { termStart: string; termEnd: string; quarterEnds: string[]; esyStart?: string; esyEnd?: string },
  iepDate: string | undefined,
  today: string,
): Quarter[] {
  return [
    ...quartersOf(calendar.termStart, calendar.termEnd, calendar.quarterEnds),
    // ESY shows up as its own period once its dates are set in Date Input.
    ...(calendar.esyStart && calendar.esyEnd
      ? [{ label: "ESY", start: calendar.esyStart, end: calendar.esyEnd }]
      : []),
    // Annual-review scope: everything from the student's IEP date to today.
    ...(iepDate
      ? [
          {
            label: `Since IEP (${formatDate(iepDate)})`,
            start: iepDate,
            end: today,
          },
        ]
      : []),
  ];
}

/**
 * Print rules shared by the single report and the whole-class run.
 *
 * The running header is a real `<thead>` rather than a fixed-position
 * banner, because a fixed banner sits on top of page two's content in
 * Chrome while a table header is repeated by the printer itself. That
 * is the whole reason each report is wrapped in a one-cell table: a
 * loose second sheet of somebody's scores with no name on it is a
 * filing problem before it is anything else.
 */
// The base rule goes FIRST: an unconditional rule written after a
// media query beats it at equal specificity, which is how the running
// header ended up hidden on paper as well as on screen — invisible in
// the DOM test and obvious the moment a PDF was read back.
const PRINT_CSS = `
.running-head { display: none; }
@media print {
  @page { size: letter portrait; margin: 0.6in; }
  .running-head { display: table-header-group; }
  .sheet + .sheet { break-before: page; }
}
`;

/**
 * A parent-friendly progress printout for one student: plain language,
 * one chart per goal, scoped to a chosen period. Print → Save as PDF.
 */
export function ParentReport({ studentId }: { studentId: string }) {
  const student = usePlanStore((s) =>
    s.students.find((st) => st.id === studentId),
  );
  const calendar = usePlanStore((s) => s.calendar);
  const staff = usePlanStore((s) => s.staff);
  const today = todayISO();
  const quarters = periodsFor(calendar, student?.iepDate, today);
  const [qi, setQi] = useState(() => {
    const i = quarters.findIndex((q) => today >= q.start && today <= q.end);
    return i >= 0 ? i : 0;
  });
  const quarter = quarters[Math.min(qi, quarters.length - 1)];
  const teacherName = staff.find((s) => s.isTeacher)?.name ?? "";

  if (!student) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-600">Student not found.</p>
        <a href="#/data" className="mt-2 inline-block text-indigo-600 underline">
          Back to Data Tracker
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-4 print:max-w-none print:p-0">
      <style>{PRINT_CSS}</style>

      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 no-print">
        <a
          href="#/data"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Data Tracker
        </a>
        <div className="flex items-center gap-2">
          <select
            value={qi}
            onChange={(e) => setQi(Number(e.target.value))}
            className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            {quarters.map((q, i) => (
              <option key={i} value={i}>
                {q.label}
              </option>
            ))}
          </select>
          <a
            href="#/reports"
            data-nav-all-reports
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            👪 Everyone's
          </a>
          <button
            onClick={() => window.print()}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print / Save PDF
          </button>
        </div>
      </header>

      <div className="rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0">
        <ReportSheet student={student} quarter={quarter} teacherName={teacherName} />
      </div>
    </div>
  );
}

/**
 * Every child's report in one run, so report season is one trip to the
 * printer instead of nine.
 *
 * Each child is its own sheet and its own running header, and each
 * starts on a fresh page — two children on one page is not a report you
 * can hand to either family.
 */
export function AllReports() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const calendar = usePlanStore((s) => s.calendar);
  const staff = usePlanStore((s) => s.staff);
  const today = todayISO();
  const teacherName = staff.find((s) => s.isTeacher)?.name ?? "";
  // One period for the whole run, and it cannot be per-child: "Since
  // IEP" means a different span for every child, so it is left out here
  // rather than quietly meaning nine different things on one printout.
  const quarters = periodsFor(calendar, undefined, today);
  const [qi, setQi] = useState(() => {
    const i = quarters.findIndex((q) => today >= q.start && today <= q.end);
    return i >= 0 ? i : 0;
  });
  const quarter = quarters[Math.min(qi, quarters.length - 1)];
  const [picked, setPicked] = useState<string[]>(() => students.map((s) => s.id));
  const chosen = students.filter((s) => picked.includes(s.id));

  return (
    <div className="mx-auto max-w-2xl p-4 print:max-w-none print:p-0">
      <style>{PRINT_CSS}</style>

      <div className="no-print">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold">Progress updates</h1>
            <p className="text-xs text-slate-500">
              Every child, one after another, each starting on its own page.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="#/data"
              className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              ← Data Tracker
            </a>
            <select
              data-all-period
              value={qi}
              onChange={(e) => setQi(Number(e.target.value))}
              className="rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              {quarters.map((q, i) => (
                <option key={i} value={i}>
                  {q.label}
                </option>
              ))}
            </select>
            <button
              data-all-print
              disabled={chosen.length === 0}
              onClick={() => window.print()}
              className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
            >
              🖨 Print {chosen.length}
            </button>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm">
          <label className="flex items-center gap-1 font-medium">
            <input
              type="checkbox"
              data-all-pick-all
              checked={picked.length === students.length}
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    picked.length > 0 && picked.length < students.length;
              }}
              onChange={(e) =>
                setPicked(e.target.checked ? students.map((s) => s.id) : [])
              }
              className="h-4 w-4 accent-indigo-600"
            />
            All
          </label>
          {students.map((st) => (
            <label key={st.id} className="flex items-center gap-1">
              <input
                type="checkbox"
                data-all-pick={st.name}
                checked={picked.includes(st.id)}
                onChange={(e) =>
                  setPicked(
                    e.target.checked
                      ? [...picked, st.id]
                      : picked.filter((x) => x !== st.id),
                  )
                }
                className="h-4 w-4 accent-indigo-600"
              />
              {st.name}
            </label>
          ))}
        </div>
      </div>

      {chosen.length === 0 && (
        <p className="text-sm text-slate-500 no-print">
          Tick a child to include them.
        </p>
      )}

      <div className="flex flex-col gap-6">
        {chosen.map((student) => (
          <div
            key={student.id}
            className="sheet rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0"
          >
            <ReportSheet
              student={student}
              quarter={quarter}
              teacherName={teacherName}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * One child's report.
 *
 * The one-cell table is not decoration: its `<thead>` is what the
 * printer repeats at the top of every page the report runs onto, which
 * is how page two ends up carrying the child's name.
 */
function ReportSheet({
  student,
  quarter,
  teacherName,
}: {
  student: Student;
  quarter: Quarter;
  teacherName: string;
}) {
  const today = todayISO();
  return (
    <table data-report={student.id} className="w-full border-collapse">
      <thead className="running-head">
        <tr>
          <th className="pb-2 text-left text-[9pt] font-normal text-slate-500">
            <span className="flex justify-between border-b border-slate-200 pb-1">
              <span data-running-name>
                {student.name} · {quarter.label}
              </span>
              <span>Prepared {formatDate(today)}</span>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="align-top">
            <h1 className="text-2xl font-bold">
              {student.name}'s Progress Update
            </h1>
            <p className="mb-5 text-sm text-slate-600">
              {quarter.label} · {formatDate(quarter.start)} –{" "}
              {formatDate(quarter.end)}
              {/* The title belongs to whatever is typed in the staff
                  list — the report used to print "Ms." in front of
                  every teacher's name, which is wrong for most. */}
              {teacherName && <> · {teacherName}'s class</>}
            </p>

            {student.goals.length === 0 && (
              <p className="text-slate-500">No goals set up yet.</p>
            )}

            <div className="flex flex-col gap-6">
              {student.goals.map((g) => (
                <GoalReport
                  key={g.id}
                  goal={g}
                  data={student.data?.[g.id] ?? {}}
                  quarter={quarter}
                />
              ))}
            </div>

            <p className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">
              Each dot is one practice session, placed on the day it
              happened. Scores can bounce around day to day — the overall
              direction matters most. Questions? Reach out anytime
              {teacherName ? ` — ${teacherName}` : ""}.
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function GoalReport({
  goal,
  data,
  quarter,
}: {
  goal: GoalDef;
  data: Record<string, number>;
  quarter: Quarter;
}) {
  const points = Object.entries(data)
    .filter(([d]) => d >= quarter.start && d <= quarter.end)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const values = points.map(([, v]) => v);
  const isCount = goal.type === "count";
  const unit = goal.type === "percent" ? "%" : isCount ? " prompts" : "";
  const latest = values.length ? values[values.length - 1] : null;
  const first = values.length ? values[0] : null;
  // How many times a goal was practised is not what a parent came to
  // read, and a count invites the wrong conversation — the picture is
  // the direction of travel and where the child is now. So: the graph,
  // then the last five scores averaged, which is recent enough to mean
  // something today and wide enough to ride out one bad morning.
  const last5 = values.slice(-5);
  const avg5 = last5.length
    ? Math.round((last5.reduce((a, b) => a + b, 0) / last5.length) * 10) / 10
    : null;
  // Two verdicts and no others. "Needs more practice" told a parent
  // what to do about it, which is not this page's job and reads as a
  // reproach at the kitchen table; the softer "holding steady" said
  // nothing at all. Progress is being made or it is not.
  //
  // For timed prompt counts, DOWN is progress — fewer prompts is the
  // whole point of the goal — so the comparison flips, not the words.
  const trend =
    latest !== null && first !== null && values.length >= 3
      ? (isCount ? latest < first : latest > first)
        ? "Making progress"
        : "Not making progress"
      : null;
  // A child sitting at the criterion all quarter is not "not making
  // progress" — they have arrived, and a flat line at 95% is the best
  // news on the page. So the target, when the goal has one, is read
  // first and outranks the direction of travel.
  //
  // It takes the same three scores the trend does: "goal met" off one
  // good morning is a claim that will be quoted back at an IEP
  // meeting. And on a timed count the target is a ceiling, so met
  // means at or BELOW it.
  const met =
    goal.target != null && avg5 !== null && values.length >= 3
      ? isCount
        ? avg5 <= goal.target
        : avg5 >= goal.target
      : false;
  const verdict = met ? "Goal met" : trend;

  return (
    <section data-goal-section={goal.id} style={{ breakInside: "avoid" }}>
      <h2 className="mb-2 text-base font-bold">{goal.label}</h2>
      {values.length === 0 ? (
        <p className="text-sm text-slate-600">
          No practice data collected in this period yet.
        </p>
      ) : (
        <>
          <GoalChart
            points={points}
            max={goal.max}
            unit={unit}
            quarter={quarter}
            target={goal.target}
            baseline={goal.baseline}
          />
          <p data-goal-summary className="mt-2 text-sm text-slate-600">
            {isCount && <>{goal.windowMin ?? 10}-minute window · </>}
            Latest:{" "}
            <b>
              {latest}
              {unit}
            </b>{" "}
            ·{" "}
            {last5.length === values.length
              ? "average so far"
              : `average of the last ${last5.length}`}
            :{" "}
            <b data-goal-avg>
              {avg5}
              {unit}
            </b>
            {goal.target != null && (
              <span data-goal-target-note>
                {" "}
                · goal:{" "}
                <b>
                  {isCount ? "no more than " : ""}
                  {goal.target}
                  {unit}
                </b>
              </span>
            )}
            {/* The starting point, last and unbolded. It is context for
                the average rather than a second headline — but without
                it a parent reading 62% against a goal of 80% cannot
                tell whether that is most of the journey or none. */}
            {goal.baseline != null && (
              <span data-goal-baseline-note className="text-slate-500">
                {" "}
                · started at {goal.baseline}
                {unit}
              </span>
            )}
            {verdict && (
              <>
                {" · "}
                <span
                  data-goal-verdict
                  className={
                    met ? "font-bold text-emerald-700" : "font-medium"
                  }
                >
                  {verdict}
                </span>
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}

/**
 * One goal over the reporting period: 2px line, faint grid, endpoint
 * dot, and the goal line if the goal has one.
 *
 * **The x axis is time, not the order the scores came in.** Spacing the
 * dots evenly made three quiet weeks look exactly like three
 * consecutive days, which flattered a sparse goal and gave the line a
 * slope that was really a fact about when somebody happened to have a
 * clipboard. Now each dot sits on its own date across the whole period,
 * so a gap looks like a gap and a burst looks like a burst.
 */
function GoalChart({
  points,
  max,
  unit,
  quarter,
  target,
  baseline,
}: {
  points: [string, number][];
  max: number;
  unit: string;
  quarter: Quarter;
  target?: number;
  baseline?: number;
}) {
  const W = 560;
  const H = 120;
  const PAD = { l: 34, r: 12, t: 8, b: 20 };
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const at = (d: string) => parseISO(d).getTime();
  // The axis is the period the report claims to describe, not the span
  // of the data — so scores that all landed in September do not stretch
  // out to fill a whole quarter.
  const from = at(quarter.start);
  const span = Math.max(at(quarter.end) - from, 1);
  const x = (d: string) =>
    PAD.l + Math.min(1, Math.max(0, (at(d) - from) / span)) * iw;
  const y = (v: number) => PAD.t + ih - (Math.min(v, max) / max) * ih;
  const path = points.map(([d, v]) => `${x(d)},${y(v)}`).join(" ");
  const last = points.length - 1;
  const targetY = target != null && target <= max ? y(target) : null;
  const baseY = baseline != null && baseline <= max ? y(baseline) : null;

  return (
    <svg
      data-goal-chart
      viewBox={`0 0 ${W} ${H}`}
      className="w-full max-w-xl"
      role="img"
      aria-label={`Scores over time, latest ${points[last][1]}${unit}`}
    >
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line
            x1={PAD.l}
            y1={y(max * f)}
            x2={W - PAD.r}
            y2={y(max * f)}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
          <text
            x={PAD.l - 5}
            y={y(max * f) + 3}
            textAnchor="end"
            fontSize="9"
            fill="#64748b"
          >
            {Math.round(max * f)}
            {unit}
          </text>
        </g>
      ))}
      {/* The goal line, drawn under the data so it never hides a dot.
          Dashed and labelled, because a second solid line reads as a
          second set of scores. */}
      {targetY !== null && (
        <g data-target-line>
          <line
            x1={PAD.l}
            y1={targetY}
            x2={W - PAD.r}
            y2={targetY}
            stroke="#16a34a"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
          <text
            x={W - PAD.r}
            y={targetY - 3}
            textAnchor="end"
            fontSize="9"
            fontWeight="600"
            fill="#16a34a"
          >
            goal {target}
            {unit}
          </text>
        </g>
      )}
      {/* Where the child started. Grey and thinner than the goal line:
          it is the floor of the story, not the thing being aimed at,
          and two lines of equal weight read as two goals. */}
      {baseY !== null && (
        <g data-baseline-line>
          <line
            x1={PAD.l}
            y1={baseY}
            x2={W - PAD.r}
            y2={baseY}
            stroke="#94a3b8"
            strokeWidth="1.25"
            strokeDasharray="2 3"
          />
          <text
            x={W - PAD.r}
            y={baseY + 9}
            textAnchor="end"
            fontSize="9"
            fontWeight="600"
            fill="#64748b"
          >
            start {baseline}
            {unit}
          </text>
        </g>
      )}
      {points.length > 1 && (
        <polyline
          points={path}
          fill="none"
          stroke={LINE}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {points.map(([d, v], i) => (
        <circle
          key={d}
          cx={x(d)}
          cy={y(v)}
          r={i === last ? 4 : 2.5}
          fill={i === last ? LINE : "#ffffff"}
          stroke={LINE}
          strokeWidth="1.5"
        >
          <title>{`${formatDate(d)}: ${v}${unit}`}</title>
        </circle>
      ))}
      {/* The axis ends are the period's own dates now, not the first
          and last score — with the dots placed by date, labelling them
          anywhere but the ends would put a date under empty space. */}
      <text x={PAD.l} y={H - 6} textAnchor="start" fontSize="9" fill="#64748b">
        {formatDate(quarter.start)}
      </text>
      <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize="9" fill="#64748b">
        {formatDate(quarter.end)}
      </text>
    </svg>
  );
}
