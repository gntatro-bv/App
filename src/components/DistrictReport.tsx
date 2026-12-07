import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { BreakLogEntry, MissedServiceKey } from "../types";
import { MISSED_SERVICES } from "../types";
import { todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { quartersOf } from "./ParentReport";

const ACCENT = "#4f46e5"; // indigo — magnitude bars / header
const GOOD = "#059669"; // emerald — improving
const OWED = "#e11d48"; // rose — minutes owed / missed

/** Contractual duty-free minutes per day. */
const FULL = { lunch: 30, plan: 60 };

function inRange(d: string, start: string, end: string) {
  return d >= start && d <= end;
}

/** "1,470 min (24.5 hr)" for big totals; plain minutes for small ones. */
function fmtMin(min: number): string {
  const base = `${min.toLocaleString()} min`;
  return min >= 120 ? `${base} (${(min / 60).toFixed(1)} hr)` : base;
}

/** Per-goal direction over a period. Count goals improve when they fall. */
function improving(
  type: string,
  points: number[],
): boolean | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (last === first) return false;
  return type === "count" ? last < first : last > first;
}

/**
 * A polished, district-facing quarterly report: class-wide progress,
 * service-delivery gaps (comp-ed minutes owed), and the teacher's
 * missed duty-free lunch/plan time. Print → Save as PDF.
 */
