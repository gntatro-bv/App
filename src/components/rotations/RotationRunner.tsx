import { useEffect, useMemo, useState } from "react";
import { navigate } from "../../App";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import type { Person, Weekday } from "../../types";
import { chime, requestWakeLock } from "../../lib/timer";
import {
  WEEKDAYS,
  formatTime,
  liveBlocks,
  minutesNow,
  splitByRoom,
  unscheduledStudents,
  weekdayOf,
} from "../../lib/schedule";
import { BlockPanel } from "./BlockPanel";
import { AwayCard } from "./AwayCard";
import { PersonAvatar } from "../PersonAvatar";

/** One column for 1–2 panels, two for 3–4, three beyond that. */
function columnsFor(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-3";
}

function HeaderButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="min-h-[4rem] rounded-2xl bg-white/15 px-6 py-3 text-2xl font-semibold text-white"
    >
      {label}
    </button>
  );
}

export function RotationRunner() {
  const students = useClassStore((s) => s.students);
  const adults = useClassStore((s) => s.adults);
  const stations = useClassStore((s) => s.stations);
  const schedule = useClassStore((s) => s.schedule);
  const chimeEnabled = useClassStore((s) => s.settings.chimeEnabled);
  const staffOut = useTodayStore((s) => s.staffOut);

  const [now, setNow] = useState(() => new Date());
  // Sundays and setup evenings still need a preview, so the day is overridable.
  const [dayOverride, setDayOverride] = useState<Weekday | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let release = () => {};
    let cancelled = false;
    void requestWakeLock().then((r) => (cancelled ? r() : (release = r)));
    return () => {
      cancelled = true;
      release();
    };
  }, []);

  const realWeekday = weekdayOf(now);
  const weekday = dayOverride ?? realWeekday;
  const nowMinutes = minutesNow(now);

  const studentsById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );
  const adultsById = useMemo(() => new Map(adults.map((a) => [a.id, a])), [adults]);
  const stationsById = useMemo(
    () => new Map(stations.map((s) => [s.id, s])),
    [stations],
  );

  const live = useMemo(
    () => (weekday ? liveBlocks(schedule, weekday, nowMinutes) : []),
    [schedule, weekday, nowMinutes],
  );
  const split = useMemo(() => splitByRoom(live, stations), [live, stations]);
  const idle = useMemo(
    () =>
      unscheduledStudents(
        students.map((s) => s.id),
        live,
      )
        .map((id) => studentsById.get(id))
        .filter((p): p is Person => Boolean(p)),
    [students, live, studentsById],
  );

  /*
   * Blocks change over on their own clocks, so the chime fires whenever the set
   * of live blocks changes rather than on one shared countdown.
   */
  const activeKey = live.map((b) => b.id).join("|");
  const [lastKey, setLastKey] = useState(activeKey);
  useEffect(() => {
    if (activeKey === lastKey) return;
    setLastKey(activeKey);
    if (chimeEnabled) chime();
  }, [activeKey, lastKey, chimeEnabled]);

  const people = (ids: string[], from: Map<string, Person>) =>
    ids.map((id) => from.get(id)).filter((p): p is Person => Boolean(p));

  const awayCount = split.away.length;

  return (
    <div className="flex h-screen flex-col gap-3 overflow-hidden bg-slate-900 p-4">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1">
        <div className="flex items-baseline gap-4">
          <span className="text-clock font-bold tabular-nums text-white">
            {formatTime(nowMinutes)}
          </span>
          <span className="text-board font-semibold uppercase tracking-wide text-slate-400">
            {weekday ? WEEKDAYS.find((d) => d.key === weekday)?.label : "Weekend"}
            {dayOverride && realWeekday !== dayOverride && " · preview"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(!realWeekday || dayOverride) && (
            <select
              value={dayOverride ?? ""}
              onChange={(e) =>
                setDayOverride(e.target.value ? (Number(e.target.value) as Weekday) : null)
              }
              aria-label="Preview a day"
              className="min-h-[4rem] rounded-2xl bg-white/15 px-4 py-3 text-2xl font-semibold text-white"
            >
              <option value="">Today</option>
              {WEEKDAYS.map((d) => (
                <option key={d.key} value={d.key} className="text-slate-900">
                  {d.label}
                </option>
              ))}
            </select>
          )}
          {realWeekday && !dayOverride && (
            <HeaderButton label="Preview a day" onClick={() => setDayOverride(realWeekday)} />
          )}
          <HeaderButton label="Edit" onClick={() => navigate("/rotations/edit")} />
          <HeaderButton label="Home" onClick={() => navigate("/")} />
        </div>
      </header>

      {schedule.blocks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-white">
          <p className="text-board-lg font-semibold">Nothing scheduled yet.</p>
          <button
            onClick={() => navigate("/rotations/edit")}
            className="min-h-[4rem] rounded-2xl bg-white px-8 py-4 text-2xl font-semibold text-slate-900"
          >
            Build your schedule
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-3">
          <div
            data-testid="in-room-column"
            className={`grid min-h-0 gap-3 ${columnsFor(split.inRoom.length)} ${
              awayCount > 0 ? "w-3/4" : "w-full"
            }`}
          >
            {split.inRoom.map((block) => (
              <BlockPanel
                key={block.id}
                block={block}
                station={block.stationId ? (stationsById.get(block.stationId) ?? null) : null}
                leaders={people(block.leaderIds, adultsById)}
                members={people(block.studentIds, studentsById)}
                nowMinutes={nowMinutes}
              />
            ))}
            {split.inRoom.length === 0 && (
              <div className="flex items-center justify-center rounded-3xl border-4 border-dashed border-slate-700 text-board-lg font-semibold text-slate-500">
                Nobody is with you right now
              </div>
            )}
          </div>

          {awayCount > 0 && (
            <div data-testid="away-column" className="flex w-1/4 min-h-0 flex-col gap-2">
              <h2 className="shrink-0 text-xl font-semibold uppercase tracking-wide text-slate-400">
                Out of the room
              </h2>
              {split.away.map((block) => (
                <AwayCard
                  key={block.id}
                  block={block}
                  station={block.stationId ? (stationsById.get(block.stationId) ?? null) : null}
                  leaders={people(block.leaderIds, adultsById)}
                  members={people(block.studentIds, studentsById)}
                  nowMinutes={nowMinutes}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-1 px-1">
        {idle.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-lg font-medium text-slate-400">
            <span>Not in a block:</span>
            {idle.map((s) => (
              <span key={s.id} className="flex items-center gap-1.5">
                <PersonAvatar person={s} size="xs" />
                {s.name}
              </span>
            ))}
          </p>
        )}
        {Object.keys(staffOut).length > 0 && (
          <p className="text-lg font-medium text-amber-400">
            Out today:{" "}
            {Object.keys(staffOut)
              .map((id) => adultsById.get(id)?.name)
              .filter(Boolean)
              .join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}
