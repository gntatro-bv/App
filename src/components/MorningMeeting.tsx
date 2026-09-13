import { usePlanStore } from "../state/usePlanStore";
import { absentIdsOn } from "../lib/absences";
import { dayLabel, todayDayKey, todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { Face } from "./Face";

/**
 * The screen the class stands in front of first thing.
 *
 * Children's faces are the page, not a widget on it: tapping your own
 * face marks you in. That writes to the same absence record the board,
 * the para pages and the printed sheet already read, so marking someone
 * out here blacks them out everywhere without a second step.
 *
 * Panels are switched on and off in Settings; anything off is simply not
 * built into the page rather than hidden behind a placeholder.
 */
export function MorningMeeting() {
  const students = usePlanStore((s) => s.students).filter((s) => !s.archived);
  const plans = usePlanStore((s) => s.plans);
  const absentByDate = usePlanStore((s) => s.absentByDate);
  const setAttendance = usePlanStore((s) => s.setAttendance);
  const panels = usePlanStore((s) => s.meetingPanels);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);

  const today = todayISO();
  const day = todayDayKey();
  const absent = new Set(absentIdsOn(today, plans, absentByDate));
  const rotation = specialsDayByDate[today];

  const here = students.filter((s) => !absent.has(s.id));

  return (
    <div className="min-h-screen bg-slate-900 p-4 text-white">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Good morning!</h1>
        <div className="flex items-center gap-2">
          <a
            href="#/rotations"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Rotations
          </a>
          <a
            href="#/settings"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Settings
          </a>
          <a
            href="#/"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Home
          </a>
        </div>
      </header>

      {panels.today !== false && (
        <section
          data-panel="today"
          className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-2xl bg-slate-800 px-4 py-3"
        >
          <span className="text-4xl font-extrabold">{dayLabel(day)}</span>
          <span className="text-xl text-slate-300">{formatDate(today)}</span>
          {rotation ? (
            <span className="rounded-full bg-amber-400 px-3 py-1 text-lg font-bold text-amber-950">
              {rotation || "No Specials"}
            </span>
          ) : null}
        </section>
      )}

      {panels.attendance !== false && (
        <section data-panel="attendance">
          <div className="mb-2 flex flex-wrap items-baseline gap-3">
            <h2 className="text-xl font-bold">Who is here?</h2>
            <span
              data-here-count
              className="rounded-full bg-emerald-500 px-3 py-0.5 text-lg font-bold text-emerald-950"
            >
              {here.length} here
            </span>
            {absent.size > 0 && (
              <span className="rounded-full bg-slate-700 px-3 py-0.5 text-lg font-bold text-slate-300">
                {absent.size} away
              </span>
            )}
            <span className="text-sm text-slate-400">
              Tap your picture to sign in.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {students.map((st) => {
              const out = absent.has(st.id);
              return (
                <button
                  key={st.id}
                  data-attend={st.name}
                  aria-pressed={!out}
                  onClick={() => setAttendance(today, st.id, !out)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-4 p-3 transition ${
                    out
                      ? "border-slate-700 bg-slate-800"
                      : "border-emerald-400 bg-white"
                  }`}
                >
                  <Face
                    personId={st.id}
                    name={st.name}
                    size="lg"
                    dim={out}
                  />
                  <span
                    className={`text-xl font-bold ${
                      out ? "text-slate-500 line-through" : "text-slate-800"
                    }`}
                  >
                    {st.name}
                  </span>
                  <span
                    className={`text-sm font-semibold ${
                      out ? "text-slate-500" : "text-emerald-600"
                    }`}
                  >
                    {out ? "Away" : "✓ Here"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {panels.attendance === false && panels.today === false && (
        <p className="rounded-2xl bg-slate-800 p-12 text-center text-slate-400">
          Every panel is switched off. Turn one on in Settings.
        </p>
      )}
    </div>
  );
}
