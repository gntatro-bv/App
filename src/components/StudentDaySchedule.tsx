import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, ScheduleCell } from "../types";
import { serviceColor, serviceLabel } from "../lib/colors";
import { MORSE_SEED } from "../lib/morseSeed";

interface Run {
  from: string;
  to: string;
  cell: ScheduleCell;
}

/** Collapse consecutive identical 15-min blocks into time ranges. */
export function scheduleRuns(slots: (ScheduleCell | null)[]): Run[] {
  const times = MORSE_SEED.slotTimes;
  const runs: Run[] = [];
  for (let i = 0; i < slots.length; i++) {
    const cell = slots[i];
    if (!cell || (!cell.activity && !cell.service)) continue;
    const prev = runs[runs.length - 1];
    const [start, end] = times[i].split("-");
    if (
      prev &&
      prev.cell.activity === cell.activity &&
      prev.cell.service === cell.service &&
      prev.to === start
    ) {
      prev.to = end;
    } else {
      runs.push({ from: start, to: end, cell });
    }
  }
  return runs;
}

interface Props {
  day: DayKey;
  absentIds?: string[];
  /** Compact chips (daily view) vs full rows (sub print). */
  compact?: boolean;
}

/** Every student's day at a glance, from the master schedule. */
export function StudentDaySchedule({ day, absentIds = [], compact }: Props) {
  const students = usePlanStore((s) => s.students);
  const schedule = usePlanStore((s) => s.masterSchedule);

  return (
    <div className={compact ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col gap-3"}>
      {students.map((st) => {
        const absent = absentIds.includes(st.id);
        const runs = scheduleRuns(schedule[day]?.[st.id] ?? []);
        return (
          <div
            key={st.id}
            className={`rounded border border-slate-200 bg-white p-2 ${
              absent ? "opacity-40" : ""
            }`}
          >
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-sm font-bold">
                {st.name}
                {absent && (
                  <span className="ml-1.5 rounded bg-rose-100 px-1.5 text-[10px] font-semibold uppercase text-rose-700 no-underline">
                    Absent
                  </span>
                )}
              </span>
            </div>
            {runs.length === 0 ? (
              <div className="text-xs italic text-slate-400">
                Nothing scheduled.
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {runs.map((r, i) => (
                  <div
                    key={i}
                    className={`flex items-baseline gap-2 rounded px-1.5 py-0.5 text-xs ${
                      serviceColor[r.cell.service]
                    }`}
                  >
                    <span className="w-[4.5rem] shrink-0 font-medium tabular-nums">
                      {r.from}–{r.to}
                    </span>
                    <span className="min-w-0">{r.cell.activity}</span>
                    {r.cell.service && (
                      <span className="ml-auto shrink-0 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                        {serviceLabel[r.cell.service]}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
