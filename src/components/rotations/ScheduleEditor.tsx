import {
  WEEKDAYS,
  blocksOnDay,
  formatTime,
  issuesForBlock,
  parseTime,
  validateSchedule,
} from "../../lib/schedule";
import { computeWarnings } from "../../lib/warnings";
import { useClassStore } from "../../state/useClassStore";
import type { Weekday } from "../../types";
import { BlockRow } from "./BlockRow";

/**
 * The day laid out in time order. With per-student blocks there is no group to
 * organise by, and a morning reads far better as a timeline than as a grid.
 */
export function ScheduleEditor({
  weekday,
  onWeekdayChange,
}: {
  weekday: Weekday;
  onWeekdayChange: (day: Weekday) => void;
}) {
  const schedule = useClassStore((s) => s.schedule);
  const stations = useClassStore((s) => s.stations);
  const students = useClassStore((s) => s.students);
  const adults = useClassStore((s) => s.adults);
  const addBlock = useClassStore((s) => s.addBlock);
  const copyDayToAllWeekdays = useClassStore((s) => s.copyDayToAllWeekdays);

  const issues = validateSchedule(schedule);
  const warnings = computeWarnings(schedule, { students, adults }, stations);
  const dayBlocks = blocksOnDay(schedule, weekday);

  const warningsFor = (blockId: string) =>
    warnings.filter((w) => w.blockIds?.includes(blockId)).map((w) => w.message);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-board font-semibold">Showing</span>
        {WEEKDAYS.map((d) => (
          <button
            key={d.key}
            onClick={() => onWeekdayChange(d.key)}
            aria-current={weekday === d.key}
            className={`touch-target rounded-2xl px-6 py-3 text-board font-medium ${
              weekday === d.key ? "bg-slate-900 text-white" : "bg-white shadow-sm"
            }`}
          >
            {d.short}
          </button>
        ))}
        <button
          onClick={() => copyDayToAllWeekdays(weekday)}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          Make every day look like this
        </button>
        <button
          onClick={addBlock}
          className="touch-target ml-auto rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
        >
          Add a block
        </button>
      </div>

      {dayBlocks.length === 0 ? (
        <p className="card-surface p-6 text-board text-slate-500">
          Nothing scheduled for {WEEKDAYS.find((d) => d.key === weekday)?.label}.
        </p>
      ) : (
        <div className="space-y-3">
          {dayBlocks.map((block) => (
            <div key={block.id} className="flex gap-3">
              <div className="w-28 shrink-0 pt-4 text-right text-board font-semibold text-slate-500">
                {formatTime(parseTime(block.start))}
              </div>
              <div className="min-w-0 flex-1">
                <BlockRow
                  block={block}
                  issues={issuesForBlock(issues, block.id)}
                  warnings={warningsFor(block.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
