import { useState } from "react";
import type { Block } from "../../types";
import { WEEKDAYS, describeIssue, type ScheduleIssue } from "../../lib/schedule";
import { colorSet } from "../../lib/colors";
import { useClassStore } from "../../state/useClassStore";
import { PersonAvatar } from "../PersonAvatar";
import { StationFace } from "./StationFace";

export function BlockRow({
  block,
  issues,
  warnings,
}: {
  block: Block;
  issues: ScheduleIssue[];
  warnings: string[];
}) {
  const stations = useClassStore((s) => s.stations);
  const adults = useClassStore((s) => s.adults);
  const students = useClassStore((s) => s.students);
  const providers = useClassStore((s) => s.schedule.providers);
  const updateBlock = useClassStore((s) => s.updateBlock);
  const removeBlock = useClassStore((s) => s.removeBlock);
  const toggleBlockStudent = useClassStore((s) => s.toggleBlockStudent);
  const toggleBlockLeader = useClassStore((s) => s.toggleBlockLeader);
  const [pickingStudents, setPickingStudents] = useState(false);

  const station = stations.find((s) => s.id === block.stationId) ?? null;
  const tone = colorSet(station?.colorKey);
  const chosen = students.filter((s) => block.studentIds.includes(s.id));
  const bad = issues.length > 0 || warnings.length > 0;

  const toggleDay = (day: (typeof WEEKDAYS)[number]["key"]) => {
    const has = block.weekdays.includes(day);
    updateBlock(block.id, {
      weekdays: has
        ? block.weekdays.filter((d) => d !== day)
        : [...block.weekdays, day].sort(),
    });
  };

  return (
    <div
      className={`${tone.soft} ${bad ? "border-red-500" : tone.border} space-y-3 rounded-2xl border-2 p-4`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="time"
          value={block.start}
          onChange={(e) => updateBlock(block.id, { start: e.target.value })}
          aria-label="Start time"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xl"
        />
        <span className="text-slate-500">to</span>
        <input
          type="time"
          value={block.end}
          onChange={(e) => updateBlock(block.id, { end: e.target.value })}
          aria-label="End time"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xl"
        />

        <StationFace station={station} size="sm" />
        <select
          value={block.stationId ?? ""}
          onChange={(e) => updateBlock(block.id, { stationId: e.target.value || null })}
          aria-label="Place"
          className="min-w-[12rem] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xl"
        >
          <option value="">Choose a place</option>
          {stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.emoji} {s.name}
              {s.inRoom ? "" : " (out of the room)"}
            </option>
          ))}
        </select>

        {(station?.kind === "ot" || station?.kind === "speech") && (
          <select
            value={block.providerId ?? ""}
            onChange={(e) => updateBlock(block.id, { providerId: e.target.value || null })}
            aria-label="Provider"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xl"
          >
            <option value="">No provider</option>
            {providers.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={() => removeBlock(block.id)}
          aria-label="Remove this block"
          className="ml-auto rounded-xl bg-white px-4 py-2 font-medium text-red-700 shadow-sm"
        >
          Remove
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-slate-600">Who has them</span>
        {adults.map((a) => {
          const on = block.leaderIds.includes(a.id);
          return (
            <button
              key={a.id}
              onClick={() => toggleBlockLeader(block.id, a.id)}
              aria-pressed={on}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 font-semibold ${
                on ? "bg-slate-900 text-white" : "bg-white text-slate-500 shadow-sm"
              }`}
            >
              <PersonAvatar person={a} size="xs" />
              {a.name}
            </button>
          );
        })}
        {adults.length === 0 && (
          <span className="text-slate-400">Add grown-ups in Setup first</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-slate-600">
          {chosen.length} student{chosen.length === 1 ? "" : "s"}
        </span>
        {chosen.map((s) => (
          <span key={s.id} className="flex items-center gap-1.5 rounded-xl bg-white px-2 py-1 shadow-sm">
            <PersonAvatar person={s} size="xs" />
            <span className="font-medium">{s.name}</span>
          </span>
        ))}
        <button
          onClick={() => setPickingStudents((v) => !v)}
          className="rounded-xl bg-slate-900 px-4 py-2 font-medium text-white"
        >
          {pickingStudents ? "Done choosing" : "Choose students"}
        </button>
      </div>

      {pickingStudents && (
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-3 sm:grid-cols-5 lg:grid-cols-8">
          {students.map((s) => {
            const on = block.studentIds.includes(s.id);
            return (
              <button
                key={s.id}
                onClick={() => toggleBlockStudent(block.id, s.id)}
                aria-pressed={on}
                className={`flex flex-col items-center gap-1 rounded-xl p-2 ${
                  on ? "bg-slate-100 ring-2 ring-slate-900/30" : "opacity-45"
                }`}
              >
                <PersonAvatar person={s} size="xs" muted={!on} />
                <span className="w-full truncate text-center text-sm font-medium">
                  {s.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-slate-600">Runs on</span>
        {WEEKDAYS.map((d) => {
          const on = block.weekdays.includes(d.key);
          return (
            <button
              key={d.key}
              onClick={() => toggleDay(d.key)}
              aria-pressed={on}
              className={`rounded-xl px-4 py-2 font-semibold ${
                on ? "bg-slate-900 text-white" : "bg-white text-slate-500 shadow-sm"
              }`}
            >
              {d.short}
            </button>
          );
        })}
      </div>

      {(issues.length > 0 || warnings.length > 0) && (
        <p className="rounded-xl bg-red-600 px-3 py-2 font-semibold text-white">
          {[...issues.map(describeIssue), ...warnings].join(" · ")}
        </p>
      )}
    </div>
  );
}
