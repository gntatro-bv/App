import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import { PersonAvatar } from "../PersonAvatar";

/*
 * Deliberately smaller and further down the board than the students: adults are a
 * different kind of thing, and a child scanning for their own face should not land
 * here first.
 */
export function StaffRow() {
  const adults = useClassStore((s) => s.adults);
  const staffOut = useTodayStore((s) => s.staffOut);
  const toggleStaffOut = useTodayStore((s) => s.toggleStaffOut);

  if (adults.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-300 bg-slate-200/60 p-5">
      <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-slate-600">
        Grown-ups today
      </h2>
      <div className="flex flex-wrap gap-3">
        {adults.map((adult) => {
          const out = Boolean(staffOut[adult.id]);
          return (
            <button
              key={adult.id}
              onClick={() => toggleStaffOut(adult.id)}
              aria-pressed={!out}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition active:scale-[0.98] ${
                out ? "bg-slate-300/70" : "bg-white shadow-sm"
              }`}
            >
              <PersonAvatar person={adult} size="sm" muted={out} />
              <span>
                <span
                  className={`block text-lg font-semibold ${out ? "text-slate-500" : ""}`}
                >
                  {adult.name}
                </span>
                <span
                  className={`block text-sm font-medium ${
                    out ? "text-slate-500" : "text-green-700"
                  }`}
                >
                  {out ? "Out today" : "In"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
