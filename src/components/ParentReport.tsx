import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { GoalDef } from "../types";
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

/**
 * A parent-friendly progress printout for one student: plain language,
 * one chart per goal, scoped to a chosen quarter. Print → Save as PDF.
 */
export function ParentReport({ studentId }: { studentId: string }) {
  const student = usePlanStore((s) =>
    s.students.find((st) => st.id === studentId),
  );
  const calendar = usePlanStore((s) => s.calendar);
  const staff = usePlanStore((s) => s.staff);
  const today = todayISO();
  const quarters = [
    ...quartersOf(calendar.termStart, calendar.termEnd, calendar.quarterEnds),
    // ESY shows up as its own period once its dates are set in Date Input.
    ...(calendar.esyStart && calendar.esyEnd
      ? [{ label: "ESY", start: calendar.esyStart, end: calendar.esyEnd }]
      : []),
    // Annual-review scope: everything from the student's IEP date to today.
    ...(student?.iepDate
      ? [
          {
            label: `Since IEP (${formatDate(student.iepDate)})`,
            start: student.iepDate,
            end: today,
          },
        ]
      : []),
  ];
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
      {/* Reports read better upright. */}
      <style>{`@media print { @page { size: letter portrait; margin: 0.6in; } }`}</style>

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
          <button
            onClick={() => window.print()}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print / Save PDF
          </button>
        </div>
      </header>

      <div className="rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0">
        <h1 className="text-2xl font-bold">
          {student.name}'s Progress Update
        </h1>
        <p className="mb-5 text-sm text-slate-600">
          {quarter.label} · {formatDate(quarter.start)} –{" "}
          {formatDate(quarter.end)}
          {teacherName && <> · Ms. {teacherName}'s class</>}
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
              trials={student.dataTrials?.[g.id] ?? {}}
              quarter={quarter}
              studentName={student.name}
            />
          ))}
        </div>

        <p className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">
          Each dot is one practice session. Scores can bounce around day to
          day — the overall direction matters most. Questions? Reach out
          anytime{teacherName ? ` — Ms. ${teacherName}` : ""}.
        </p>
      </div>
    </div>
  );
}

function GoalReport({
  goal,
  data,
  trials,
  quarter,
  studentName,
}: {
  goal: GoalDef;
  data: Record<string, number>;
  trials: Record<string, { c: number; a: number }>;
  quarter: Quarter;
  studentName: string;
}) {
  const points = Object.entries(data)
    .filter(([d]) => d >= quarter.start && d <= quarter.end)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  // Sum the raw tallies behind the period's scores: "correct on 23 of 31
  // trials" is stronger evidence than percentages alone.
  const trialTotals = Object.entries(trials)
    .filter(([d]) => d >= quarter.start && d <= quarter.end)
    .reduce(
      (acc, [, t]) => ({ c: acc.c + t.c, a: acc.a + t.a }),
      { c: 0, a: 0 },
    );
  const values = points.map(([, v]) => v);
  const isCount = goal.type === "count";
  const unit = goal.type === "percent" ? "%" : isCount ? " prompts" : "";
  const latest = values.length ? values[values.length - 1] : null;
  const first = values.length ? values[0] : null;
  const avg = values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : null;
  // For timed prompt counts, DOWN is progress — flip the trend language.
  const trend =
    latest !== null && first !== null && values.length >= 3
      ? isCount
        ? latest < first
          ? "needing fewer prompts — improving 📈"
          : latest > first
            ? "needing more support right now"
            : "holding steady"
        : latest > first
          ? "moving up 📈"
          : latest < first
            ? "needs more practice"
            : "holding steady"
      : null;

  return (
    <section style={{ breakInside: "avoid" }}>
      <h2 className="text-base font-bold">{goal.label}</h2>
      <p className="mb-2 text-sm text-slate-600">
        {values.length === 0 ? (
          <>No practice data collected in this period yet.</>
        ) : (
          <>
            {isCount ? (
              <>
                Timed {values.length} time{values.length === 1 ? "" : "s"} (
                {goal.windowMin ?? 10}-minute window). Latest:{" "}
              </>
            ) : (
              <>
                {studentName} practiced this {values.length} time
                {values.length === 1 ? "" : "s"}. Latest score:{" "}
              </>
            )}
            <b>
              {latest}
              {unit}
            </b>{" "}
            · average {avg}
            {unit}
            {trialTotals.a > 0 && (
              <>
                {" "}
                · correct on <b>{trialTotals.c}</b> of{" "}
                <b>{trialTotals.a}</b> counted trials
              </>
            )}
            {trend && <> · {trend}</>}
          </>
        )}
      </p>
      {values.length > 0 && (
        <GoalChart points={points} max={goal.max} unit={unit} />
      )}
    </section>
  );
}

/** One goal's quarter, full-width: 2px line, faint grid, endpoint dot. */
function GoalChart({
  points,
  max,
  unit,
}: {
  points: [string, number][];
  max: number;
  unit: string;
}) {
  const W = 560;
  const H = 120;
  const PAD = { l: 34, r: 12, t: 8, b: 20 };
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (i: number) =>
    points.length === 1 ? PAD.l + iw / 2 : PAD.l + (i * iw) / (points.length - 1);
  const y = (v: number) => PAD.t + ih - (Math.min(v, max) / max) * ih;
  const path = points.map(([, v], i) => `${x(i)},${y(v)}`).join(" ");
  const last = points.length - 1;

  return (
    <svg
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
          cx={x(i)}
          cy={y(v)}
          r={i === last ? 4 : 2.5}
          fill={i === last ? LINE : "#ffffff"}
          stroke={LINE}
          strokeWidth="1.5"
        >
          <title>{`${formatDate(d)}: ${v}${unit}`}</title>
        </circle>
      ))}
      {/* first/last date labels */}
      <text x={x(0)} y={H - 6} textAnchor="start" fontSize="9" fill="#64748b">
        {formatDate(points[0][0])}
      </text>
      {points.length > 1 && (
        <text x={x(last)} y={H - 6} textAnchor="end" fontSize="9" fill="#64748b">
          {formatDate(points[last][0])}
        </text>
      )}
    </svg>
  );
}
