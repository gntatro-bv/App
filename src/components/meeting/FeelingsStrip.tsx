import { FEELINGS } from "../../lib/catalog";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import { PersonAvatar } from "../PersonAvatar";

/** The room at a glance: who picked what, not just how many. */
export function FeelingsStrip() {
  const students = useClassStore((s) => s.students);
  const feelings = useTodayStore((s) => s.feelings);

  const byId = new Map(students.map((s) => [s.id, s]));
  const used = FEELINGS.map((f) => ({
    ...f,
    people: Object.entries(feelings)
      .filter(([, key]) => key === f.key)
      .map(([id]) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p)),
  })).filter((f) => f.people.length > 0);

  if (used.length === 0) {
    return (
      <section className="card-surface p-6">
        <h2 className="text-board font-semibold text-slate-500">
          Feelings check-in — nobody has checked in yet
        </h2>
      </section>
    );
  }

  return (
    <section className="card-surface p-6">
      <h2 className="mb-4 text-board font-semibold">How we&apos;re feeling</h2>
      <div className="flex flex-wrap gap-4">
        {used.map((f) => (
          <div
            key={f.key}
            className="flex min-w-[12rem] flex-1 items-center gap-4 rounded-2xl bg-slate-100 p-4"
          >
            <span className="text-5xl" aria-hidden>
              {f.emoji}
            </span>
            <div className="min-w-0">
              <div className="text-board font-bold">
                {f.people.length} {f.label.toLowerCase()}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {f.people.map((p) => (
                  <PersonAvatar key={p.id} person={p} size="xs" />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
