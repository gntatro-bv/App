import { useEffect, useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { GoalDef, MissedServiceKey, Student, TherapyKey } from "../types";
import { MISSED_SERVICES, THERAPIES, therapyOf } from "../types";
import { absentMapAll, absentMapFromPlans } from "../lib/absences";
import { clockLabel, fmtWhen, schoolWeekOf, todayISO } from "../lib/days";
import { recentSamples, sortGoals } from "../lib/goalOrder";
import { rubricPoints, type RubricPoint } from "../lib/rubrics";
import { formatDate, sessionDays } from "../lib/scheduling";
import {
  asMinutes,
  elapsed,
  emptyRun,
  fmtClock,
  pctOnTask,
  remaining,
  switchTo,
  type OnTaskRun,
} from "../lib/onTask";
import { uid } from "../lib/defaults";
import {
  MIRROR_NAME,
  insertEntries,
  isSealed,
} from "../lib/sync";
import { usePlanStore as store } from "../state/usePlanStore";
import { SyncPanel } from "./SyncPanel";
import { MissedServicesBatch } from "./MissedServicesBatch";
import { GoalOrderSetting } from "./GoalOrderSetting";
import { NoteBadge } from "./NoteBadge";

const LINE = "#2563eb";
/** Rubric marks are their own colour AND their own shape — a diamond,
 * never a dot — because the one thing the chart must not do is let a
 * staff opinion read as a score somebody measured. */
const RUBRIC = "#0369a1";

/**
 * IEP goal data tracker — the app version of the spreadsheet: one tab
 * per student, goals as columns, one row per school day, with a trend
 * summary per goal.
 */
export function DataDashboard() {
  const students = usePlanStore((s) => s.students);
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const student = students.find((s) => s.id === studentId);

  return (
    <div className="mx-auto max-w-6xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="#/"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Home
          </a>
          <h1 className="text-xl font-bold">Data Tracker</h1>
        </div>
        <div className="flex items-center gap-2">
          {student && (
            <a
              href={`#/report/${student.id}`}
              className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              👪 Parent report
            </a>
          )}
          <a
            href="#/reports"
            data-nav-all-reports
            className="rounded bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-800"
          >
            👪 All parent reports
          </a>
          <a
            href="#/rubrics"
            data-nav-rubrics
            className="rounded bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800"
          >
            ▦ Rubrics
          </a>
          <a
            href="#/assessed"
            data-nav-assessed
            className="rounded bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-800"
          >
            📊 How often assessed
          </a>
          <a
            href="#/district-report"
            className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
          >
            🏛 District report
          </a>
          <a
            href="#/students"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Edit goals
          </a>
        </div>
      </header>

      <SyncPanel />

      <ParaActivity />

      <MissedServicesBatch />

      <GoalOrderSetting />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {students.map((st) => (
          <button
            key={st.id}
            data-student-tab={st.id}
            onClick={() => setStudentId(st.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
              st.id === studentId
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {st.name}
          </button>
        ))}
      </div>

      {student && <StudentData student={student} />}
    </div>
  );
}

/**
 * Teacher-only tally: how many scores each para has logged (across all
 * students and dates). Counts para-attributed data points — the teacher's
 * own entries clear attribution, so they're excluded automatically.
 */
function ParaActivity() {
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const st of students) {
      const by = st.dataBy ?? {};
      for (const goalId in by) {
        for (const date in by[goalId]) {
          const who = by[goalId][date];
          if (who) m[who] = (m[who] ?? 0) + 1;
        }
      }
    }
    return m;
  }, [students]);

  const paras = staff.filter((s) => !s.isTeacher);
  const known = new Set(paras.map((p) => p.name));
  const former = Object.keys(counts)
    .filter((n) => !known.has(n))
    .sort();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <details className="mb-4 rounded-lg border border-slate-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold">
        👤 Para activity{" "}
        <span className="ml-1 font-normal text-slate-500">
          — scores logged per para ({total})
        </span>
      </summary>
      <div className="border-t border-slate-100 px-4 py-3">
        <div className="flex flex-col gap-1.5">
          {paras.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-2 text-sm"
            >
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ background: p.color }}
              />
              <span className="flex-1 text-slate-700">{p.name}</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {counts[p.name] ?? 0}
              </span>
            </div>
          ))}
          {former.map((n) => (
            <div key={n} className="flex items-center gap-2 text-sm text-slate-400">
              <span className="inline-block h-3 w-3 rounded-full bg-slate-200" />
              <span className="flex-1">{n} (former)</span>
              <span className="font-semibold tabular-nums">{counts[n]}</span>
            </div>
          ))}
          {total === 0 && (
            <p className="text-sm text-slate-500">
              No para-entered scores yet — counts appear here as paras log
              scores and you pull them in.
            </p>
          )}
        </div>
      </div>
    </details>
  );
}

/** Mirror a teacher-entered score into the sync table (best effort) so
 * para screens can mark that goal as already done today. */
function mirrorEntry(
  studentId: string,
  goalId: string,
  date: string,
  value: number,
  trials?: { c: number; a: number },
) {
  const { syncConfig, syncPaused } = store.getState();
  if (!isSealed(syncConfig) || syncPaused) return;
  insertEntries(syncConfig, [
    {
      room_id: syncConfig.roomId,
      student_id: studentId,
      goal_id: goalId,
      date,
      value,
      para_name: MIRROR_NAME,
      ...(trials ? { correct: trials.c, attempts: trials.a } : {}),
    },
  ]).catch(() => {});
}

/**
 * Per-kid missed-services log. Each row is one occasion: the date and
 * clock time it happened, which service was lost, the minutes owed, and
 * two notes — what was missed and why.
 *
 * A list rather than one slot per date+service, because losing INT-R at
 * 9:15 and again after lunch is two different things to make up, with
 * two different reasons. The minutes still drive the running "owed"
 * totals and the District Report; the notes stay on this screen.
 */
