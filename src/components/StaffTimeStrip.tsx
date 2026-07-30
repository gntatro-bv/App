import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { BreakKind, DayKey } from "../types";
import { slotMinutes } from "../types";
import { MORSE_SEED } from "../lib/morseSeed";

const KIND_COLOR: Record<BreakKind, string> = {
  lunch: "#7dd3fc", // sky-300
  plan: "#c4b5fd", // violet-300
};

/** Required minutes: everyone gets a 30-min lunch; teacher also 60 plan. */
export function staffTimeMinutes(
  slots: (BreakKind | null)[] | undefined,
): { lunch: number; plan: number } {
  let lunch = 0;
  let plan = 0;
  (slots ?? []).forEach((s, i) => {
    if (s === "lunch") lunch += slotMinutes(i);
    if (s === "plan") plan += slotMinutes(i);
  });
  return { lunch, plan };
}

/**
 * Paintable strip under the schedule: one row per active staff member,
 * marking their lunch (everyone, 30 min) and plan (teacher, 60 min).
 */
export function StaffTimeStrip({ day }: { day: DayKey }) {
  const staff = usePlanStore((s) => s.staff);
  const staffTime = usePlanStore((s) => s.staffTime);
  const setStaffTimeSlot = usePlanStore((s) => s.setStaffTimeSlot);
  const [brush, setBrush] = useState<BreakKind | null>("lunch");
  const [painting, setPainting] = useState(false);

  const rows = staff.filter((s) => s.active);

  return (
    <section
      className="mt-4"
      onMouseUp={() => setPainting(false)}
      onMouseLeave={() => setPainting(false)}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Staff lunch & plan</h2>
        <div className="flex overflow-hidden rounded border border-slate-300 no-print">
          {(
            [
              ["lunch", "Lunch"],
              ["plan", "Plan (teacher)"],
              [null, "⌫ Clear"],
            ] as [BreakKind | null, string][]
          ).map(([k, label]) => (
            <button
              key={label}
              onClick={() => setBrush(k)}
              style={
                brush === k && k ? { backgroundColor: KIND_COLOR[k] } : undefined
              }
              className={`px-2.5 py-1 text-xs font-medium ${
                brush === k
                  ? k
                    ? "text-slate-900"
                    : "bg-slate-800 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <a
          href="#/breaks"
          className="ml-auto rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 no-print"
        >
          📋 Break log (for admin)
        </a>
      </div>

      <div className="overflow-auto rounded border border-slate-300 bg-white">
        <table
          className="w-full border-collapse text-[10px]"
          style={{ userSelect: "none" }}
        >
          <thead>
            <tr className="bg-slate-700 text-white">
              <th className="sticky left-0 z-10 w-24 border border-slate-600 bg-slate-700 p-1 text-left">
                Staff
              </th>
              {MORSE_SEED.slotTimes.map((t, i) => (
                <th
                  key={i}
                  className="border border-slate-600 p-0.5 font-normal"
                  title={t}
                >
                  {/* Label the :00 and :30 blocks (plus the 8:40 start of
                      the day); :15 and :45 stay as the small blank ones. */}
                  {i === 0 || i % 2 === 1 ? t.split("-")[0] : ""}
                </th>
              ))}
              <th className="w-32 border border-slate-600 p-1">Minutes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((member) => {
              const slots = staffTime[day]?.[member.id] ?? [];
              const mins = staffTimeMinutes(slots);
              // Half-time paras get no duty-free lunch, so there's nothing
              // to fall short of.
              const needsLunch = !member.noLunch;
              const lunchOk = mins.lunch >= 30;
              const planOk = !member.isTeacher || mins.plan >= 60;
              return (
                <tr key={member.id}>
                  <td
                    className="sticky left-0 z-10 border border-slate-500 p-1 font-semibold"
                    style={{ backgroundColor: member.color }}
                  >
                    {member.name}
                    {member.isTeacher ? " ★" : ""}
                  </td>
                  {MORSE_SEED.slotTimes.map((t, slot) => {
                    const kind = slots[slot] ?? null;
                    return (
                      <td
                        key={slot}
                        title={`${t}${kind ? ` — ${kind}` : ""}`}
                        onMouseDown={() => {
                          setPainting(true);
                          setStaffTimeSlot(day, member.id, slot, brush);
                        }}
                        onMouseEnter={() => {
                          if (painting)
                            setStaffTimeSlot(day, member.id, slot, brush);
                        }}
                        style={
                          kind
                            ? { backgroundColor: KIND_COLOR[kind] }
                            : undefined
                        }
                        className="h-5 cursor-pointer border border-slate-500 hover:outline hover:outline-1 hover:outline-indigo-400"
                      />
                    );
                  })}
                  <td className="border border-slate-500 p-1 text-center text-[10px] tabular-nums">
                    {needsLunch ? (
                      <span
                        className={
                          lunchOk ? "text-green-700" : "font-bold text-rose-700"
                        }
                      >
                        L {mins.lunch}/30{lunchOk ? "✓" : "⚠"}
                      </span>
                    ) : (
                      <span
                        className="text-slate-500"
                        title="No duty-free lunch for this para — nothing is scheduled and nothing is owed."
                      >
                        {mins.lunch > 0 ? `L ${mins.lunch}` : "no lunch"}
                      </span>
                    )}
                    {member.isTeacher && (
                      <span
                        className={`ml-1.5 ${
                          planOk ? "text-green-700" : "font-bold text-rose-700"
                        }`}
                      >
                        P {mins.plan}/60{planOk ? "✓" : "⚠"}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-slate-500 no-print">
        Pick Lunch or Plan, then click/drag across a row. Paras with 🍎
        Lunch checked in Staff &amp; colors need 30 lunch minutes; you need
        30 lunch + 60 plan. Shortfalls show ⚠ and feed the break log.
      </p>
    </section>
  );
}
