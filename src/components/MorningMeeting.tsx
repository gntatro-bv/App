import { dayLabel } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import type { ClassData } from "../lib/classData";
import { Face } from "./Face";

/**
 * The screen the class stands in front of first thing.
 *
 * Children's faces are the page, not a widget on it, and a tap means one
 * thing only: I am here. Signing in is not a toggle — a child who taps
 * twice, or whose neighbour taps for them, is still here, and nobody
 * gets marked away by a stray finger. Marking someone away is the
 * adult's job and lives on the small corner button.
 *
 * On a screen that is not the teacher's own, the corner button is gone
 * and signing in is all there is — which is exactly what a screen by the
 * door is for.
 *
 * That gives three states rather than two. "Not in yet" is the state
 * everybody starts the day in, and it is deliberately NOT absence:
 * nothing downstream treats it as such, so the board and the para pages
 * carry on showing a full class until somebody is actually marked out.
 */
export function MorningMeeting({ data }: { data: ClassData }) {
  const roster = data.students.filter((s) => !s.archived);
  const absent = new Set(data.absentIds);
  const present = new Set(data.presentIds);

  const here = roster.filter((s) => present.has(s.id) && !absent.has(s.id));
  const away = roster.filter((s) => absent.has(s.id));
  const waiting = roster.length - here.length - away.length;

  return (
    <>
      {data.panels.today !== false && (
        <section
          data-panel="today"
          className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-2xl bg-slate-800 px-4 py-3"
        >
          <span className="text-4xl font-extrabold">{dayLabel(data.day)}</span>
          <span className="text-xl text-slate-300">
            {formatDate(data.date)}
          </span>
          {data.specialsDay ? (
            <span className="rounded-full bg-amber-400 px-3 py-1 text-lg font-bold text-amber-950">
              {data.specialsDay} Day
            </span>
          ) : null}
        </section>
      )}

      {data.panels.attendance !== false && (
        <section data-panel="attendance">
          <div className="mb-2 flex flex-wrap items-baseline gap-3">
            <h2 className="text-xl font-bold">Who is here?</h2>
            <span
              data-here-count
              className="rounded-full bg-emerald-500 px-3 py-0.5 text-lg font-bold text-emerald-950"
            >
              {here.length} signed in
            </span>
            {waiting > 0 && (
              <span
                data-waiting-count
                className="rounded-full bg-slate-700 px-3 py-0.5 text-lg font-bold text-slate-200"
              >
                {waiting} to go
              </span>
            )}
            {away.length > 0 && (
              <span className="rounded-full bg-slate-700 px-3 py-0.5 text-lg font-bold text-slate-400">
                {away.length} away
              </span>
            )}
            <span className="text-sm text-slate-400">
              Tap your picture to sign in.
            </span>
            {data.signInOnly && (
              <span data-signin-only className="text-sm text-slate-500">
                {data.signInOnly}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {roster.map((st) => {
              const out = absent.has(st.id);
              const inYet = present.has(st.id) && !out;
              return (
                <div key={st.id} className="relative">
                  <button
                    data-attend={st.name}
                    data-state={out ? "away" : inYet ? "here" : "waiting"}
                    aria-pressed={inYet}
                    onClick={() => data.signIn(st.id)}
                    className={`flex w-full flex-col items-center gap-2 rounded-2xl border-4 p-3 transition ${
                      out
                        ? "border-slate-700 bg-slate-800"
                        : inYet
                          ? "border-emerald-400 bg-white"
                          : "border-dashed border-slate-600 bg-slate-800/60"
                    }`}
                  >
                    {/* Only an away face is dimmed. A child who has not
                        signed in yet still has to recognise themselves to
                        tap, so their picture stays in full colour — the
                        dashed border is what marks them as still to come. */}
                    <Face personId={st.id} name={st.name} size="lg" dim={out} />
                    <span
                      className={`text-xl font-bold ${
                        out
                          ? "text-slate-500 line-through"
                          : inYet
                            ? "text-slate-800"
                            : "text-slate-300"
                      }`}
                    >
                      {st.name}
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        out
                          ? "text-slate-500"
                          : inYet
                            ? "text-emerald-600"
                            : "text-slate-400"
                      }`}
                    >
                      {out ? "Away" : inYet ? "✓ Here" : "Tap to sign in"}
                    </span>
                  </button>
                  {/* Small on purpose: signing in is the children's
                      button, marking someone away is the adult's — and on
                      a screen that is not the teacher's it is not there
                      at all. */}
                  {!data.signInOnly && (
                    <button
                      data-away-toggle={st.name}
                      title={out ? `Bring ${st.name} back` : `Mark ${st.name} away`}
                      onClick={() => data.setAway(st.id, !out)}
                      className="absolute right-1.5 top-1.5 h-7 w-7 rounded-full bg-slate-900/70 text-xs font-bold text-slate-300 hover:bg-slate-900"
                    >
                      {out ? "↩" : "✕"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {data.panels.attendance === false && data.panels.today === false && (
        <p className="rounded-2xl bg-slate-800 p-12 text-center text-slate-400">
          Every panel is switched off. Turn one on in Settings.
        </p>
      )}
    </>
  );
}
