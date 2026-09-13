import { useState } from "react";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import { PersonAvatar } from "../PersonAvatar";
import { uid } from "../../lib/id";

/*
 * Children answer inside their own check-in sheet, where the app knows who is
 * tapping. This panel is the tally — and the ten-second edit box for tomorrow's
 * question.
 */
export function QuestionOfDay() {
  const question = useClassStore((s) => s.question);
  const setQuestion = useClassStore((s) => s.setQuestion);
  const students = useClassStore((s) => s.students);
  const answers = useTodayStore((s) => s.answers);
  const [editing, setEditing] = useState(false);

  const byId = new Map(students.map((s) => [s.id, s]));
  const tallies = question.choices.map((choice) => ({
    choice,
    people: Object.entries(answers)
      .filter(([, id]) => id === choice.id)
      .map(([studentId]) => byId.get(studentId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p)),
  }));

  return (
    <section className="card-surface p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 className="text-board font-semibold">
          {question.prompt || "Question of the day"}
        </h2>
        <button
          onClick={() => setEditing((v) => !v)}
          className="touch-target rounded-2xl bg-slate-100 px-5 py-3 text-base font-medium"
        >
          {editing ? "Done" : "Edit question"}
        </button>
      </div>

      {editing ? (
        <div className="space-y-3">
          <input
            value={question.prompt}
            onChange={(e) => setQuestion({ prompt: e.target.value })}
            placeholder="What should we ask today?"
            className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-board"
          />
          {question.choices.map((choice, i) => (
            <div key={choice.id} className="flex gap-3">
              <input
                value={choice.emoji}
                onChange={(e) => {
                  const choices = question.choices.slice();
                  choices[i] = { ...choice, emoji: e.target.value };
                  setQuestion({ choices });
                }}
                aria-label="Choice emoji"
                className="w-20 rounded-2xl border border-slate-300 px-3 py-3 text-center text-2xl"
              />
              <input
                value={choice.label}
                onChange={(e) => {
                  const choices = question.choices.slice();
                  choices[i] = { ...choice, label: e.target.value };
                  setQuestion({ choices });
                }}
                aria-label="Choice label"
                className="flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-board"
              />
              <button
                onClick={() =>
                  setQuestion({
                    choices: question.choices.filter((c) => c.id !== choice.id),
                  })
                }
                className="rounded-2xl bg-slate-100 px-5 py-3 font-medium text-slate-600"
              >
                Remove
              </button>
            </div>
          ))}
          {question.choices.length < 4 && (
            <button
              onClick={() =>
                setQuestion({
                  choices: [
                    ...question.choices,
                    { id: uid(), label: "New choice", emoji: "⭐" },
                  ],
                })
              }
              className="rounded-2xl bg-slate-900 px-5 py-3 font-medium text-white"
            >
              Add choice
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tallies.map(({ choice, people }) => (
            <div key={choice.id} className="rounded-2xl bg-slate-100 p-4">
              <div className="flex items-center gap-3">
                <span className="text-5xl" aria-hidden>
                  {choice.emoji}
                </span>
                <div>
                  <div className="text-board font-bold">{people.length}</div>
                  <div className="text-slate-600">{choice.label}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {people.map((p) => (
                  <PersonAvatar key={p.id} person={p} size="xs" />
                ))}
              </div>
            </div>
          ))}
          {tallies.length === 0 && (
            <p className="text-slate-500">
              No choices yet — tap Edit question to add some.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