function MissedServices({ student, today }: { student: Student; today: string }) {
  const addMissed = usePlanStore((s) => s.addMissedService);
  const updateMissed = usePlanStore((s) => s.updateMissedService);
  const removeMissed = usePlanStore((s) => s.removeMissedService);

  const blank = {
    date: today,
    time: "",
    service: MISSED_SERVICES[0].key,
    minutes: "",
    what: "",
    why: "",
  };
  const [draft, setDraft] = useState<{
    date: string;
    time: string;
    service: MissedServiceKey;
    minutes: string;
    what: string;
    why: string;
  }>(blank);
  /** id of the row being edited inline, if any. */
  const [editing, setEditing] = useState<string | null>(null);

  const log = student.missedLog ?? [];
  // Newest first, and within a date the latest time first — the row you
  // just logged should be the one at the top.
  const rows = [...log].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
  );

  const labelOf = (k: MissedServiceKey) =>
    MISSED_SERVICES.find((s) => s.key === k)?.label ?? k;
  const totals = MISSED_SERVICES.map((s) => {
    const mine = log.filter((m) => m.service === s.key);
    return {
      ...s,
      count: mine.length,
      mins: mine.reduce((a, m) => a + m.minutes, 0),
    };
  });
  const grand = totals.reduce((a, t) => a + t.mins, 0);

  const add = () => {
    addMissed(student.id, {
      date: draft.date || today,
      time: draft.time || undefined,
      service: draft.service,
      minutes: Math.max(0, Number(draft.minutes) || 0),
      what: draft.what.trim() || undefined,
      why: draft.why.trim() || undefined,
    });
    // Keep the date and service — logging three misses from one morning
    // shouldn't mean re-picking them each time.
    setDraft({ ...blank, date: draft.date, service: draft.service });
  };

  const field = "rounded border border-slate-300 px-2 py-1 text-sm";

  return (
    <section className="mb-4 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
      <h2 className="mb-2 text-sm font-bold text-slate-800">
        ⛔ {student.name}'s missed services
      </h2>

      <div className="mb-2 flex flex-wrap gap-2">
        {totals.map((t) => (
          <span
            key={t.key}
            className={`rounded px-2 py-1 text-xs font-semibold ${
              t.mins > 0
                ? "bg-rose-100 text-rose-800"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {t.label}: {t.count}× · {t.mins} min
          </span>
        ))}
        <span className="rounded bg-slate-800 px-2 py-1 text-xs font-bold text-white tabular-nums">
          {grand} min owed
        </span>
      </div>

      <div className="mb-3 rounded border border-rose-200 bg-white p-2">
        <div className="mb-1.5 flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-[11px] text-slate-500">
            Date
            <input
              type="date"
              data-missed="date"
              value={draft.date}
              onChange={(e) =>
                setDraft({ ...draft, date: e.target.value || today })
              }
              className={field}
            />
          </label>
          <label className="flex flex-col text-[11px] text-slate-500">
            Time
            <input
              type="time"
              data-missed="time"
              value={draft.time}
              onChange={(e) => setDraft({ ...draft, time: e.target.value })}
              className={field}
            />
          </label>
          <label className="flex flex-col text-[11px] text-slate-500">
            Service
            <select
              data-missed="service"
              value={draft.service}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  service: e.target.value as MissedServiceKey,
                })
              }
              className={field}
            >
              {MISSED_SERVICES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-[11px] text-slate-500">
            Minutes
            <input
              type="number"
              min={0}
              data-missed="minutes"
              value={draft.minutes}
              onChange={(e) => setDraft({ ...draft, minutes: e.target.value })}
              placeholder="min"
              className={`${field} w-20 tabular-nums`}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-[14rem] flex-1 flex-col text-[11px] text-slate-500">
            What was missed
            <input
              type="text"
              data-missed="what"
              value={draft.what}
              onChange={(e) => setDraft({ ...draft, what: e.target.value })}
              placeholder="small-group phonics"
              className={field}
            />
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col text-[11px] text-slate-500">
            Why
            <input
              type="text"
              data-missed="why"
              value={draft.why}
              onChange={(e) => setDraft({ ...draft, why: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
              }}
              placeholder="para out, no coverage"
              className={field}
            />
          </label>
          <button
            onClick={add}
            data-missed="add"
            className="self-end rounded bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
          >
            + Log missed
          </button>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          These notes stay here — the District and parent reports show
          only the counts and minutes.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-slate-500">
          No missed services logged. Fill the row above — a past date works
          too, and the same service can be logged more than once a day.
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          {rows.map((m) => (
            <div
              key={m.id}
              data-missed-row={m.id}
              className="rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium tabular-nums text-slate-600">
                  {formatDate(m.date)}
                </span>
                {m.time && (
                  <span className="tabular-nums text-slate-500">
                    {clockLabel(m.time)}
                  </span>
                )}
                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-800">
                  {labelOf(m.service)}
                </span>
                <span className="tabular-nums text-slate-600">
                  {m.minutes} min
                </span>
                <button
                  onClick={() => setEditing(editing === m.id ? null : m.id)}
                  title="Edit the notes"
                  className="ml-auto rounded px-1 text-xs text-slate-500 hover:bg-slate-100"
                >
                  {editing === m.id ? "Done" : "✎"}
                </button>
                <button
                  onClick={() => removeMissed(student.id, m.id)}
                  title="Remove"
                  className="rounded px-1 text-rose-600 hover:bg-rose-50"
                >
                  ✕
                </button>
              </div>
              {editing === m.id ? (
                <div className="mt-1 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={m.what ?? ""}
                    onChange={(e) =>
                      updateMissed(student.id, m.id, { what: e.target.value })
                    }
                    placeholder="what was missed"
                    className={`${field} min-w-[12rem] flex-1`}
                  />
                  <input
                    type="text"
                    value={m.why ?? ""}
                    onChange={(e) =>
                      updateMissed(student.id, m.id, { why: e.target.value })
                    }
                    placeholder="why"
                    className={`${field} min-w-[12rem] flex-1`}
                  />
                </div>
              ) : (
                (m.what || m.why) && (
                  <div className="mt-0.5 text-xs leading-snug text-slate-600">
                    {m.what && <span>{m.what}</span>}
                    {m.what && m.why && (
                      <span className="text-slate-300"> — </span>
                    )}
                    {m.why && <span className="italic">{m.why}</span>}
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** All enabled therapy routines (PT/OT/Speech) for the selected student. */
function PtPanel({ student, today }: { student: Student; today: string }) {
  return (
    <>
      {THERAPIES.map(({ key, label, icon }) => (
        <RoutinePanel
          key={key}
          student={student}
          today={today}
          therapy={key}
          label={label}
          icon={icon}
        />
      ))}
    </>
  );
}

/**
 * One therapy routine for the selected student: teacher check-off (mirrors
 * to para screens), times done this school week vs the prescribed target,
 * and when/by whom it was last done.
 */
function RoutinePanel({
  student,
  today,
  therapy,
  label,
  icon,
}: {
  student: Student;
  today: string;
  therapy: TherapyKey;
  label: string;
  icon: string;
}) {
  const setRoutineDone = usePlanStore((s) => s.setRoutineDone);
  const clearRoutineDone = usePlanStore((s) => s.clearRoutineDone);
  const staff = usePlanStore((s) => s.staff);
  const teacherName = staff.find((s) => s.isTeacher)?.name ?? "Teacher";
  const week = schoolWeekOf(today);
  const { enabled, items = [], log: logMap } = therapyOf(student, therapy);
  if (!enabled || items.length === 0) return null;

  return (
    <section className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
      <h2 className="mb-2 text-sm font-bold text-slate-800">
        {icon} {student.name}'s {label} — this week
      </h2>
      <div className="flex flex-col gap-1.5">
        {items.map((p) => {
          const log = logMap?.[p.id] ?? {};
          const doneToday = !!log[today];
          const weekCount = week.filter((d) => log[d]).length;
          const doneDates = Object.keys(log).sort();
          const lastDate = doneDates[doneDates.length - 1];
          const last = lastDate ? log[lastDate] : undefined;
          const met = p.weeklyTarget != null && weekCount >= p.weeklyTarget;
          return (
            <div
              key={p.id}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={doneToday}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setRoutineDone(student.id, therapy, p.id, today, teacherName);
                      mirrorEntry(student.id, `${therapy}:${p.id}`, today, 1);
                    } else {
                      clearRoutineDone(student.id, therapy, p.id, today);
                    }
                  }}
                  title={
                    doneToday
                      ? "Un-check (para screens that already synced keep it done for today)"
                      : "Mark done today — removes it from the para screens"
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                <span className="truncate font-medium">{p.label}</span>
              </label>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                  met
                    ? "bg-emerald-600 text-white"
                    : weekCount > 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {p.weeklyTarget != null
                  ? `${weekCount}/${p.weeklyTarget} this wk`
                  : `${weekCount}× this wk`}
              </span>
              <span className="w-48 shrink-0 text-right text-xs text-slate-500">
                {last ? (
                  <>
                    Last: {last.at ? fmtWhen(last.at) : formatDate(lastDate!)} ·{" "}
                    {last.by}
                  </>
                ) : (
                  "Not done yet"
                )}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Today's absence, set right here. The board and para phones black an
 * absent child out; a change goes up on its own a few seconds later
 * (see `syncLine` in usePushRoom). A child marked out on this week's
 * plan is shown as absent and the switch is left alone, since the plan
 * is where that was decided.
 */
function AbsentToday({
  student,
  today,
  onPlan,
}: {
  student: Student;
  today: string;
  onPlan: boolean;
}) {
  const marked = usePlanStore(
    (s) => !!s.absentByDate[today]?.includes(student.id),
  );
  const setAbsent = usePlanStore((s) => s.setAbsent);
  const out = marked || onPlan;
  return (
    <label
      data-absent-today={student.id}
      className={`mb-3 flex flex-wrap items-center gap-2 rounded border px-3 py-2 text-sm ${
        out
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : "border-slate-200 bg-white text-slate-700"
      }`}
    >
      <input
        type="checkbox"
        checked={out}
        disabled={onPlan}
        onChange={(e) => setAbsent(today, student.id, e.target.checked)}
        className="h-4 w-4 accent-amber-600"
      />
      <span className="font-medium">🚌 {student.name} is absent today</span>
      <span className="text-xs text-slate-500">
        {onPlan
          ? "Marked on this week's plan — change it there."
          : "The board and para phones show them as out."}
      </span>
    </label>
  );
}

function StudentData({ student }: { student: Student }) {
  const calendar = usePlanStore((s) => s.calendar);
  const setGoalValue = usePlanStore((s) => s.setGoalValue);
  const setGoalNote = usePlanStore((s) => s.setGoalNote);
  const plans = usePlanStore((s) => s.plans);
  const absentByDate = usePlanStore((s) => s.absentByDate);
  const today = todayISO();
  const rounds = usePlanStore((st) => st.rubricRounds);
  const rubricAnswers = usePlanStore((st) => st.rubricResponses);

  /** dateISO → absent student ids: the weekly plans' absence chips and
   * the absent-today switch together. */
  const absentMap = useMemo(
    () => absentMapAll(plans, absentByDate),
    [plans, absentByDate],
  );
  const onPlan = !!absentMapFromPlans(plans)[today]?.includes(student.id);

  // School days up to today (newest first), and always today itself so
  // the grid is never empty — e.g. before the term starts, or on a
  // non-school day you still assessed.
  const dates = useMemo(() => {
    const set = new Set(sessionDays(calendar).filter((d) => d <= today));
    set.add(today);
    return [...set].sort().reverse();
  }, [calendar, today]);

  if (student.goals.length === 0) {
    return (
      <>
        <AbsentToday student={student} today={today} onPlan={onPlan} />
        <PtPanel student={student} today={today} />
        <MissedServices student={student} today={today} />
        <p className="rounded border border-slate-200 bg-white p-6 text-center text-slate-500">
          {student.name} has no IEP goals yet — add them on the{" "}
          <a href="#/students" className="text-indigo-600 underline">
            Students
          </a>{" "}
          page and they'll appear here as columns.
        </p>
      </>
    );
  }

  return (
    <>
      <AbsentToday student={student} today={today} onPlan={onPlan} />

      <TodayEntry student={student} today={today} />

      {student.onTaskEnabled && (
        <OnTaskPanel student={student} today={today} />
      )}

      <PtPanel student={student} today={today} />

      <MissedServices student={student} today={today} />

      <RecentNotes student={student} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {student.goals.map((g) => (
          <GoalSummary
            key={g.id}
            goal={g}
            data={student.data?.[g.id] ?? {}}
            rubric={rubricPoints(rounds, rubricAnswers, student, g, today)}
          />
        ))}
      </div>

      <div className="max-h-[520px] overflow-auto rounded border border-slate-300 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-800 text-white">
              <th className="border border-slate-700 p-2 text-left">Date</th>
              {student.goals.map((g) => (
                <th key={g.id} className="border border-slate-700 p-2">
                  {g.label}
                  <div className="text-[10px] font-normal text-slate-300">
                    {g.type === "percent"
                      ? "%"
                      : g.type === "count"
                        ? `⏱ ${g.windowMin ?? 10} min`
                        : `0–${g.max}`}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => (
              <tr key={date} className={date === today ? "bg-indigo-50" : ""}>
                <td className="whitespace-nowrap border border-slate-200 p-1.5 font-medium tabular-nums">
                  {formatDate(date)}
                  {date === today && (
                    <span className="ml-1.5 rounded bg-indigo-600 px-1 text-[10px] font-bold text-white">
                      Today
                    </span>
                  )}
                </td>
                {student.goals.map((g) => (
                  <ValueCell
                    key={g.id}
                    goal={g}
                    value={student.data?.[g.id]?.[date]}
                    by={student.dataBy?.[g.id]?.[date]}
                    trials={student.dataTrials?.[g.id]?.[date]}
                    note={student.dataNotes?.[g.id]?.[date]}
                    absent={absentMap[date]?.includes(student.id)}
                    onCommit={(v) => {
                      setGoalValue(student.id, g.id, date, v);
                      if (v !== null) mirrorEntry(student.id, g.id, date, v);
                    }}
                    onNote={(t) => setGoalNote(student.id, g.id, date, t)}
                    dateLabel={formatDate(date)}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Today plus each school day from your calendar, newest first. Type a
        value and tab away to save; clear the box to remove the point. (If
        the term hasn't started yet, only today shows.)
      </p>
    </>
  );
}

/**
 * The on-task timer: a chess clock for one child, on one activity.
 *
 * Two big buttons and only one of them runs. Tapping "Off task" hands
 * the time over the way a chess clock hands over the move, Pause stops
 * both, and 📣 counts a prompt as it happens. It is its own record
 * rather than a goal: a percentage of a ten-minute window is not the
 * same kind of number as a percentage of trials, and pretending it is
 * would put it on a parent report under a criterion nobody wrote.
 *
 * The buttons are the size they are on purpose. This is used while
 * watching a child, not while looking at the screen, and a target you
 * have to aim at is a target that gets missed on the tap that mattered.
 */
function OnTaskPanel({ student, today }: { student: Student; today: string }) {
  const addOnTaskSession = usePlanStore((s) => s.addOnTaskSession);
  const removeOnTaskSession = usePlanStore((s) => s.removeOnTaskSession);
  const [run, setRun] = useState<OnTaskRun>(emptyRun);
  const [prompts, setPrompts] = useState(0);
  const [activity, setActivity] = useState("");
  const [note, setNote] = useState("");
  /** Minutes in the box; "" is the open-ended run. */
  const [windowMin, setWindowMin] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [rang, setRang] = useState(false);

  const started = run.running !== null || run.on > 0 || run.off > 0;
  const targetSec = windowMin.trim() ? Math.max(1, Number(windowMin) || 0) * 60 : null;
  const live = elapsed(run, now);
  const left = remaining(run, targetSec, now);
  const pct = pctOnTask(live.on, live.off);

  // Half-second ticks while something runs. The reading is always now
  // minus the start, so a throttled tab loses nothing but smoothness.
  useEffect(() => {
    if (run.running === null) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [run.running]);

  // A set window stops itself and says so out loud, because the whole
  // point of setting one is that you are watching the child.
  useEffect(() => {
    if (left !== 0 || !started || rang) return;
    setRun((r) => switchTo(r, null, Date.now()));
    setRang(true);
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {
      /* a browser that will not make a sound still stops the clock */
    }
  }, [left, started, rang]);

  const hand = (side: "on" | "off" | null) => {
    const t = Date.now();
    setRun((r) => switchTo(r, side, t));
    setNow(t);
  };

  const reset = () => {
    setRun(emptyRun());
    setPrompts(0);
    setActivity("");
    setNote("");
    setRang(false);
  };

  const finish = () => {
    const end = switchTo(run, null, Date.now());
    if (end.on + end.off <= 0) return reset();
    addOnTaskSession(student.id, {
      id: uid(),
      date: today,
      at: new Date().toISOString(),
      on: end.on,
      off: end.off,
      prompts,
      ...(targetSec ? { target: targetSec } : {}),
      ...(activity.trim() ? { activity: activity.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    reset();
  };

  const sessions = [...(student.onTask ?? [])].reverse();

  return (
    <section
      data-ontask-panel
      className="mb-4 rounded-lg border border-teal-200 bg-teal-50/50 p-3"
    >
      <h2 className="mb-2 text-sm font-bold text-slate-800">
        ⏱ Time on task — {student.name}
      </h2>

      {/* What was set before it starts; what it is measuring after. */}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <input
          data-ontask-activity
          value={activity}
          onChange={(e) => setActivity(e.target.value)}
          placeholder="What they were doing (optional)"
          className="w-52 rounded border border-slate-300 px-2 py-1.5"
        />
        <label className="flex items-center gap-1 font-medium text-slate-700">
          Run for
          <input
            data-ontask-minutes
            type="number"
            min={1}
            value={windowMin}
            disabled={started}
            onChange={(e) => setWindowMin(e.target.value)}
            placeholder="—"
            className="w-16 rounded border border-slate-300 px-1 py-1.5 text-right tabular-nums disabled:bg-slate-100"
          />
          min
        </label>
        <span className="text-slate-500">
          {/* An empty box is the open-ended run, and says so rather than
              leaving the teacher to find out by pressing something. */}
          {targetSec
            ? "it stops itself and beeps"
            : "leave empty to run until you stop it"}
        </span>
      </div>

      {/* The two clocks. Whichever is running is the lit one. */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["on", "On task", "emerald"],
            ["off", "Off task", "amber"],
          ] as const
        ).map(([side, label, tone]) => {
          const hot = run.running === side;
          return (
            <button
              key={side}
              data-ontask-side={side}
              onClick={() => hand(side)}
              className={`rounded-lg border-2 p-3 text-center transition ${
                hot
                  ? tone === "emerald"
                    ? "border-emerald-600 bg-emerald-500 text-white shadow-lg"
                    : "border-amber-600 bg-amber-500 text-white shadow-lg"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="block text-xs font-semibold uppercase tracking-wide">
                {label}
              </span>
              <span
                data-ontask-clock={side}
                className="block text-3xl font-bold tabular-nums"
              >
                {fmtClock(side === "on" ? live.on : live.off)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          data-ontask-pause
          onClick={() => hand(null)}
          disabled={run.running === null}
          className={`rounded border px-3 py-2 text-sm font-medium ${
            run.running === null
              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
              : "border-slate-400 bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          ⏸ Pause
        </button>
        <button
          data-ontask-prompt
          onClick={() => setPrompts((n) => n + 1)}
          className="rounded border-2 border-indigo-400 bg-white px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
        >
          📣 Prompt <span data-ontask-prompts className="tabular-nums">{prompts}</span>
        </button>
        {prompts > 0 && (
          <button
            data-ontask-unprompt
            onClick={() => setPrompts((n) => Math.max(0, n - 1))}
            title="One too many"
            className="rounded border border-slate-300 bg-white px-2 py-2 text-xs text-slate-600 hover:bg-slate-100"
          >
            ↶
          </button>
        )}

        <span className="ml-auto flex items-center gap-3 text-sm">
          {left !== null && (
            <span data-ontask-left className="font-semibold tabular-nums text-slate-700">
              {left === 0 ? "time" : `${fmtClock(left)} left`}
            </span>
          )}
          <span data-ontask-pct className="text-base font-bold text-teal-800">
            {pct === null ? "—" : `${pct}% on task`}
          </span>
        </span>
      </div>

      {started && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            data-ontask-note
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            className="w-64 rounded border border-slate-300 px-2 py-1.5 text-xs"
          />
          <button
            data-ontask-save
            onClick={finish}
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
          >
            Save this observation
          </button>
          <button
            data-ontask-discard
            onClick={() => {
              if (confirm("Throw this observation away?")) reset();
            }}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Discard
          </button>
        </div>
      )}

      {sessions.length > 0 && (
        <div className="mt-3 border-t border-teal-200 pt-2">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Earlier observations
          </div>
          <div className="flex flex-col gap-1">
            {sessions.slice(0, 8).map((o) => (
              <div
                key={o.id}
                data-ontask-row={o.id}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <span className="font-semibold tabular-nums text-teal-800">
                  {pctOnTask(o.on, o.off) ?? 0}%
                </span>
                <span className="font-medium">{formatDate(o.date)}</span>
                {o.activity && <span className="text-slate-600">{o.activity}</span>}
                <span className="text-slate-500 tabular-nums">
                  {asMinutes(o.on)} on · {asMinutes(o.off)} off
                  {o.prompts > 0 ? ` · ${o.prompts} prompt${o.prompts === 1 ? "" : "s"}` : ""}
                </span>
                {o.note && <span className="italic text-slate-500">“{o.note}”</span>}
                <button
                  data-ontask-remove={o.id}
                  onClick={() => {
                    if (confirm(`Remove this observation from ${formatDate(o.date)}?`))
                      removeOnTaskSession(student.id, o.id);
                  }}
                  className="ml-auto px-1 font-bold text-rose-500 hover:text-rose-700"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          {sessions.length > 8 && (
            <p className="mt-1 text-[11px] text-slate-500">
              Showing the last 8 of {sessions.length}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Focused "enter today's scores" panel for the selected student — the
 * teacher-side mirror of the para screen. Goals not yet scored today
 * show an input; goals already scored (by teacher or para) drop into a
 * done list so nobody double-enters. Saving here mirrors to the sync
 * table, which removes the goal as an option on the para side.
 */
function TodayEntry({ student, today }: { student: Student; today: string }) {
  const setGoalValue = usePlanStore((s) => s.setGoalValue);
  const setGoalNote = usePlanStore((s) => s.setGoalNote);
  /** goalId → the note being typed beside today's score. */
  const [notes, setNotes] = useState<Record<string, string>>({});

  const goalOrder = usePlanStore((s) => s.goalOrder);
  // Same ordering the para page offers, as an independent setting.
  const ordered = sortGoals(student.goals, goalOrder, (g) => {
    const dates = Object.keys(student.data?.[g.id] ?? {}).sort();
    return {
      last: dates.length ? dates[dates.length - 1] : "",
      samples: recentSamples(student.data?.[g.id], today),
    };
  });

  const todo = ordered.filter(
    (g) => student.data?.[g.id]?.[today] === undefined,
  );
  const done = ordered.filter(
    (g) => student.data?.[g.id]?.[today] !== undefined,
  );

  const save = (
    goalId: string,
    value: number,
    trials?: { c: number; a: number },
  ) => {
    setGoalValue(student.id, goalId, today, value, trials);
    // The note is written after the score, because setGoalValue clears
    // the date's note when the point is cleared and would otherwise
    // race with it.
    const note = notes[goalId];
    if (note?.trim()) setGoalNote(student.id, goalId, today, note);
    setNotes((n) => {
      const { [goalId]: _gone, ...rest } = n;
      return rest;
    });
    // The note is deliberately NOT mirrored. The mirror exists to tell
    // the para screens a goal is already scored; the teacher's own
    // notes stay on the teacher's side, like the "why" on a missed
    // service.
    mirrorEntry(student.id, goalId, today, value, trials);
  };

  return (
    <section className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
      <h2 className="mb-2 text-sm font-bold text-slate-800">
        ✎ Enter {student.name}'s scores — {formatDate(today)}
      </h2>

      {todo.length === 0 ? (
        <p className="text-sm text-emerald-800">
          All goals have a score today. 🎉
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {todo.map((g) =>
            g.type === "count" ? (
              <TimedCountInput
                key={g.id}
                goal={g}
                onSave={(v) => save(g.id, v)}
                note={notes[g.id] ?? ""}
                onNote={(t) => setNotes({ ...notes, [g.id]: t })}
              />
            ) : (
              <TodayInput
                key={g.id}
                goal={g}
                onSave={(v, trials) => save(g.id, v, trials)}
                note={notes[g.id] ?? ""}
                onNote={(t) => setNotes({ ...notes, [g.id]: t })}
              />
            ),
          )}
        </div>
      )}

      {done.length > 0 && (
        <div className="mt-3 border-t border-indigo-200 pt-2">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            ✓ Already scored today
          </div>
          <div className="flex flex-col gap-1">
            {done.map((g) => {
              const v = student.data?.[g.id]?.[today];
              const by = student.dataBy?.[g.id]?.[today];
              const tr = student.dataTrials?.[g.id]?.[today];
              const note = student.dataNotes?.[g.id]?.[today];
              const unit = g.type === "percent" ? "%" : "";
              return (
                <div
                  key={g.id}
                  className="flex items-baseline justify-between gap-2 text-sm"
                >
                  <span className="min-w-0 truncate text-slate-700">
                    {g.label}
                  </span>
                  <span className="shrink-0 font-semibold text-emerald-800 tabular-nums">
                    {v}
                    {unit}
                    {tr ? ` (${tr.c}/${tr.a})` : ""}
                    {by ? (
                      <span className="font-normal text-slate-500"> · {by}</span>
                    ) : null}
                    {" "}
                    <NoteBadge
                      note={note ?? ""}
                      context={`${g.label} · ${formatDate(today)}${by ? ` — ${by}` : ""}`}
                      onSave={(t) => setGoalNote(student.id, g.id, today, t)}
                      className={note ? "text-sm" : "text-sm opacity-30 hover:opacity-100"}
                    />
                    <button
                      onClick={() => setGoalValue(student.id, g.id, today, null)}
                      title="Clear (lets it be scored again)"
                      className="ml-2 rounded px-1 text-xs font-normal text-rose-600 hover:bg-rose-50"
                    >
                      ✕
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

/** The latest para notes for this student, newest first, so context
 * ("refused twice, then 4/5") doesn't get lost in the grid. */
function RecentNotes({ student }: { student: Student }) {
  const notes: { date: string; goal: string; text: string; by?: string }[] = [];
  for (const g of student.goals) {
    const perDate = student.dataNotes?.[g.id] ?? {};
    for (const date in perDate) {
      notes.push({
        date,
        goal: g.label,
        text: perDate[date],
        by: student.dataBy?.[g.id]?.[date],
      });
    }
  }
  notes.sort((x, y) => (x.date < y.date ? 1 : -1));
  if (notes.length === 0) return null;
  return (
    <section className="mb-4 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
      <h2 className="mb-1.5 text-sm font-bold text-slate-800">
        📝 Notes from paras
      </h2>
      <div className="flex flex-col gap-1">
        {notes.slice(0, 5).map((n, i) => (
          <div key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="shrink-0 text-xs tabular-nums text-slate-500">
              {formatDate(n.date)}
            </span>
            <span className="shrink-0 text-xs font-semibold text-slate-600">
              {n.goal}
            </span>
            <span className="min-w-0 text-slate-800">“{n.text}”</span>
            {n.by && (
              <span className="shrink-0 text-xs text-slate-500">— {n.by}</span>
            )}
          </div>
        ))}
        {notes.length > 5 && (
          <p className="text-xs text-slate-500">
            Older notes stay on their day in the grid (hover the 📝).
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Teacher-run timed count ("prompts in 10 minutes"): Start runs a
 * countdown (timestamps, so tab-switching can't drift it), + tallies a
 * prompt, and when time's up it chimes and offers the total to save.
 */
function TimedCountInput({
  goal,
  onSave,
  note,
  onNote,
}: {
  goal: GoalDef;
  onSave: (value: number) => void;
  note: string;
  onNote: (text: string) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const windowMin = goal.windowMin ?? 10;
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (endsAt === null) return;
    const timer = setInterval(() => {
      setTick((n) => n + 1);
      if (Date.now() >= endsAt) {
        setEndsAt(null);
        setFinished(true);
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.value = 880;
          gain.gain.value = 0.25;
          osc.start();
          osc.stop(ctx.currentTime + 0.7);
        } catch {
          /* muted device — the red chip still shows */
        }
        navigator.vibrate?.(500);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const running = endsAt !== null;
  const remaining = running ? Math.max(0, endsAt - Date.now()) : 0;
  const mm = Math.floor(remaining / 60_000);
  const ss = Math.floor((remaining % 60_000) / 1000);

  return (
    <div className="rounded border border-slate-200 bg-white p-2">
      <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 text-sm font-medium">
        {goal.label}
        <span className="ml-1.5 whitespace-nowrap text-xs font-normal text-slate-500">
          ⏱ {windowMin} min · count prompts
        </span>
      </span>
      {!running && !finished && (
        <button
          type="button"
          onClick={() => {
            setCount(0);
            setEndsAt(Date.now() + windowMin * 60_000);
          }}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-700"
        >
          ▶ Start {windowMin}:00
        </button>
      )}
      {running && (
        <>
          <span
            className={`w-14 text-center font-mono text-lg font-bold tabular-nums ${
              remaining < 10_000 ? "text-rose-600" : "text-slate-700"
            }`}
          >
            {mm}:{String(ss).padStart(2, "0")}
          </span>
          <button
            type="button"
            onClick={() => setCount(count + 1)}
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 active:bg-amber-100"
          >
            + Prompt
          </button>
          <button
            type="button"
            title="Undo last prompt"
            disabled={count === 0}
            onClick={() => setCount(Math.max(0, count - 1))}
            className="h-9 w-8 rounded-lg border border-slate-300 bg-white text-sm text-slate-600 active:bg-slate-100 disabled:opacity-30"
          >
            ↩
          </button>
          <span className="text-sm font-semibold tabular-nums">
            {count} so far
          </span>
          <button
            type="button"
            title="Cancel this timing — nothing saves"
            onClick={() => {
              setEndsAt(null);
              setCount(0);
            }}
            className="px-1 text-xs text-rose-600 hover:bg-rose-50"
          >
            ✕
          </button>
        </>
      )}
      {finished && (
        <>
          <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
            ⏰ time's up
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {count} prompt{count === 1 ? "" : "s"} in {windowMin} min
          </span>
          <button
            type="button"
            onClick={() => {
              onSave(count);
              setFinished(false);
              setCount(0);
            }}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700"
          >
            ✓ Save
          </button>
          <button
            type="button"
            title="Discard this timing"
            onClick={() => {
              setFinished(false);
              setCount(0);
            }}
            className="px-1 text-xs text-rose-600 hover:bg-rose-50"
          >
            ✕
          </button>
        </>
      )}
      </div>
      <NoteLine
        note={note}
        onNote={onNote}
        open={noteOpen}
        onToggle={() => setNoteOpen(true)}
      />
    </div>
  );
}


/**
 * The note that rides along with a score being entered — the same
 * affordance the para page has had all along: a 📝 that opens a line,
 * and stays open once there is something in it.
 */
function NoteLine({
  note,
  onNote,
  open,
  onToggle,
}: {
  note: string;
  onNote: (t: string) => void;
  open: boolean;
  onToggle: () => void;
}) {
  return open || note.trim() !== "" ? (
    <input
      data-note-line
      value={note}
      onChange={(e) => onNote(e.target.value)}
      placeholder="Note — saved with the score"
      className="mt-1 w-full rounded border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
    />
  ) : (
    <button
      type="button"
      data-note-open
      onClick={onToggle}
      title="Add a note — saved with the score"
      className="mt-1 self-start rounded-full border border-slate-200 bg-slate-50 px-1.5 text-xs text-slate-400 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
    >
      📝
    </button>
  );
}

function TodayInput({
  goal,
  onSave,
  note,
  onNote,
}: {
  goal: GoalDef;
  onSave: (value: number, trials?: { c: number; a: number }) => void;
  note: string;
  onNote: (text: string) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [draft, setDraft] = useState("");
  /** Run of +/− taps (true = correct) driving the % box live. */
  const [tally, setTally] = useState<boolean[]>([]);
  const unit = goal.type === "percent" ? "%" : ` / ${goal.max}`;
  const showTally = goal.type === "percent";
  const attempts = tally.length;
  const correct = tally.filter(Boolean).length;
  const pctOf = (t: boolean[]) =>
    Math.round((100 * t.filter(Boolean).length) / t.length);

  const commit = () => {
    const t = draft.trim();
    if (t === "") return;
    const n = Number(t);
    if (!Number.isNaN(n))
      onSave(
        Math.max(0, Math.min(goal.max, n)),
        tally.length > 0
          ? { c: tally.filter(Boolean).length, a: tally.length }
          : undefined,
      );
    setDraft("");
    setTally([]);
  };

  const tap = (ok: boolean) => {
    const next = [...tally, ok];
    setTally(next);
    setDraft(String(pctOf(next)));
  };

  const undo = () => {
    if (tally.length === 0) return;
    const next = tally.slice(0, -1);
    setTally(next);
    setDraft(next.length > 0 ? String(pctOf(next)) : "");
  };

  return (
    <div
      data-today-goal={goal.id}
      className="flex flex-col rounded border border-slate-200 bg-white p-2"
    >
      <label className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {goal.label}
      </span>
      {showTally && (
        <span className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Correct"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              tap(true);
            }}
            className="h-9 w-9 rounded-lg border border-emerald-300 bg-emerald-50 text-lg font-bold text-emerald-700 active:bg-emerald-100"
          >
            +
          </button>
          <button
            type="button"
            title="Incorrect — counts the attempt"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              tap(false);
            }}
            className="h-9 w-9 rounded-lg border border-rose-300 bg-rose-50 text-lg font-bold text-rose-700 active:bg-rose-100"
          >
            −
          </button>
          <button
            type="button"
            title="Undo last tap"
            disabled={attempts === 0}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              undo();
            }}
            className="h-9 w-7 rounded-lg border border-slate-300 bg-white text-sm text-slate-600 active:bg-slate-100 disabled:opacity-30"
          >
            ↩
          </button>
          <button
            type="button"
            title="Save this score"
            disabled={attempts === 0}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              commit();
            }}
            // Kept in the layout (invisible) so the row doesn't shift
            // left when the first tap makes it appear.
            className={`h-9 w-9 rounded-lg bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 ${
              attempts > 0 ? "" : "invisible"
            }`}
          >
            ✓
          </button>
        </span>
      )}
      <span className="flex shrink-0 flex-col items-center gap-0.5">
        <input
          type="number"
          min={0}
          max={goal.max}
          value={draft}
          onChange={(e) => {
            // Typing a score by hand takes over from the tally.
            setDraft(e.target.value);
            if (tally.length) setTally([]);
          }}
          onBlur={() => {
            // Mid-tally the score isn't final — only the ✓ button (or an
            // empty tally + typed value) commits.
            if (tally.length === 0) commit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (tally.length > 0) commit();
              else (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="—"
          className="w-20 rounded border border-slate-300 px-2 py-1.5 text-center text-lg tabular-nums focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        {showTally && (
          // Always in the layout so the row doesn't jump on the first tap.
          <span
            className={`text-[11px] font-semibold leading-none tabular-nums text-indigo-600 ${
              attempts > 0 ? "" : "invisible"
            }`}
          >
            {attempts > 0 ? `${correct}/${attempts}` : "0/0"}
          </span>
        )}
      </span>
      <span className="w-12 shrink-0 text-sm text-slate-500">{unit}</span>
      </label>
      <NoteLine
        note={note}
        onNote={onNote}
        open={noteOpen}
        onToggle={() => setNoteOpen(true)}
      />
    </div>
  );
}

function ValueCell({
  goal,
  value,
  by,
  trials,
  note,
  onNote,
  dateLabel,
  absent,
  onCommit,
}: {
  goal: GoalDef;
  value: number | undefined;
  by?: string;
  /** Raw tally behind the score (from the +/− buttons), if any. */
  trials?: { c: number; a: number };
  /** The note on this date — a para's, sent with the score, or the
   * teacher's own. Either can be edited here. */
  note?: string;
  /** Write the note for this cell's date. */
  onNote: (text: string) => void;
  dateLabel: string;
  /** Student was marked absent this date — blank means "wasn't here",
   * not "not collected". The cell stays editable (came in late, etc.). */
  absent?: boolean;
  onCommit: (v: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    if (trimmed === "") onCommit(null);
    else {
      const n = Number(trimmed);
      // Timed counts aren't capped — 14 prompts is real data even if the
      // chart top is 10; max only scales the graph for that type.
      if (!Number.isNaN(n))
        onCommit(
          goal.type === "count"
            ? Math.max(0, n)
            : Math.max(0, Math.min(goal.max, n)),
        );
    }
    setDraft(null);
  };

  const showAbs = absent && value === undefined && draft === null;
  return (
    <td
      className={`group relative border border-slate-200 p-0 text-center ${
        showAbs ? "bg-amber-50" : ""
      }`}
    >
      {by && (
        <span
          title={`Entered by ${by}`}
          className="absolute right-0.5 top-0.5 rounded bg-emerald-100 px-1 text-[9px] font-bold text-emerald-700"
        >
          {by[0]}
        </span>
      )}
      {/* A 📝 in every cell of a full grid is noise, so an empty one
          only appears under the pointer — but it is always reachable,
          because a note about last Tuesday is written on the Tuesday
          it is about. */}
      <NoteBadge
        note={note ?? ""}
        context={`${goal.label} · ${dateLabel}${by ? ` — ${by}` : ""}`}
        onSave={onNote}
        // An invisible button is still a button: at opacity-0 this sat
        // on the top-left corner of the cell's number box and swallowed
        // clicks meant for it. It stays out of the way until the cell
        // is actually hovered.
        className={`absolute left-0.5 top-0.5 text-[11px] leading-none ${
          note
            ? ""
            : "pointer-events-none opacity-0 focus:pointer-events-auto focus:opacity-100 group-hover:pointer-events-auto group-hover:opacity-40"
        }`}
      />
      {trials && (
        <span className="pointer-events-none absolute bottom-0 left-0 right-0 text-center text-[9px] leading-none tabular-nums text-indigo-500">
          {trials.c}/{trials.a}
        </span>
      )}
      <input
        type="number"
        min={0}
        max={goal.max}
        value={draft ?? (value !== undefined ? String(value) : "")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        placeholder={showAbs ? "abs" : undefined}
        title={
          [
            absent ? "Marked absent this day" : "",
            trials ? `${trials.c} of ${trials.a} trials` : "",
            note ? `📝 ${note}` : "",
          ]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        className={`w-full bg-transparent p-1.5 text-center tabular-nums placeholder:italic placeholder:text-amber-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-400 ${
          trials ? "pb-3" : ""
        }`}
      />
    </td>
  );
}

function GoalSummary({
  goal,
  data,
  rubric = [],
}: {
  goal: GoalDef;
  data: Record<string, number>;
  /** Closed rubric rounds for this goal. They are drawn beside the
   * goal's own data and never counted with it — see `rubricPoints`. */
  rubric?: RubricPoint[];
}) {
  const points = Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1));
  const values = points.map(([, v]) => v);
  const latest = values.length ? values[values.length - 1] : null;
  const last5 = values.slice(-5);
  const avg5 = last5.length
    ? Math.round((last5.reduce((a, b) => a + b, 0) / last5.length) * 10) / 10
    : null;
  const unit = goal.type === "percent" ? "%" : "";
  const lastDate = points.length ? points[points.length - 1][0] : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-1 text-sm font-semibold" title={goal.label}>
        {goal.label}
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="flex gap-4 text-xs text-slate-500">
          <div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {latest !== null ? `${latest}${unit}` : "—"}
            </div>
            Latest
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {avg5 !== null ? `${avg5}${unit}` : "—"}
            </div>
            Avg last 5
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {values.length}
            </div>
            Number of Samples
          </div>
        </div>
        <Sparkline
          points={points}
          max={goal.max}
          unit={unit}
          rubric={rubric}
        />
      </div>
      {rubric.length > 0 && (
        <div
          data-goal-rubric
          className="mt-1.5 flex items-center gap-1 text-[11px] text-sky-800"
        >
          <span className="text-sky-600">◆</span>
          Staff rubric {rubric[rubric.length - 1].roundName}:{" "}
          <span className="font-semibold tabular-nums">
            {rubric[rubric.length - 1].avg.toFixed(1)} of{" "}
            {rubric[rubric.length - 1].levels}
          </span>{" "}
          ({rubric[rubric.length - 1].raters} raters) — not counted as a score
        </div>
      )}
      <div className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
        Last assessed:{" "}
        <span className="font-medium text-slate-700">
          {lastDate ? formatDate(lastDate) : "never"}
        </span>
      </div>
    </div>
  );
}

/** Single-series trend, 0..max domain, emphasized endpoint. */
function Sparkline({
  points,
  max,
  unit,
  rubric = [],
}: {
  points: [string, number][];
  max: number;
  unit: string;
  rubric?: RubricPoint[];
}) {
  const W = 130;
  const H = 40;
  const PAD = 4;
  if (points.length === 0) {
    return (
      <svg width={W} height={H} aria-hidden="true">
        <line
          x1={PAD}
          y1={H - PAD}
          x2={W - PAD}
          y2={H - PAD}
          stroke="#e2e8f0"
          strokeWidth="1"
        />
      </svg>
    );
  }
  const x = (i: number) =>
    points.length === 1
      ? W / 2
      : PAD + (i * (W - PAD * 2)) / (points.length - 1);
  const y = (v: number) => H - PAD - (Math.min(v, max) / max) * (H - PAD * 2);
  const path = points.map(([, v], i) => `${x(i)},${y(v)}`).join(" ");
  const [lastDate, lastVal] = points[points.length - 1];

  // A rubric round sits on the date it was collected, which is almost
  // never one of the dates a score was taken — so it is placed between
  // the two scores it fell between rather than given a slot of its own.
  // Giving it a slot would move every score's position, which is the
  // chart telling a small lie about when the data was taken.
  const at = (d: string) => Date.parse(`${d}T12:00:00`);
  const xOfDate = (d: string) => {
    if (points.length < 2) return W / 2;
    const k = points.findIndex(([pd]) => pd >= d);
    if (k === -1) return W - PAD;
    if (k === 0) return PAD;
    const span = at(points[k][0]) - at(points[k - 1][0]);
    const f = span > 0 ? (at(d) - at(points[k - 1][0])) / span : 0;
    return x(k - 1) + f * (x(k) - x(k - 1));
  };

  return (
    <svg
      width={W}
      height={H}
      role="img"
      aria-label={`Trend, latest ${lastVal}${unit} on ${lastDate}`}
    >
      <line
        x1={PAD}
        y1={H - PAD}
        x2={W - PAD}
        y2={H - PAD}
        stroke="#e2e8f0"
        strokeWidth="1"
      />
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
        <circle key={d} cx={x(i)} cy={y(v)} r={i === points.length - 1 ? 3.5 : 2}
          fill={i === points.length - 1 ? LINE : "#ffffff"}
          stroke={LINE}
          strokeWidth="1.5"
        >
          <title>{`${formatDate(d)}: ${v}${unit}`}</title>
        </circle>
      ))}
      {rubric.map((r) => {
        const cx = xOfDate(r.date);
        const cy = y(r.value);
        const s = 4;
        return (
          <polygon
            key={r.roundId}
            data-rubric-mark={r.roundId}
            points={`${cx},${cy - s} ${cx + s},${cy} ${cx},${cy + s} ${cx - s},${cy}`}
            fill="#ffffff"
            stroke={RUBRIC}
            strokeWidth="2"
          >
            <title>{`${r.roundName}: ${r.avg} of ${r.levels} (${r.pct}% of the scale) from ${r.raters} staff — a rubric, not a score`}</title>
          </polygon>
        );
      })}
    </svg>
  );
}
