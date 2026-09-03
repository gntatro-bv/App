import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { MISSED_SERVICES, type MissedServiceKey } from "../types";
import { clockLabel, todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";

const labelOf = (k: MissedServiceKey) =>
  MISSED_SERVICES.find((s) => s.key === k)?.label ?? k;

/**
 * Logging one missed session against several children at once.
 *
 * A miss is nearly always a group event — a para is out, an assembly
 * overruns — so entering it child by child meant typing the same date,
 * time, minutes and reason five times over. Here it is typed once and
 * ticked against whoever it hit.
 *
 * Each child still gets their OWN record: same values, separate ids, so
 * one can be corrected or removed without disturbing the rest. The
 * per-child log on the Data Tracker is unchanged, and there is a
 * combined list below for reading back a whole week.
 */
export function MissedServicesBatch() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const addMany = usePlanStore((s) => s.addMissedServiceMany);
  const removeMissed = usePlanStore((s) => s.removeMissedService);
  const updateMissed = usePlanStore((s) => s.updateMissedService);

  const today = todayISO();
  const blank = {
    date: today,
    time: "",
    service: MISSED_SERVICES[0].key as MissedServiceKey,
    minutes: "",
    what: "",
    why: "",
  };
  const [draft, setDraft] = useState(blank);
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const log = () => {
    if (picked.length === 0) return;
    addMany(picked, {
      date: draft.date || today,
      time: draft.time || undefined,
      service: draft.service,
      minutes: Math.max(0, Number(draft.minutes) || 0),
      what: draft.what.trim() || undefined,
      why: draft.why.trim() || undefined,
    });
    const names = students
      .filter((s) => picked.includes(s.id))
      .map((s) => s.name);
    setStatus(
      `Logged ${labelOf(draft.service)} for ${names.length} ${
        names.length === 1 ? "child" : "children"
      } — ${names.join(", ")}.`,
    );
    // Date and service stay: a bad morning usually means several misses
    // on the same day. The ticks clear, so nobody is logged twice by
    // simply pressing the button again.
    setDraft({ ...blank, date: draft.date, service: draft.service });
    setPicked([]);
  };

  /** Every entry across the class, newest first. */
  const all = students
    .flatMap((st) =>
      (st.missedLog ?? []).map((m) => ({ ...m, student: st.name, studentId: st.id })),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.time ?? "").localeCompare(a.time ?? "") ||
        a.student.localeCompare(b.student),
    );
  const shown = filter ? all.filter((m) => m.studentId === filter) : all;

  const field = "rounded border border-slate-300 px-2 py-1 text-sm";

  return (
    <section className="mb-4 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
      <button
        onClick={() => setOpen(!open)}
        data-missed-batch-toggle
        className="flex w-full items-center gap-2 text-left text-sm font-bold text-slate-800"
      >
        ⛔ Log a missed service
        <span className="font-normal text-slate-500">
          — one entry, as many children as it hit
        </span>
        <span className="ml-auto text-slate-400">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div data-missed-batch className="mt-2">
          <div className="rounded border border-rose-200 bg-white p-2">
            <div className="mb-1.5 flex flex-wrap items-end gap-2">
              <label className="flex flex-col text-[11px] text-slate-500">
                Date
                <input
                  type="date"
                  data-batch="date"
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
                  data-batch="time"
                  value={draft.time}
                  onChange={(e) => setDraft({ ...draft, time: e.target.value })}
                  className={field}
                />
              </label>
              <label className="flex flex-col text-[11px] text-slate-500">
                Service
                <select
                  data-batch="service"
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
                  data-batch="minutes"
                  value={draft.minutes}
                  onChange={(e) =>
                    setDraft({ ...draft, minutes: e.target.value })
                  }
                  placeholder="min"
                  className={`${field} w-20 tabular-nums`}
                />
              </label>
            </div>

            <div className="mb-2 flex flex-wrap gap-2">
              <label className="flex min-w-[14rem] flex-1 flex-col text-[11px] text-slate-500">
                What was missed
                <input
                  type="text"
                  data-batch="what"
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
                  data-batch="why"
                  value={draft.why}
                  onChange={(e) => setDraft({ ...draft, why: e.target.value })}
                  placeholder="para out, no coverage"
                  className={field}
                />
              </label>
            </div>

            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Who it hit
              </span>
              <button
                onClick={() => setPicked(students.map((s) => s.id))}
                data-batch-all
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] hover:bg-slate-100"
              >
                All
              </button>
              <button
                onClick={() => setPicked([])}
                data-batch-none
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] hover:bg-slate-100"
              >
                None
              </button>
            </div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {students.map((st) => {
                const on = picked.includes(st.id);
                return (
                  <button
                    key={st.id}
                    onClick={() => toggle(st.id)}
                    data-batch-kid={st.name}
                    aria-pressed={on}
                    className={`rounded-full border px-3 py-1 text-sm font-medium ${
                      on
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {on ? "✓ " : ""}
                    {st.name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={log}
                disabled={picked.length === 0}
                data-batch-log
                className={`rounded px-3 py-1.5 text-sm font-medium ${
                  picked.length === 0
                    ? "cursor-not-allowed bg-slate-200 text-slate-400"
                    : "bg-rose-600 text-white hover:bg-rose-700"
                }`}
              >
                + Log missed for {picked.length}{" "}
                {picked.length === 1 ? "child" : "children"}
              </button>
              <span className="text-[11px] text-slate-400">
                These notes stay here — the District and parent reports show
                only the counts and minutes.
              </span>
            </div>
            {status && (
              <p
                data-batch-status
                className="mt-1 rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-800"
              >
                ✓ {status}
              </p>
            )}
          </div>

          <div className="mt-3">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Everything logged ({all.length})
              </h3>
              <select
                value={filter}
                data-batch-filter
                onChange={(e) => setFilter(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
              >
                <option value="">All children</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
            {shown.length === 0 ? (
              <p className="text-xs text-slate-500">Nothing logged yet.</p>
            ) : (
              <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
                {shown.map((m) => (
                  <div
                    key={`${m.studentId}:${m.id}`}
                    data-batch-row={m.student}
                    className="rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="w-20 shrink-0 font-semibold">
                        {m.student}
                      </span>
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
                        onClick={() =>
                          setEditing(editing === m.id ? null : m.id)
                        }
                        title="Edit the notes"
                        className="ml-auto rounded px-1 text-xs text-slate-500 hover:bg-slate-100"
                      >
                        {editing === m.id ? "Done" : "✎"}
                      </button>
                      <button
                        onClick={() => removeMissed(m.studentId, m.id)}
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
                            updateMissed(m.studentId, m.id, {
                              what: e.target.value,
                            })
                          }
                          placeholder="what was missed"
                          className={`${field} min-w-[12rem] flex-1`}
                        />
                        <input
                          type="text"
                          value={m.why ?? ""}
                          onChange={(e) =>
                            updateMissed(m.studentId, m.id, {
                              why: e.target.value,
                            })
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
          </div>
        </div>
      )}
    </section>
  );
}
