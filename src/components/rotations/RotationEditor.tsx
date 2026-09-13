import { useState } from "react";
import { navigate } from "../../App";
import { weekdayOf } from "../../lib/schedule";
import type { Weekday } from "../../types";
import { StationEditor } from "./StationEditor";
import { ScheduleEditor } from "./ScheduleEditor";
import { WarningsPanel } from "./WarningsPanel";

const TABS = [
  { key: "schedule", label: "Schedule" },
  { key: "stations", label: "Places" },
  { key: "warnings", label: "Check" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function RotationEditor() {
  const [tab, setTab] = useState<TabKey>("schedule");
  const [weekday, setWeekday] = useState<Weekday>(
    () => weekdayOf(new Date()) ?? 1,
  );

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5 p-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => navigate("/")}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          ← Home
        </button>
        <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key}
              className={`touch-target rounded-xl px-6 py-3 text-board font-medium ${
                tab === t.key ? "bg-slate-900 text-white" : "text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <button
          onClick={() => navigate("/rotations")}
          className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
        >
          Show the board →
        </button>
      </header>

      {tab === "schedule" && (
        <ScheduleEditor weekday={weekday} onWeekdayChange={setWeekday} />
      )}
      {tab === "stations" && <StationEditor />}
      {tab === "warnings" && <WarningsPanel />}
    </div>
  );
}
