import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, MasterSchedule, Student } from "../types";
import { DAYS, slotMinutes } from "../types";
import { RELATED_SERVICE_COLOR, serviceLabel } from "../lib/colors";
import { MORSE_SEED } from "../lib/morseSeed";

/** The pull-out services this panel gathers, in the order they're shown. */
type RelatedKey = "speech" | "ot" | "pt";
const RELATED: RelatedKey[] = ["speech", "ot", "pt"];
const isRelated = (s: string): s is RelatedKey =>
  s === "speech" || s === "ot" || s === "pt";

interface Visit {
  studentName: string;
  day: DayKey;
  dayLabel: string;
  dayIndex: number;
  startSlot: number;
  time: string;
  minutes: number;
  activity: string;
}

/** "9:00-9:15" + "9:30-9:45" → "9:00–9:45" */
function spanLabel(startSlot: number, endSlot: number): string {
  const start = MORSE_SEED.slotTimes[startSlot]?.split("-")[0] ?? "";
  const end = MORSE_SEED.slotTimes[endSlot]?.split("-")[1] ?? "";
  return `${start}–${end}`;
}

/**
 * Every speech/OT/PT block in the default week, gathered per service.
 * Back-to-back blocks of the same service for the same student on the
 * same day count as one visit.
 */
function collectVisits(
  students: Student[],
  schedule: MasterSchedule,
): Record<RelatedKey, Visit[]> {
  const out: Record<RelatedKey, Visit[]> = { speech: [], ot: [], pt: [] };
  DAYS.forEach((d, dayIndex) => {
    for (const st of students) {
      const slots = schedule[d.key]?.[st.id] ?? [];
      let i = 0;
      while (i < slots.length) {
        const cell = slots[i];
        const sv = cell?.service;
        if (!cell || cell.absent || !sv || !isRelated(sv)) {
          i++;
          continue;
        }
        let end = i;
        while (end + 1 < slots.length) {
          const next = slots[end + 1];
          if (next && !next.absent && next.service === sv) end++;
          else break;
        }
        let minutes = 0;
        for (let k = i; k <= end; k++) minutes += slotMinutes(k);
        out[sv].push({
          studentName: st.name,
          day: d.key,
          dayLabel: d.label,
          dayIndex,
          startSlot: i,
          time: spanLabel(i, end),
          minutes,
          activity: cell.activity,
        });
        i = end + 1;
      }
    }
  });
  for (const sv of RELATED)
    out[sv].sort((a, b) =>
      a.dayIndex !== b.dayIndex
        ? a.dayIndex - b.dayIndex
        : a.startSlot - b.startSlot,
    );
  return out;
}

/**
 * Speech, OT, and PT for the whole week in one place: who comes when,
 * which kid they pull, and how many minutes that adds up to. Reads
 * straight off the blocks tagged with those services on the grid.
 */
export function RelatedServicesPanel() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const providers = usePlanStore((s) => s.serviceProviders);
  const setServiceProvider = usePlanStore((s) => s.setServiceProvider);

  const visits = collectVisits(students, schedule);

  return (
    <section className="mb-3 rounded border border-slate-300 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <span
          className="inline-block h-3.5 w-5 rounded border border-slate-400"
          style={{ backgroundColor: RELATED_SERVICE_COLOR }}
        />
        <h2 className="text-sm font-semibold">
          Related services — the whole week
        </h2>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {RELATED.map((sv) => {
          const list = visits[sv];
          const totalMin = list.reduce((n, v) => n + v.minutes, 0);
          const kids = new Set(list.map((v) => v.studentName)).size;
          return (
            <div
              key={sv}
              data-service={sv}
              className="rounded border border-slate-300"
            >
              <div className="rounded-t border-b border-slate-300 bg-slate-50 p-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold">{serviceLabel[sv]}</span>
                  <span className="text-[11px] tabular-nums text-slate-500">
                    {list.length} {list.length === 1 ? "visit" : "visits"} ·{" "}
                    {totalMin} min/wk
                  </span>
                </div>
                <input
                  value={providers[sv] ?? ""}
                  onChange={(e) => setServiceProvider(sv, e.target.value)}
                  placeholder="Provider name (optional)"
                  title="Who provides this service — shown here only, nothing changes on the grid"
                  className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400 no-print"
                />
                {providers[sv] && (
                  <div className="mt-1 hidden text-xs font-medium print:block">
                    {providers[sv]}
                  </div>
                )}
                {kids > 0 && (
                  <div className="mt-1 text-[11px] text-slate-500">
                    {kids} {kids === 1 ? "student" : "students"}
                  </div>
                )}
              </div>

              {list.length === 0 ? (
                <p className="p-2 text-xs text-slate-500">
                  No blocks tagged {serviceLabel[sv]} yet. Tag them with the
                  Location row in the cell editor and they'll show up here.
                </p>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <tbody>
                    {list.map((v, i) => {
                      const newDay =
                        i === 0 || list[i - 1].dayIndex !== v.dayIndex;
                      return (
                        <tr
                          key={`${v.day}-${v.studentName}-${v.startSlot}`}
                          className={
                            newDay ? "border-t-2 border-slate-300" : ""
                          }
                        >
                          <td className="w-16 px-2 py-1 align-top text-[11px] text-slate-500">
                            {newDay ? v.dayLabel.slice(0, 3) : ""}
                          </td>
                          <td className="px-1 py-1 align-top font-medium">
                            {v.studentName}
                            {v.activity && (
                              <div className="text-[10px] font-normal text-slate-500">
                                {v.activity}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1 text-right align-top tabular-nums">
                            {v.time}
                            <div className="text-[10px] text-slate-500">
                              {v.minutes} min
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500 no-print">
        Built from the default week. Back-to-back blocks of the same service
        count as one visit.
      </p>
    </section>
  );
}
