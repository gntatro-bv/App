import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { SEQ_95 } from "../lib/literacySeed";
import { cardsInPlay } from "../lib/literacyQueue";
import type { LitSkill } from "../types/literacy";
import { LiteracyDrillSettings, LiteracyWordBank } from "./LiteracyWordBank";

/**
 * The scope and sequence, and how far along it the class is working.
 *
 * The order of the list IS the sequence, so the page shows it as one
 * numbered column rather than a form — a teacher reading it should see
 * the same thing they see on the printed checklist.
 *
 * The pointer is the point of the page: everything up to and including
 * the marked skill is in play, and the drills read nothing else.
 */
export function LiteracyView() {
  const skills = usePlanStore((s) => s.litSkills);
  const setLitSkills = usePlanStore((s) => s.setLitSkills);
  const updateLitSkill = usePlanStore((s) => s.updateLitSkill);
  const moveLitSkill = usePlanStore((s) => s.moveLitSkill);
  const removeLitSkill = usePlanStore((s) => s.removeLitSkill);
  const addLitSkill = usePlanStore((s) => s.addLitSkill);
  const courses = usePlanStore((s) => s.courses);
  const setLitPointer = usePlanStore((s) => s.setLitPointer);

  /**
   * The sequence is the teacher's, one of it; the pointer belongs to a
   * course, because a course is the group. Opened from a course, this
   * page marks that course's pointer. Opened on its own it is just the
   * sequence, and marking a step previews what would be in play.
   */
  const courseId = window.location.hash.match(/[?&]course=([^&]+)/)?.[1];
  const course = courses.find((c) => c.id === courseId);
  const [preview, setPreview] = useState<string | null>(null);
  const pointerId = course ? (course.literacy?.throughSkillId ?? null) : preview;
  const setPointer = (id: string) => {
    if (course) setLitPointer({ courseId: course.id }, { throughSkillId: id });
    else setPreview(id);
  };
  const [editing, setEditing] = useState<string | null>(null);
  const [newSkill, setNewSkill] = useState("");
  const [tab, setTab] = useState<"sequence" | "words" | "settings">("sequence");

  const pointerIndex = skills.findIndex((s) => s.id === pointerId);
  const inPlay = useMemo(
    () => cardsInPlay(skills, { throughSkillId: pointerId }),
    [skills, pointerId],
  );
  const distinctCards = new Set(inPlay.map((c) => c.card));
  const vowels = new Set(inPlay.filter((c) => c.isVowel).map((c) => c.card));

  return (
    <div className="mx-auto max-w-4xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href={course ? `#/course/${course.id}` : "#/year"}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← {course ? course.name : "Year Planner"}
          </a>
          <h1 className="text-xl font-bold">Scope &amp; sequence</h1>
          {course && (
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-sm font-semibold text-violet-800">
              {course.name}
            </span>
          )}
        </div>
        {skills.length === 0 && (
          <button
            data-load-95
            onClick={() => setLitSkills(SEQ_95.map((s) => ({ ...s })))}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Load the 95% sequence
          </button>
        )}
      </header>

      <nav className="mb-4 flex gap-1 border-b border-slate-200">
        {(
          [
            ["sequence", "Scope & sequence"],
            ["words", "Word bank"],
            ["settings", "Drill settings"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            data-lit-tab={k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              tab === k
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "words" ? (
        <LiteracyWordBank pointer={pointerId ? { throughSkillId: pointerId } : undefined} />
      ) : tab === "settings" ? (
        <LiteracyDrillSettings />
      ) : skills.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          No sequence loaded yet. Load the 95% one and edit it, or add
          skills one at a time below — the order you put them in is the
          sequence.
        </p>
      ) : (
        <>
          <section
            data-in-play
            className="mb-4 rounded-lg border border-slate-200 bg-white p-3"
          >
            <p className="text-sm text-slate-700">
              {pointerId ? (
                <>
                  In play:{" "}
                  <span className="font-bold">
                    {pointerIndex + 1} of {skills.length} skills
                  </span>
                  , giving{" "}
                  <span className="font-bold">{distinctCards.size} cards</span>{" "}
                  to drill ({vowels.size} of them vowels).
                </>
              ) : (
                <>
                  Nothing is in play yet — mark how far along the class is
                  working and the drills follow from there.
                </>
              )}
            </p>
            {pointerId && (
              <p className="mt-1 text-xs text-slate-500">
                Skills with no card of their own — syllable types, the FLOSS
                rule, the spelling rules — take their place in the sequence
                but put nothing in a drill.
              </p>
            )}
          </section>

          <ol className="flex flex-col gap-1">
            {skills.map((s, i) => {
              const before = pointerIndex >= 0 && i <= pointerIndex;
              return (
                <li
                  key={s.id}
                  data-skill={s.label}
                  data-in={before ? "yes" : "no"}
                  className={`flex flex-wrap items-center gap-2 rounded border p-1.5 text-sm ${
                    s.id === pointerId
                      ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400"
                      : before
                        ? "border-slate-200 bg-white"
                        : "border-slate-100 bg-slate-50 text-slate-400"
                  }`}
                >
                  <span className="w-8 shrink-0 text-right text-xs tabular-nums text-slate-400">
                    {i + 1}
                  </span>
                  <span
                    className={`font-medium ${before ? "text-slate-800" : ""}`}
                  >
                    {s.label}
                  </span>
                  {s.cards.length > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      {s.cards.map((c) => (
                        <span
                          key={c}
                          className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-xs text-slate-700"
                        >
                          {c.replace("_", "–")}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                      concept — no card
                    </span>
                  )}
                  {s.isVowel && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800">
                      vowel
                    </span>
                  )}

                  <span className="ml-auto flex items-center gap-1">
                    <button
                      data-set-pointer={s.label}
                      onClick={() => setPointer(s.id)}
                      title="Everything up to and including this is in play"
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        s.id === pointerId
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {s.id === pointerId ? "◀ working here" : "Mark here"}
                    </button>
                    <button
                      onClick={() =>
                        setEditing(editing === s.id ? null : s.id)
                      }
                      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                  </span>

                  {editing === s.id && (
                    <div className="mt-1 flex w-full flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                      <input
                        data-edit-label
                        value={s.label}
                        onChange={(e) =>
                          updateLitSkill(s.id, { label: e.target.value })
                        }
                        className="min-w-48 flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                      <input
                        data-edit-cards
                        value={s.cards.join(" ")}
                        onChange={(e) =>
                          updateLitSkill(s.id, {
                            cards: e.target.value.split(/\s+/).filter(Boolean),
                          })
                        }
                        placeholder="cards, space separated"
                        className="w-56 rounded border border-slate-300 px-2 py-1 font-mono text-sm"
                      />
                      <label className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          data-edit-vowel
                          checked={!!s.isVowel}
                          onChange={(e) =>
                            updateLitSkill(s.id, { isVowel: e.target.checked })
                          }
                          className="h-4 w-4 accent-indigo-600"
                        />
                        Vowel
                      </label>
                      <button
                        onClick={() => moveLitSkill(s.id, -1)}
                        className="rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                      >
                        ▲
                      </button>
                      <button
                        onClick={() => moveLitSkill(s.id, 1)}
                        className="rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                      >
                        ▼
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Remove "${s.label}" from the sequence?`))
                            removeLitSkill(s.id);
                        }}
                        className="rounded px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="mt-3 flex items-center gap-2">
            <input
              data-new-skill
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newSkill.trim()) {
                  addLitSkill(newSkill.trim());
                  setNewSkill("");
                }
              }}
              placeholder="+ add a skill at the end"
              className="w-64 rounded border border-slate-300 px-2 py-1 text-sm"
            />
            <button
              onClick={() => {
                if (!newSkill.trim()) return;
                addLitSkill(newSkill.trim());
                setNewSkill("");
              }}
              className="rounded border border-slate-300 px-2 py-1 text-sm hover:bg-slate-100"
            >
              Add
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Exported for the tests, which check the seed against the document. */
export function seedSummary(skills: LitSkill[] = SEQ_95) {
  return {
    total: skills.length,
    withCards: skills.filter((s) => s.cards.length > 0).length,
    concepts: skills.filter((s) => s.cards.length === 0).length,
  };
}
