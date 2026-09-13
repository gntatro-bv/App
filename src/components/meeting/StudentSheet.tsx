import { useMemo, useState } from "react";
import type { Person } from "../../types";
import { FEELINGS } from "../../lib/catalog";
import { checkInSteps, stepAfter, type CheckInStep } from "../../lib/meeting";
import { PersonAvatar } from "../PersonAvatar";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";

/*
 * One child, one screen at a time. Little hands at a board do far better with
 * large single-choice steps than with one dense panel. Which steps appear
 * follows what the board is showing — see lib/meeting.ts.
 */
export function StudentSheet({
  student,
  onClose,
}: {
  student: Person;
  onClose: () => void;
}) {
  const question = useClassStore((s) => s.question);
  const sections = useClassStore((s) => s.settings.sections);
  const setAttendance = useTodayStore((s) => s.setAttendance);
  const setFeeling = useTodayStore((s) => s.setFeeling);
  const setAnswer = useTodayStore((s) => s.setAnswer);
  const currentFeeling = useTodayStore((s) => s.feelings[student.id]);
  const currentAnswer = useTodayStore((s) => s.answers[student.id]);

  const hasQuestion =
    question.choices.length > 0 && question.prompt.trim() !== "";
  const steps = useMemo(
    () => checkInSteps(sections, hasQuestion),
    [sections, hasQuestion],
  );

  const [step, setStep] = useState<CheckInStep>("attendance");

  const advance = (from: CheckInStep) => {
    const next = stepAfter(steps, from);
    if (next) setStep(next);
    else onClose();
  };

  const markHere = () => {
    setAttendance(student.id, "here");
    advance("attendance");
  };

  const markAbsent = () => {
    setAttendance(student.id, "absent");
    setFeeling(student.id, null);
    setAnswer(student.id, null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/95 p-6 text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`Check in ${student.name}`}
    >
      <div className="flex items-center gap-5">
        <PersonAvatar person={student} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-board-lg font-bold">{student.name}</div>
          <div className="text-board text-slate-300">
            {step === "attendance"
              ? "Are you here today?"
              : step === "feeling"
                ? "How are you feeling?"
                : question.prompt}
          </div>
        </div>
        <button
          onClick={onClose}
          className="touch-target rounded-2xl bg-white/15 px-6 py-4 text-board font-medium"
        >
          Close
        </button>
      </div>

      <div className="mt-6 flex flex-1 items-center justify-center">
        {step === "attendance" && (
          <div className="grid w-full max-w-5xl grid-cols-1 gap-6 sm:grid-cols-2">
            <button
              onClick={markHere}
              className="touch-target flex flex-col items-center gap-4 rounded-3xl bg-green-600 py-16 text-board-lg font-bold active:scale-[0.98]"
            >
              <span className="text-8xl" aria-hidden>
                ✋
              </span>
              I&apos;m here
            </button>
            <button
              onClick={markAbsent}
              className="touch-target flex flex-col items-center gap-4 rounded-3xl bg-slate-600 py-16 text-board-lg font-bold active:scale-[0.98]"
            >
              <span className="text-8xl" aria-hidden>
                🏠
              </span>
              Not here
            </button>
          </div>
        )}

        {step === "feeling" && (
          <div className="grid w-full max-w-6xl grid-cols-2 gap-5 sm:grid-cols-4">
            {FEELINGS.map((f) => (
              <button
                key={f.key}
                onClick={() => {
                  setFeeling(student.id, f.key);
                  advance("feeling");
                }}
                className={`touch-target flex flex-col items-center gap-3 rounded-3xl py-10 text-board font-semibold active:scale-[0.98] ${
                  currentFeeling === f.key
                    ? "bg-white text-slate-900 ring-4 ring-sky-400"
                    : "bg-white/15"
                }`}
              >
                <span className="text-7xl" aria-hidden>
                  {f.emoji}
                </span>
                {f.label}
              </button>
            ))}
          </div>
        )}

        {step === "question" && (
          <div className="grid w-full max-w-6xl grid-cols-1 gap-5 sm:grid-cols-3">
            {question.choices.map((choice) => (
              <button
                key={choice.id}
                onClick={() => {
                  setAnswer(student.id, choice.id);
                  advance("question");
                }}
                className={`touch-target flex flex-col items-center gap-3 rounded-3xl py-12 text-board-lg font-bold active:scale-[0.98] ${
                  currentAnswer === choice.id
                    ? "bg-white text-slate-900 ring-4 ring-sky-400"
                    : "bg-white/15"
                }`}
              >
                <span className="text-8xl" aria-hidden>
                  {choice.emoji}
                </span>
                {choice.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {steps.length > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          {steps.map((s) => (
            <span
              key={s}
              className={`h-3 w-12 rounded-full ${step === s ? "bg-white" : "bg-white/25"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
