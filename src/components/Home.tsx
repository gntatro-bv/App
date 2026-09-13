import { navigate } from "../App";
import { longDate, todayIso, weekdaysBetween } from "../lib/date";
import { useClassStore } from "../state/useClassStore";
import { useTodayStore } from "../state/useTodayStore";

function Tile({
  title,
  detail,
  emoji,
  onClick,
  tone,
}: {
  title: string;
  detail: string;
  emoji: string;
  onClick: () => void;
  tone: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`${tone} touch-target flex flex-1 flex-col items-start justify-between rounded-3xl p-8 text-left shadow-sm transition active:scale-[0.99]`}
    >
      <span className="text-6xl" aria-hidden>
        {emoji}
      </span>
      <span className="mt-6">
        <span className="block text-board-lg font-bold">{title}</span>
        <span className="mt-1 block text-board opacity-80">{detail}</span>
      </span>
    </button>
  );
}

export function Home() {
  const students = useClassStore((s) => s.students);
  const stations = useClassStore((s) => s.stations);
  const blocks = useClassStore((s) => s.schedule.blocks.length);
  const schoolYearStart = useClassStore((s) => s.settings.schoolYearStart);
  const present = useTodayStore((s) => s.present);

  const today = todayIso();
  const hereCount = Object.values(present).filter((v) => v === "here").length;
  const marked = Object.keys(present).length;
  const schoolDay = weekdaysBetween(schoolYearStart, today);

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-6 p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-board-lg font-bold">{longDate(today)}</h1>
          <p className="mt-1 text-board text-slate-500">
            {schoolDay > 0 ? `School day ${schoolDay}` : "Set your first day of school in Setup"}
          </p>
        </div>
        <button
          onClick={() => navigate("/setup")}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          Setup
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-6 md:flex-row">
        <Tile
          emoji="🙋"
          title="Morning meeting"
          detail={
            students.length === 0
              ? "Add your class first"
              : `${hereCount} here · ${students.length - marked} not marked`
          }
          tone="bg-white text-slate-900"
          onClick={() => navigate("/meeting")}
        />
        <Tile
          emoji="⏱️"
          title="Who's where"
          detail={
            blocks === 0
              ? "Build your schedule first"
              : `${blocks} blocks · ${stations.length} places`
          }
          tone="bg-slate-900 text-white"
          onClick={() => navigate(blocks === 0 ? "/rotations/edit" : "/rotations")}
        />
      </div>

      {students.length === 0 && (
        <p className="text-center text-board text-slate-500">
          Nothing here yet — open Setup to add your class, or load an example one to
          look around.
        </p>
      )}
    </div>
  );
}
