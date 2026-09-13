import type { Block, Person, Station } from "../../types";
import { colorSet } from "../../lib/colors";
import { formatTime, minutesLeft, parseTime } from "../../lib/schedule";
import { PersonAvatar } from "../PersonAvatar";
import { StationFace } from "./StationFace";

/*
 * The right-hand quarter: everyone who is not in this room. Compact, because
 * you mostly need to know who is gone and when they are back — the detail
 * belongs to whoever has them. A speech slot is just a block with one child in
 * it, so it renders here like any other away block, only smaller.
 */
export function AwayCard({
  block,
  station,
  leaders,
  members,
  nowMinutes,
}: {
  block: Block;
  station: Station | null;
  leaders: Person[];
  members: Person[];
  nowMinutes: number;
}) {
  const tone = colorSet(station?.colorKey);
  const left = minutesLeft(block, nowMinutes);
  const solo = members.length === 1;
  const title = block.label || station?.name || "Out of the room";
  const withWhom = block.providerId ?? leaders.map((l) => l.name).join(", ");

  return (
    <div
      className={`flex ${solo ? "shrink-0" : "min-h-0 flex-1"} flex-col overflow-hidden rounded-2xl border-2 border-slate-300 bg-white`}
    >
      <div className={`${tone.solid} flex items-center gap-2 px-3 py-1.5`}>
        <StationFace station={station} size="sm" />
        <span className="truncate text-xl font-bold">{title}</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
        {members.map((m) => (
          <span key={m.id} className="flex items-center gap-1.5">
            <PersonAvatar person={m} size="xs" />
            {solo && <span className="text-xl font-bold">{m.name}</span>}
          </span>
        ))}
      </div>

      {withWhom && (
        <div className="truncate px-3 text-base text-slate-600">with {withWhom}</div>
      )}

      <div className="mt-auto px-3 py-2 text-base font-semibold text-slate-500">
        back {formatTime(parseTime(block.end))} · {Math.ceil(left)}m
      </div>
    </div>
  );
}
