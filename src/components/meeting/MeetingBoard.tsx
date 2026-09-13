import { useState } from "react";
import { navigate } from "../../App";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import { StudentCard } from "./StudentCard";
import { StudentSheet } from "./StudentSheet";
import { CalendarWeather } from "./CalendarWeather";
import { FeelingsStrip } from "./FeelingsStrip";
import { QuestionOfDay } from "./QuestionOfDay";
import { StaffRow } from "./StaffRow";
import { SectionShell } from "./SectionShell";

export function MeetingBoard() {
  const students = useClassStore((s) => s.students);
  const sections = useClassStore((s) => s.settings.sections);
  const present = useTodayStore((s) => s.present);
  const feelings = useTodayStore((s) => s.feelings);
  const [openId, setOpenId] = useState<string | null>(null);
  const [customising, setCustomising] = useState(false);

  const open = students.find((s) => s.id === openId) ?? null;
  const here = Object.values(present).filter((v) => v === "here").length;
  const absent = Object.values(present).filter((v) => v === "absent").length;
  const unmarked = students.length - here - absent;

  return (
    <div className="mx-auto flex max-w-[1800px] flex-col gap-5 p-5">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => navigate("/")}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          ← Home
        </button>
        <div className="text-board font-semibold">
          <span className="text-green-700">{here} here</span>
          <span className="text-slate-400"> · </span>
          <span className="text-slate-600">{absent} out</span>
          {unmarked > 0 && (
            <>
              <span className="text-slate-400"> · </span>
              <span className="text-amber-700">{unmarked} to go</span>
            </>
          )}
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setCustomising((v) => !v)}
            aria-pressed={customising}
            className={`touch-target rounded-2xl px-6 py-3 text-board font-medium shadow-sm ${
              customising ? "bg-amber-500 text-white" : "bg-white"
            }`}
          >
            {customising ? "Done" : "Customise"}
          </button>
          <button
            onClick={() => navigate("/rotations")}
            className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
          >
            Rotations →
          </button>
        </div>
      </header>

      {customising && (
        <p className="rounded-2xl bg-amber-50 px-5 py-3 text-board text-amber-900">
          Tap <strong>Hide</strong> on anything you don&apos;t use. It moves to
          Setup, and you can bring it back from there or from here any time.
        </p>
      )}

      {students.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <p className="text-board">No students yet.</p>
          <button
            onClick={() => navigate("/setup")}
            className="touch-target mt-5 rounded-2xl bg-slate-900 px-8 py-4 text-board font-medium text-white"
          >
            Add your class
          </button>
        </div>
      ) : (
        /*
         * The faces are the screen. This fills the first viewport whatever the
         * roster size, so a child walking up sees nothing but their classmates;
         * everything else lives below the fold.
         */
        <section className="card-surface flex min-h-[calc(100dvh-9rem)] items-center p-6">
          <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-5">
            {students.map((student) => (
              <StudentCard
                key={student.id}
                student={student}
                attendance={present[student.id]}
                feeling={feelings[student.id]}
                showFeeling={sections.feelings}
                onOpen={() => setOpenId(student.id)}
              />
            ))}
          </div>
        </section>
      )}

      <SectionShell sectionKey="calendar" label="day and date" customising={customising}>
        <CalendarWeather />
      </SectionShell>
      <SectionShell sectionKey="feelings" label="feelings" customising={customising}>
        <FeelingsStrip />
      </SectionShell>
      <SectionShell sectionKey="question" label="question" customising={customising}>
        <QuestionOfDay />
      </SectionShell>
      <SectionShell sectionKey="staff" label="grown-ups" customising={customising}>
        <StaffRow />
      </SectionShell>

      {open && <StudentSheet student={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