export function DistrictReport() {
  const students = usePlanStore((s) => s.students);
  const calendar = usePlanStore((s) => s.calendar);
  const staff = usePlanStore((s) => s.staff);
  const breakLog = usePlanStore((s) => s.breakLog);
  const classInfo = usePlanStore((s) => s.classInfo);
  const today = todayISO();

  const parts = [
    ...quartersOf(calendar.termStart, calendar.termEnd, calendar.quarterEnds),
    ...(calendar.esyStart && calendar.esyEnd
      ? [{ label: "ESY", start: calendar.esyStart, end: calendar.esyEnd }]
      : []),
  ];
  // The whole thing, after the parts it is made of. Owed minutes are
  // the number a district asks about at the END of a year, and adding
  // four quarters up by hand off four printouts is exactly the sum a
  // report should be doing for you — ESY included, since service owed
  // over the summer is still service owed.
  //
  // Its ends come from the parts rather than from termStart/termEnd:
  // ESY normally falls outside the term, and a year that stopped at
  // the term's end would quietly drop it.
  const whole =
    parts.length > 1
      ? {
          label: "Whole year",
          start: parts.reduce((a, p) => (p.start < a ? p.start : a), parts[0].start),
          end: parts.reduce((a, p) => (p.end > a ? p.end : a), parts[0].end),
        }
      : null;
  const quarters = whole ? [...parts, whole] : parts;
  const [qi, setQi] = useState(() => {
    // Open on the period containing today, which is never the whole
    // year: a teacher coming here in October wants October.
    const i = parts.findIndex((p) => today >= p.start && today <= p.end);
    return i >= 0 ? i : 0;
  });
  const q = quarters[Math.min(qi, quarters.length - 1)];
  const wholeYear = q.label === "Whole year";
  /** "this quarter" is wrong on a report covering all of them. */
  const span = wholeYear
    ? "this year"
    : q.label === "ESY"
      ? "this ESY session"
      : "this quarter";
  const teacherName = staff.find((s) => s.isTeacher)?.name ?? "";
  const roster = students.filter((s) => !s.archived);

  const agg = useMemo(() => {
    let dataPoints = 0;
    let goalsTracked = 0;
    let goalsImproving = 0;
    let trialC = 0;
    let trialA = 0;
    const perStudent = roster.map((st) => {
      let pts = 0;
      let goals = 0;
      let imp = 0;
      for (const g of st.goals) {
        const dates = Object.keys(st.data?.[g.id] ?? {})
          .filter((d) => inRange(d, q.start, q.end))
          .sort();
        if (dates.length === 0) continue;
        goals += 1;
        pts += dates.length;
        const vals = dates.map((d) => st.data![g.id][d]);
        if (improving(g.type, vals)) imp += 1;
        const tr = st.dataTrials?.[g.id] ?? {};
        for (const d of dates) {
          if (tr[d]) {
            trialC += tr[d].c;
            trialA += tr[d].a;
          }
        }
      }
      dataPoints += pts;
      goalsTracked += goals;
      goalsImproving += imp;
      return { st, pts, goals, imp };
    });

    // Missed services (comp-ed minutes owed) across the class.
    const svc: Record<MissedServiceKey, { min: number; count: number }> = {
      intr: { min: 0, count: 0 },
      genEd: { min: 0, count: 0 },
      para: { min: 0, count: 0 },
    };
    const svcByStudent = roster.map((st) => {
      const per: Record<MissedServiceKey, number> = { intr: 0, genEd: 0, para: 0 };
      let count = 0;
      // Counts and minutes only: the log's "what"/"why" notes are for the
      // teacher's own screen and deliberately never reach this report.
      for (const m of st.missedLog ?? []) {
        if (!inRange(m.date, q.start, q.end)) continue;
        per[m.service] += m.minutes;
        svc[m.service].min += m.minutes;
        svc[m.service].count += 1;
        count += 1;
      }
      return { st, per, count, total: per.intr + per.genEd + per.para };
    });
    const svcOwed = svc.intr.min + svc.genEd.min + svc.para.min;
    const svcSessions = svc.intr.count + svc.genEd.count + svc.para.count;

    // Duty-free lunch/plan.
    let lunchMissed = 0,
      lunchPartial = 0,
      planMissed = 0,
      planPartial = 0,
      breakOwed = 0;
    for (const d of Object.keys(breakLog)) {
      if (!inRange(d, q.start, q.end)) continue;
      const e: BreakLogEntry = breakLog[d];
      if (e.lunch === "missed") {
        lunchMissed++;
        breakOwed += FULL.lunch;
      } else if (e.lunch === "partial") {
        lunchPartial++;
        breakOwed += Math.max(0, FULL.lunch - (e.lunchMin ?? 0));
      }
      if (e.plan === "missed") {
        planMissed++;
        breakOwed += FULL.plan;
      } else if (e.plan === "partial") {
        planPartial++;
        breakOwed += Math.max(0, FULL.plan - (e.planMin ?? 0));
      }
    }

    return {
      dataPoints,
      goalsTracked,
      goalsImproving,
      trialC,
      trialA,
      perStudent,
      svc,
      svcByStudent,
      svcOwed,
      svcSessions,
      lunchMissed,
      lunchPartial,
      planMissed,
      planPartial,
      breakOwed,
    };
  }, [roster, q.start, q.end, breakLog]);

  const svcMax = Math.max(
    1,
    agg.svc.intr.min,
    agg.svc.genEd.min,
    agg.svc.para.min,
  );

  return (
    <div className="mx-auto max-w-3xl p-4 print:max-w-none print:p-0">
      <style>{`@media print {
        @page { size: letter portrait; margin: 0.5in; }
        .report-card { border: none !important; border-radius: 0 !important; }
        .report-band { border-radius: 0 !important; }
        /* Sections never split mid-way; a section that doesn't fit moves
           whole to the next page — the break is always between sections. */
        section { break-inside: avoid; }
        tr { break-inside: avoid; }
      }`}</style>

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
            {quarters.map((qq, i) => (
              <option key={i} value={i}>
                {qq.label}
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

      <div className="report-card overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* Title band */}
        <div
          className="report-band rounded-t-lg px-6 py-5 text-white"
          style={{ background: ACCENT }}
        >
          <div className="text-xs font-semibold uppercase tracking-widest opacity-80">
            {wholeYear ? "Annual Impact Report" : "Quarterly Impact Report"}
          </div>
          <h1 className="text-2xl font-bold leading-tight">
            INT-R Program{teacherName ? ` · ${teacherName}` : ""}
          </h1>
          <div className="mt-0.5 text-sm opacity-90">
            {q.label} · {formatDate(q.start)} – {formatDate(q.end)} · Generated{" "}
            {formatDate(today)}
          </div>
        </div>

        <div className="p-6">
          {/* KPI row */}
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Kpi label="Students served" value={roster.length} />
            <Kpi
              label="Data points collected"
              value={agg.dataPoints.toLocaleString()}
            />
            <Kpi
              label="Goals improving"
              value={`${agg.goalsImproving}/${agg.goalsTracked}`}
              tone={GOOD}
            />
            <Kpi
              label="Service sessions missed"
              value={agg.svcSessions.toLocaleString()}
              tone={agg.svcSessions > 0 ? OWED : undefined}
            />
            <Kpi
              label="Service min owed"
              value={agg.svcOwed.toLocaleString()}
              tone={agg.svcOwed > 0 ? OWED : undefined}
            />
            <Kpi
              label="Duty-free min missed"
              value={agg.breakOwed.toLocaleString()}
              tone={agg.breakOwed > 0 ? OWED : undefined}
            />
          </div>

          {/* Student progress */}
          <Section title={`Student progress ${span}`}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-1.5">Student</th>
                  <th className="py-1.5 text-center">Goals w/ data</th>
                  <th className="py-1.5 text-center">Data points</th>
                  <th className="py-1.5 text-center">Improving</th>
                </tr>
              </thead>
              <tbody>
                {agg.perStudent.map(({ st, pts, goals, imp }) => (
                  <tr key={st.id} className="border-b border-slate-100">
                    <td className="py-1.5 font-medium">{st.name}</td>
                    <td className="py-1.5 text-center tabular-nums">{goals}</td>
                    <td className="py-1.5 text-center tabular-nums">{pts}</td>
                    <td className="py-1.5 text-center tabular-nums">
                      {goals > 0 ? (
                        <span style={{ color: imp > 0 ? GOOD : undefined }}>
                          {imp}/{goals}
                          {imp > 0 ? " 📈" : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
                {agg.perStudent.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-3 text-center text-slate-400">
                      No students on the roster.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">
              {agg.dataPoints.toLocaleString()} data points logged across{" "}
              {agg.goalsTracked} actively-tracked goals {span}.
              {agg.trialA > 0
                ? ` Where individual trials were tallied, students answered ${agg.trialC} of ${agg.trialA} correctly.`
                : ""}
            </p>
          </Section>

          {/* Service delivery */}
          <Section title="Service delivery — minutes owed (make-up)">
            <div className="flex flex-col gap-2">
              {MISSED_SERVICES.map((s) => {
                const row = agg.svc[s.key];
                return (
                  <div key={s.key} className="flex items-center gap-2 text-sm">
                    <span className="w-28 shrink-0 font-medium">{s.label}</span>
                    <div className="h-4 flex-1 rounded bg-slate-100">
                      <div
                        className="h-4 rounded"
                        style={{
                          width: `${(row.min / svcMax) * 100}%`,
                          background: row.min > 0 ? OWED : "transparent",
                          minWidth: row.min > 0 ? 4 : 0,
                        }}
                      />
                    </div>
                    <span className="w-44 shrink-0 text-right tabular-nums text-slate-600">
                      {row.count} missed · {row.min.toLocaleString()} min
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-sm font-semibold" style={{ color: OWED }}>
              {fmtMin(agg.svcOwed)} of service owed to students {span}.
            </p>
          </Section>

          {/* Per-student make-up minutes */}
          <Section title="Minutes owed by student">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-1.5">Student</th>
                  <th className="py-1.5 text-right">Sessions missed</th>
                  {MISSED_SERVICES.map((sv) => (
                    <th key={sv.key} className="py-1.5 text-right">
                      {sv.label}
                    </th>
                  ))}
                  <th className="py-1.5 text-right">Total owed</th>
                </tr>
              </thead>
              <tbody>
                {agg.svcByStudent.map(({ st, per, count, total }) => (
                  <tr key={st.id} className="border-b border-slate-100">
                    <td className="py-1.5 font-medium">{st.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{count}</td>
                    {MISSED_SERVICES.map((sv) => (
                      <td
                        key={sv.key}
                        className="py-1.5 text-right tabular-nums text-slate-600"
                      >
                        {per[sv.key] > 0 ? `${per[sv.key].toLocaleString()} min` : "—"}
                      </td>
                    ))}
                    <td
                      className="py-1.5 text-right font-semibold tabular-nums"
                      style={{ color: total > 0 ? OWED : undefined }}
                    >
                      {total > 0 ? `${total.toLocaleString()} min` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          {/* Duty-free time + footer stay together so the closing note
              never lands alone on a page. */}
          <div style={{ breakInside: "avoid" }}>
          <Section title="Teacher duty-free time (contractual)">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Stat
                label="Lunches (30 min)"
                lines={[
                  `${agg.lunchMissed} missed`,
                  `${agg.lunchPartial} partial`,
                ]}
              />
              <Stat
                label="Plan periods (60 min)"
                lines={[
                  `${agg.planMissed} missed`,
                  `${agg.planPartial} partial`,
                ]}
              />
            </div>
            <p className="mt-2 text-sm font-semibold" style={{ color: OWED }}>
              {fmtMin(agg.breakOwed)} of duty-free time missed {span}
              (covering classroom needs).
            </p>
          </Section>

          <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
            Prepared from daily data collection in the INT-R classroom.
            Service and duty-free figures reflect documented gaps during{" "}
            {q.label.toLowerCase()}.
            {classInfo.trim() ? "" : ""}
          </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div
        className="text-2xl font-bold tabular-nums"
        style={{ color: tone ?? "#0f172a" }}
      >
        {value}
      </div>
      <div className="text-xs font-medium text-slate-600">{label}</div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6" style={{ breakInside: "avoid" }}>
      <h2 className="mb-2 border-b-2 pb-1 text-base font-bold" style={{ borderColor: ACCENT }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      {lines.map((l, i) => (
        <div key={i} className="tabular-nums text-slate-800">
          {l}
        </div>
      ))}
    </div>
  );
}
