import { usePlanStore } from "../state/usePlanStore";
import { GOAL_ORDERS, type GoalOrder } from "../lib/goalOrder";

/**
 * How goal lists are ordered — set separately for the teacher's own
 * entry panel and for the para page.
 *
 * Two settings rather than one because the jobs differ: a para wants
 * whatever needs doing next, while the teacher is often working down
 * their own list. Both are offered the same three modes.
 */
export function GoalOrderSetting() {
  const goalOrder = usePlanStore((s) => s.goalOrder);
  const paraGoalOrder = usePlanStore((s) => s.paraGoalOrder);
  const setGoalOrder = usePlanStore((s) => s.setGoalOrder);
  const setParaGoalOrder = usePlanStore((s) => s.setParaGoalOrder);
  const configured = !!usePlanStore((s) => s.syncConfig);

  const pick = (
    value: GoalOrder,
    onChange: (v: GoalOrder) => void,
    attr: string,
  ) => (
    <select
      value={value}
      data-goal-order={attr}
      onChange={(e) => onChange(e.target.value as GoalOrder)}
      className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
    >
      {GOAL_ORDERS.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );

  const hint = (v: GoalOrder) =>
    GOAL_ORDERS.find((o) => o.key === v)?.hint ?? "";

  return (
    <section
      data-goal-order-panel
      className="mb-4 rounded-lg border border-slate-200 bg-white p-3"
    >
      <h2 className="mb-2 text-sm font-bold text-slate-800">
        🔢 Goal order
        <span className="ml-1 font-normal text-slate-500">
          — how the lists are sorted
        </span>
      </h2>
      <div className="flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 text-[11px] text-slate-500">
          My list (entering scores)
          {pick(goalOrder, setGoalOrder, "teacher")}
          <span className="max-w-[18rem] text-[11px] text-slate-400">
            {hint(goalOrder)}
          </span>
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-slate-500">
          The para page
          {pick(paraGoalOrder, setParaGoalOrder, "para")}
          <span className="max-w-[18rem] text-[11px] text-slate-400">
            {hint(paraGoalOrder)}
            {configured ? " Push to send this to the phones." : ""}
          </span>
        </label>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        "Fewest samples" counts scores from the last 30 days. Goals tied on
        one measure are separated by the other, then by your own order.
      </p>
    </section>
  );
}
