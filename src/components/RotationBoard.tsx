import { useEffect, useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { absentIdsOn } from "../lib/absences";
import { dayLabel, todayDayKey, todayISO } from "../lib/days";
import { effectiveDaySchedule } from "../lib/scheduling";
import { serviceLabel, textOn } from "../lib/colors";
import type { Service } from "../types";
import {
  clockOf,
  rotationAt,
  slotAt,
  slotRange,
  type RotationGroup,
} from "../lib/rotations";
import { Face } from "./Face";

/**
 * The screen that runs in the room: who is with whom, doing what, and
 * how long is left.
 *
 * Groups are worked out from the schedule at this minute rather than
 * kept separately, and the countdown follows the schedule too, so the
 * board moves itself on and nobody has to drive it during a lesson.
 */
export function RotationBoard() {
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const master = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const plans = usePlanStore((s) => s.plans);
  const absentByDate = usePlanStore((s) => s.absentByDate);

  const [now, setNow] = useState(() => new Date());
  const [preview, setPreview] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const today = todayISO();
  const day = todayDayKey();
  const schedule = useMemo(() => {
    const grid = effectiveDaySchedule(master, overrides, today) ?? master[day];
    return { [day]: grid } as typeof master;
  }, [master, overrides, today, day]);

  const absentIds = absentIdsOn(today, plans, absentByDate);
  const liveSlot = slotAt(now);
  const slot = preview ?? liveSlot;

  const view = useMemo(
    () =>
      slot < 0
        ? null
        : rotationAt({ students, staff, schedule, absentIds }, day, slot),
    [students, staff, schedule, absentIds, day, slot],
  );

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const secs = now.getSeconds();
  const [slotFrom] = slot >= 0 ? slotRange(slot) : [0];
  /** A group runs to the end of ITS block, which may be several slots
   *  further on than the one we are standing in. */
  const timing = (g: RotationGroup) => {
    const from = slotRange(g.from)[0];
    const to = slotRange(g.to - 1)[1];
    return {
      left: Math.max(0, to - nowMins - (secs > 0 ? 1 : 0)),
      elapsed: to > from ? (nowMins - from) / (to - from) : 0,
      endLabel: clockOf(to),
    };
  };

  const clock = now.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  }).toLowerCase().replace(" ", "");

  return (
    <div className="min-h-screen bg-slate-900 p-3 text-white">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-baseline gap-3">
          <span className="text-5xl font-extrabold tabular-nums">{clock}</span>
          <span className="text-lg font-bold uppercase tracking-widest text-slate-400">
            {dayLabel(day)}
          </span>
          {preview !== null && (
            <span className="rounded bg-amber-400 px-2 py-0.5 text-sm font-bold text-amber-950">
              PREVIEW
            </span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          {preview !== null && (
            <button
              onClick={() => setPreview(null)}
              className="rounded bg-amber-400 px-3 py-1.5 text-sm font-bold text-amber-950"
            >
              Back to now
            </button>
          )}
          <button
            data-preview-back
            onClick={() => setPreview(Math.max(0, (preview ?? liveSlot) - 1))}
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            ◀
          </button>
          <button
            data-preview-fwd
            onClick={() => setPreview(Math.min(27, (preview ?? liveSlot) + 1))}
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            ▶
          </button>
          <a
            href="#/classroom"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Morning meeting
          </a>
          <a
            href="#/"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Home
          </a>
        </div>
      </header>

      {slot < 0 ? (
        <p className="rounded-2xl bg-slate-800 p-12 text-center text-2xl font-semibold text-slate-400">
          Outside the school day. Use ◀ ▶ to look at a block.
        </p>
      ) : !view || (view.here.length === 0 && view.away.length === 0) ? (
        <p className="rounded-2xl bg-slate-800 p-12 text-center text-2xl font-semibold text-slate-400">
          Nothing scheduled at {clockOf(slotFrom)}.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_320px]">
          <div
            data-rotation-cards
            // Two big cards read best; past four groups the screen has to
            // get denser or it scrolls, and a board you scroll is useless.
            className={`grid gap-3 ${
              view.here.length > 4
                ? "sm:grid-cols-2 xl:grid-cols-3"
                : "sm:grid-cols-2"
            }`}
          >
            {view.here.map((g) => (
              <GroupCard key={g.key} group={g} {...timing(g)} />
            ))}
          </div>

          <aside className="flex flex-col gap-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Out of the room
            </h2>
            {view.away.length === 0 && view.absent.length === 0 && (
              <p className="rounded-xl bg-slate-800 p-4 text-center text-sm text-slate-500">
                Everyone is here.
              </p>
            )}
            {view.away.map((g) => (
              <AwayCard
                key={g.key}
                group={g}
                back={clockOf(slotRange(g.to - 1)[1])}
                mins={slotRange(g.to - 1)[1] - nowMins}
              />
            ))}
            {view.absent.length > 0 && (
              <div className="rounded-xl border border-slate-700 bg-slate-800 p-2">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Absent today
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {view.absent.map((m) => (
                    <span key={m.id} className="flex items-center gap-1.5">
                      <Face personId={m.id} name={m.name} size="sm" dim />
                      <span className="text-sm text-slate-400 line-through">
                        {m.name}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function GroupCard({
  group,
  left,
  elapsed,
  endLabel,
}: {
  group: RotationGroup;
  left: number;
  elapsed: number;
  endLabel: string;
}) {
  // The adult's colour IS the group's colour, the same language the board
  // and the printed sheet use, so nobody learns a second scheme.
  const tint = group.staff?.color ?? "#475569";
  const ink = textOn(tint);
  return (
    <section
      data-group={group.activity}
      className="flex flex-col overflow-hidden rounded-2xl border-2 bg-white"
      style={{ borderColor: tint }}
    >
      <header
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ background: tint, color: ink }}
      >
        <span className="text-2xl font-extrabold">{group.activity}</span>
        {group.staff && (
          <span className="flex shrink-0 items-center gap-2">
            <Face
              personId={group.staff.id}
              name={group.staff.name}
              size="sm"
              ring={ink}
            />
            <span className="text-lg font-bold">{group.staff.name}</span>
          </span>
        )}
      </header>

      {group.service && (
        <p className="bg-slate-50 px-3 py-1.5 text-lg font-semibold text-slate-600">
          {serviceLabel[group.service as Service] ?? group.service}
        </p>
      )}

      <div className="flex flex-wrap gap-3 p-3">
        {group.members.map((m) => (
          <span key={m.id} className="flex w-16 flex-col items-center gap-1">
            <Face personId={m.id} name={m.name} size="md" ring={tint} />
            <span className="w-full truncate text-center text-sm font-semibold text-slate-700">
              {m.name}
            </span>
          </span>
        ))}
      </div>

      <div className="mt-auto px-3 pb-3">
        <div className="flex items-baseline justify-between">
          <span className="text-4xl font-extrabold tabular-nums text-slate-800">
            {left} min
          </span>
          <span className="text-sm text-slate-500">until {endLabel}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(100, Math.max(0, elapsed * 100))}%`,
              background: tint,
            }}
          />
        </div>
      </div>
    </section>
  );
}

function AwayCard({
  group,
  back,
  mins,
}: {
  group: RotationGroup;
  back: string;
  mins: number;
}) {
  const tint = group.staff?.color ?? "#64748b";
  return (
    <div
      data-away={group.activity}
      className="overflow-hidden rounded-xl border border-slate-700 bg-white"
    >
      <div
        className="px-2 py-1 text-sm font-bold"
        style={{ background: tint, color: textOn(tint) }}
      >
        {group.activity}
      </div>
      <div className="flex flex-wrap gap-1.5 p-2">
        {group.members.map((m) => (
          <Face key={m.id} personId={m.id} name={m.name} size="sm" />
        ))}
      </div>
      <p className="px-2 pb-1.5 text-xs font-semibold text-slate-500">
        back {back} · {Math.max(0, mins)}m
      </p>
    </div>
  );
}
