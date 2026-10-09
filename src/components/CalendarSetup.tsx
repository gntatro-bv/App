import { useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { DAYS } from "../types";
import { classDays, formatDate } from "../lib/scheduling";
import { parseCalendarFile } from "../lib/calendarImport";
import { downloadSchoolDaysPdf } from "../lib/schoolDaysPdf";
import { todayISO } from "../lib/days";

export function CalendarSetup() {
  const calendar = usePlanStore((s) => s.calendar);
  const updateCalendar = usePlanStore((s) => s.updateCalendar);
  const setNoSchoolDay = usePlanStore((s) => s.setNoSchoolDay);
  const importNoSchoolDays = usePlanStore((s) => s.importNoSchoolDays);
  const fileRef = useRef<HTMLInputElement>(null);
  const [newDate, setNewDate] = useState("");
  const [newReason, setNewReason] = useState("");
  const [message, setMessage] = useState("");

  const days = classDays(calendar);
  const noSchool = Object.entries(calendar.noSchoolDays).sort(([a], [b]) =>
    a < b ? -1 : 1,
  );

  const upload = async (file: File) => {
    const entries = parseCalendarFile(file.name, await file.text());
    const n = Object.keys(entries).length;
    if (n === 0) {
      setMessage(
        "No dates found. CSV needs one date per line (YYYY-MM-DD or M/D/YYYY, optional ',reason'); ICS needs VEVENTs.",
      );
      return;
    }
    importNoSchoolDays(entries);
    setMessage(`Imported ${n} no-school day${n === 1 ? "" : "s"}.`);
  };

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex items-center gap-3">
        <a
          href="#/year"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Year Planner
        </a>
        <h1 className="text-xl font-bold">Date Input</h1>
        <span className="text-sm text-slate-500">
          Term dates, school days & no-school days
        </span>
      </header>

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">Term</h2>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">First day</span>
            <input
              type="date"
              value={calendar.termStart}
              onChange={(e) => updateCalendar({ termStart: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1.5"
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">Last day</span>
            <input
              type="date"
              value={calendar.termEnd}
              onChange={(e) => updateCalendar({ termEnd: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1.5"
            />
          </label>
          <div className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">School days</span>
            <div className="flex gap-1">
              {DAYS.map((d) => {
                const on = calendar.schoolDays.includes(d.key);
                return (
                  <button
                    key={d.key}
                    onClick={() =>
                      updateCalendar({
                        schoolDays: on
                          ? calendar.schoolDays.filter((x) => x !== d.key)
                          : [...calendar.schoolDays, d.key],
                      })
                    }
                    className={`rounded px-2 py-1.5 text-xs font-medium ${
                      on
                        ? "bg-slate-800 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {d.label.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">
              Rotation (blank = none)
            </span>
            <input
              value={calendar.rotationLabels.join(",")}
              onChange={(e) =>
                updateCalendar({
                  rotationLabels: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="A,B"
              className="w-24 rounded border border-slate-300 px-2 py-1.5"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-sm text-slate-600">
            {days.length} class days in the term.
          </p>
          <button
            onClick={() => downloadSchoolDaysPdf(calendar, todayISO())}
            disabled={days.length === 0}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ⬇ Download school days (PDF)
          </button>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <span className="mb-1 block text-sm font-semibold text-slate-700">
            Quarter end dates
          </span>
          <p className="mb-2 text-xs text-slate-500">
            Used by the parent data report to slice the year. Leave blank
            for quarters you don't use.
          </p>
          <div className="flex flex-wrap gap-3">
            {[0, 1, 2, 3].map((i) => (
              <label key={i} className="flex flex-col text-xs text-slate-600">
                End of Q{i + 1}
                <input
                  type="date"
                  value={calendar.quarterEnds[i] ?? ""}
                  onChange={(e) => {
                    const quarterEnds = [...calendar.quarterEnds];
                    quarterEnds[i] = e.target.value;
                    updateCalendar({
                      quarterEnds: quarterEnds.filter(Boolean),
                    });
                  }}
                  className="rounded border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <span className="mb-1 block text-sm font-semibold text-slate-700">
            ESY — Extended School Year (optional)
          </span>
          <p className="mb-2 text-xs text-slate-500">
            Set the summer session dates and "ESY" appears as a period in
            the parent report dropdown. Leave blank if not running ESY.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col text-xs text-slate-600">
              ESY first day
              <input
                type="date"
                value={calendar.esyStart ?? ""}
                onChange={(e) =>
                  updateCalendar({ esyStart: e.target.value || undefined })
                }
                className="rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="flex flex-col text-xs text-slate-600">
              ESY last day
              <input
                type="date"
                value={calendar.esyEnd ?? ""}
                onChange={(e) =>
                  updateCalendar({ esyEnd: e.target.value || undefined })
                }
                className="rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            {(calendar.esyStart || calendar.esyEnd) && (
              <button
                onClick={() =>
                  updateCalendar({ esyStart: undefined, esyEnd: undefined })
                }
                className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
              >
                Clear ESY
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            No-school days ({noSchool.length})
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              ⬆ Upload CSV / ICS
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.ics,text/csv,text/calendar"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        {message && <p className="mb-2 text-sm text-slate-600">{message}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newDate) return;
            setNoSchoolDay(newDate, newReason.trim() || "No school");
            setNewDate("");
            setNewReason("");
          }}
          className="mb-3 flex flex-wrap items-end gap-2"
        >
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">Date</span>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1.5"
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-slate-700">Reason</span>
            <input
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Holiday, assembly, snow day…"
              className="w-56 rounded border border-slate-300 px-2 py-1.5"
            />
          </label>
          <button className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900">
            + Add
          </button>
        </form>

        <div className="flex flex-col divide-y divide-slate-100">
          {noSchool.map(([date, reason]) => (
            <div
              key={date}
              className="flex items-center justify-between gap-2 py-1.5 text-sm"
            >
              <span className="font-medium tabular-nums">
                {formatDate(date)}
              </span>
              <span className="mr-auto text-slate-600">{reason}</span>
              <button
                onClick={() => setNoSchoolDay(date, null)}
                title="Remove"
                className="rounded px-1.5 text-rose-600 hover:bg-rose-50"
              >
                ×
              </button>
            </div>
          ))}
          {noSchool.length === 0 && (
            <p className="py-2 text-sm text-slate-500">
              None yet. Add days above or upload your district calendar.
            </p>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Adding a no-school day automatically shifts every course's
          lessons forward past it. CSV format: one date per line, optional
          reason — <code>2026-11-26, Thanksgiving</code>.
        </p>
      </section>
    </div>
  );
}
