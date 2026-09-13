import { computeWarnings, studentMinuteTotals } from "../../lib/warnings";
import { useClassStore } from "../../state/useClassStore";
import { PersonAvatar } from "../PersonAvatar";

/**
 * The scheduler's checks, brought across: IEP service minutes against target,
 * children in two places, 1:1 cover, room changes, and the adults' lunch,
 * consecutive-time and daily limits.
 *
 * Everything is opt-in. A student with no plan and an adult with no rules are
 * silent, so this stays empty until you actually enter the paperwork.
 */
export function WarningsPanel() {
  const students = useClassStore((s) => s.students);
  const adults = useClassStore((s) => s.adults);
  const stations = useClassStore((s) => s.stations);
  const schedule = useClassStore((s) => s.schedule);

  const warnings = computeWarnings(schedule, { students, adults }, stations);
  const errors = warnings.filter((w) => w.severity === "error");
  const cautions = warnings.filter((w) => w.severity === "warn");
  const planned = students.filter((s) => s.plan);

  return (
    <div className="space-y-4">
      {warnings.length === 0 ? (
        <p className="card-surface p-6 text-board text-green-800">
          Nothing to flag.
          {planned.length === 0 &&
            " Nobody has IEP minutes entered yet, so service minutes are not being checked."}
        </p>
      ) : (
        <>
          {errors.length > 0 && (
            <section className="card-surface p-6">
              <h2 className="mb-3 text-board font-semibold text-red-800">
                {errors.length} to fix
              </h2>
              <ul className="space-y-2">
                {errors.map((w) => (
                  <li key={w.id} className="rounded-xl bg-red-50 px-4 py-3 text-red-900">
                    {w.message}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {cautions.length > 0 && (
            <section className="card-surface p-6">
              <h2 className="mb-3 text-board font-semibold text-amber-800">
                {cautions.length} worth a look
              </h2>
              <ul className="space-y-2">
                {cautions.map((w) => (
                  <li key={w.id} className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
                    {w.message}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {planned.length > 0 && (
        <section className="card-surface p-6">
          <h2 className="mb-4 text-board font-semibold">Weekly service minutes</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Gen-Ed</th>
                  <th className="py-2 pr-4">SpEd</th>
                  <th className="py-2 pr-4">Speech</th>
                  <th className="py-2">OT</th>
                </tr>
              </thead>
              <tbody>
                {planned.map((student) => {
                  const totals = studentMinuteTotals(schedule, student.id, stations);
                  const iep = student.plan!.iep;
                  const cell = (actual: number, target: number) => (
                    <td className="py-2 pr-4 tabular-nums">
                      <span
                        className={
                          actual < target
                            ? "font-semibold text-red-700"
                            : actual > target
                              ? "font-semibold text-amber-700"
                              : "text-slate-700"
                        }
                      >
                        {actual}
                      </span>
                      <span className="text-slate-400"> / {target}</span>
                    </td>
                  );
                  return (
                    <tr key={student.id} className="border-t border-slate-200">
                      <td className="flex items-center gap-2 py-2 pr-4 font-medium">
                        <PersonAvatar person={student} size="xs" />
                        {student.name}
                      </td>
                      {cell(totals["gen-ed"], iep.genEdMinutesWeek)}
                      {cell(totals.sped, iep.spedMinutesWeek)}
                      {cell(totals.speech, iep.speechMinutesWeek)}
                      {cell(totals.ot, iep.otMinutesWeek)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
