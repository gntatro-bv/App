import { useEffect, useMemo, useState } from "react";
import { dayLabel } from "../lib/days";
import { serviceLabel, textOn } from "../lib/colors";
import type { Service } from "../types";
import type { ClassData } from "../lib/classData";
import {
  clockOf,
  rotationAt,
  slotAt,
  slotRange,
  type RotationGroup,
  type RotationPart,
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
export function RotationBoard({ data }: { data: ClassData }) {
  const [now, setNow] = useState(() => new Date());
  const [preview, setPreview] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const { day, schedule, students, staff, absentIds, rules } = data;
  const liveSlot = slotAt(now);
  const slot = preview ?? liveSlot;

  const view = useMemo(
    () =>
      slot < 0
        ? null
        : rotationAt({ students, staff, schedule, absentIds, rules }, day, slot),
    [students, staff, schedule, absentIds, rules, day, slot],
  );

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const secs = now.getSeconds();
  const [slotFrom] = slot >= 0 ? slotRange(slot) : [0];
  const previewing = preview !== null && preview !== liveSlot;
  /**
   * A card runs to the end of its FIRST part to finish, which may be
   * several slots further on than the one we are standing in.
   *
   * While previewing another block the clock is not in it, so counting
   * down from now would report the time until a lesson that has not
   * started — the card shows how long the block runs instead.
   */
  const timing = (g: RotationGroup) => {
    const from = slotRange(g.from)[0];
    const to = slotRange(g.to - 1)[1];
    return {
      previewing,
      left: previewing
        ? to - from
        : Math.max(0, to - nowMins - (secs > 0 ? 1 : 0)),
      elapsed: previewing || to <= from ? 0 : (nowMins - from) / (to - from),
      endLabel: previewing ? `${clockOf(from)} – ${clockOf(to)}` : clockOf(to),
    };
  };

  const clock = now.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  }).toLowerCase().replace(" ", "");

  return (
    <>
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
    </>
  );
}

function GroupCard({
  group,
  left,
  elapsed,
  endLabel,
  previewing,
}: {
  group: RotationGroup;
  left: number;
  elapsed: number;
  endLabel: string;
  previewing: boolean;
}) {
  // The adult's colour IS the card's colour — except for speech, OT and
  // PT, which are the schedule's orange wherever they appear. Either way
  // it is the language the board and the printed sheet already use, so
  // nobody learns a second scheme.
  const tint = group.color;
  const ink = textOn(tint);
  const split = group.parts.length > 1;
  // Only worth printing an end per part when they actually differ —
  // otherwise it repeats the card's own countdown on every row.
  const staggered =
    new Set(group.parts.map((p) => p.to)).size > 1;
  return (
    <section
      data-group={group.parts.map((p) => p.activity).join(" + ")}
      data-parts={group.parts.length}
      className="flex flex-col overflow-hidden rounded-2xl border-2 bg-white"
      style={{ borderColor: tint }}
    >
      {/* One adult, one heading. What they are running goes inside. */}
      <header
        className="flex items-center justify-between gap-2 px-3 py-2"
        style={{ background: tint, color: ink }}
      >
        {group.staff ? (
          <span className="flex items-center gap-2">
            <Face
              personId={group.staff.id}
              name={group.staff.name}
              size="sm"
              ring={ink}
            />
            <span className="text-2xl font-extrabold">{group.staff.name}</span>
          </span>
        ) : (
          <span className="text-2xl font-extrabold">
            {group.parts[0]?.activity ?? ""}
          </span>
        )}
        {split && (
          <span
            className="rounded-full px-2 py-0.5 text-sm font-bold"
            style={{ background: ink, color: tint }}
          >
            {group.parts.length} groups
          </span>
        )}
      </header>

      <div className="flex flex-1 flex-col divide-y divide-slate-200">
        {group.parts.map((part) => (
          <Part
            key={part.key}
            part={part}
            tint={tint}
            showActivity={!!group.staff}
            showEnd={staggered}
          />
        ))}
      </div>

      <div className="mt-auto border-t-2 px-3 pb-3 pt-2" style={{ borderColor: tint }}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-4xl font-extrabold tabular-nums text-slate-800">
            {left} min
          </span>
          <span className="text-sm text-slate-500">
            {previewing ? endLabel : `until ${endLabel}`}
          </span>
        </div>
        {!previewing && (
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, elapsed * 100))}%`,
                background: tint,
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

/** One activity inside a card: what it is, and who is on it. */
function Part({
  part,
  tint,
  showActivity,
  showEnd,
}: {
  part: RotationPart;
  tint: string;
  showActivity: boolean;
  showEnd: boolean;
}) {
  return (
    <div data-part={part.activity} className="p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex flex-wrap items-baseline gap-x-2">
          {showActivity && (
            <span className="text-xl font-bold text-slate-800">
              {part.activity}
            </span>
          )}
          {part.service && (
            <span className="text-base font-semibold text-slate-500">
              {serviceLabel[part.service as Service] ?? part.service}
            </span>
          )}
        </span>
        {showEnd && (
          <span className="text-sm text-slate-400">
            to {clockOf(slotRange(part.to - 1)[1])}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        {part.members.map((m) => (
          <span key={m.id} className="flex w-20 flex-col items-center gap-1">
            <Face personId={m.id} name={m.name} size="md" ring={tint} />
            {/* Wrap rather than truncate: a name cut to "Barthol…" is no
                use on a wall, and a second line costs nothing. */}
            <span className="w-full break-words text-center text-sm font-semibold leading-tight text-slate-700">
              {m.name}
            </span>
          </span>
        ))}
      </div>
    </div>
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
  const tint = group.color;
  return (
    <div
      data-away={group.parts.map((p) => p.activity).join(" + ")}
      className="overflow-hidden rounded-xl border border-slate-700 bg-white"
    >
      <div
        className="px-2 py-1 text-sm font-bold"
        style={{ background: tint, color: textOn(tint) }}
      >
        {group.parts.map((p) => p.activity).join(" · ")}
        {group.staff ? ` — ${group.staff.name}` : ""}
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-1 p-2">
        {group.members.map((m) => (
          <span key={m.id} className="flex items-center gap-1.5">
            <Face personId={m.id} name={m.name} size="sm" />
            <span className="text-sm font-semibold text-slate-700">
              {m.name}
            </span>
          </span>
        ))}
      </div>
      <p className="px-2 pb-1.5 text-xs font-semibold text-slate-500">
        back {back} · {Math.max(0, mins)}m
      </p>
    </div>
  );
}
