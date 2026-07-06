import { usePlanStore } from "../state/usePlanStore";
import type { DayKey } from "../types";

interface Props {
  planId: string;
  day: DayKey;
}

/** Tap a student to mark them absent for the day (greys them everywhere). */
export function AbsenceChips({ planId, day }: Props) {
  const students = usePlanStore((s) => s.students);
  const plan = usePlanStore((s) => s.plans.find((p) => p.id === planId));
  const toggleAbsent = usePlanStore((s) => s.toggleAbsent);
  if (!plan || students.length === 0) return null;
  const absent = plan.absences?.[day] ?? [];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Absent today:
      </span>
      {students.map((st) => {
        const isAbsent = absent.includes(st.id);
        return (
          <button
            key={st.id}
            onClick={() => toggleAbsent(planId, day, st.id)}
            title={isAbsent ? `${st.name} is absent — tap to undo` : `Mark ${st.name} absent`}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
              isAbsent
                ? "border-rose-400 bg-rose-100 text-rose-700 line-through"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {st.name}
          </button>
        );
      })}
    </div>
  );
}
