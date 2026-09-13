import type { Block, Person, Station } from "../../types";
import { colorSet } from "../../lib/colors";
import { blockProgress, formatTime, minutesLeft, parseTime } from "../../lib/schedule";
import { PersonAvatar } from "../PersonAvatar";
import { StationFace } from "./StationFace";

function Countdown({ block, nowMinutes }: { block: Block; nowMinutes: number }) {
  const left = minutesLeft(block, nowMinutes);
  const pct = Math.round(blockProgress(block, nowMinutes) * 100);
  const urgent = left <= 2;

  return (
    <div data-testid="countdown" className="mt-auto">
      <div className="flex items-baseline justify-between gap-3">
        <span
          className={`text-board-lg font-bold tabular-nums ${
            urgent ? "text-red-600" : "text-slate-900"
          }`}
        >
          {left < 1 ? "Time!" : `${Math.ceil(left)} min`}
        </span>
        <span className="text-lg font-medium text-slate-500">
          until {formatTime(parseTime(block.end))}
        </span>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full ${urgent ? "bg-red-500" : "bg-slate-700"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** A block happening in your room. Full detail — this is the three-quarters side. */
export function BlockPanel({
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
  const title = block.label || station?.name || "No place set";

  return (
    <div
      className={`flex min-h-0 flex-col overflow-hidden rounded-3xl border-4 bg-white ${tone.border}`}
    >
      {/* The place gets the whole width; who has them sits below, so a long
          station name is never truncated to make room for a name. */}
      <div className={`${tone.solid} flex items-center gap-4 px-5 py-3`}>
        <StationFace station={station} size="sm" />
        <span data-testid="block-title" className="min-w-0 flex-1 text-board-lg font-bold leading-tight">
          {title}
        </span>
      </div>

      {(station?.activity || leaders.length > 0) && (
        <div
          className={`${tone.soft} flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-5 py-2`}
        >
          {station?.activity && (
            <span className="text-board leading-snug text-slate-700">
              {station.activity}
            </span>
          )}
          <span className="ml-auto flex flex-wrap items-center gap-4">
            {leaders.map((leader) => (
              <span key={leader.id} className="flex items-center gap-2">
                <PersonAvatar person={leader} size="sm" />
                <span className="text-board font-bold">{leader.name}</span>
              </span>
            ))}
          </span>
        </div>
      )}

      <div className="flex flex-1 flex-wrap content-center items-center gap-x-4 gap-y-3 overflow-hidden px-5 py-3">
        {members.map((m) => (
          <span key={m.id} className="flex w-[6.5rem] flex-col items-center gap-1.5">
            <PersonAvatar person={m} size="md" />
            <span
              data-member={m.name}
              className="w-full truncate text-center text-xl font-semibold"
            >
              {m.name}
            </span>
          </span>
        ))}
        {members.length === 0 && (
          <span className="text-board text-slate-400">Nobody in this block</span>
        )}
      </div>

      <div className="px-5 pb-4">
        <Countdown block={block} nowMinutes={nowMinutes} />
      </div>
    </div>
  );
}
