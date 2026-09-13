import { useState } from "react";
import type { PersonKind } from "../../types";
import { useClassStore } from "../../state/useClassStore";
import { PhotoPicker } from "./PhotoPicker";

export function RosterEditor({
  kind,
  title,
  hint,
}: {
  kind: PersonKind;
  title: string;
  hint: string;
}) {
  const people = useClassStore((s) => (kind === "student" ? s.students : s.adults));
  const addPerson = useClassStore((s) => s.addPerson);
  const renamePerson = useClassStore((s) => s.renamePerson);
  const removePerson = useClassStore((s) => s.removePerson);
  const [draft, setDraft] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const submit = () => {
    const names = draft
      .split(/[\n,]/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    for (const name of names) addPerson(kind, name);
    setDraft("");
  };

  return (
    <section className="card-surface space-y-4 p-6">
      <div>
        <h2 className="text-board font-semibold">
          {title} ({people.length})
        </h2>
        <p className="text-slate-600">{hint}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="One name per line, or separated by commas"
          rows={2}
          className="min-w-[18rem] flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-board"
        />
        <button
          onClick={submit}
          className="touch-target rounded-2xl bg-slate-900 px-7 py-3 text-board font-medium text-white"
        >
          Add
        </button>
      </div>

      <ul className="divide-y divide-slate-200">
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-4 py-3">
            <input
              value={person.name}
              onChange={(e) => renamePerson(person.id, e.target.value)}
              aria-label="Name"
              className="min-w-[10rem] flex-1 rounded-2xl border border-slate-300 px-4 py-2 text-board"
            />
            <PhotoPicker person={person} />
            {confirmId === person.id ? (
              <span className="flex gap-2">
                <button
                  onClick={() => {
                    removePerson(person.id);
                    setConfirmId(null);
                  }}
                  className="rounded-xl bg-red-600 px-4 py-2 font-medium text-white"
                >
                  Really remove
                </button>
                <button
                  onClick={() => setConfirmId(null)}
                  className="rounded-xl bg-slate-100 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                onClick={() => setConfirmId(person.id)}
                className="rounded-xl bg-slate-100 px-4 py-2 font-medium text-slate-600"
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
