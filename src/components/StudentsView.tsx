import { Fragment, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { RubricEditor } from "./RubricEditor";
import { newRubric } from "../lib/rubrics";
import type { GoalDef, PtItem, Student, TherapyKey } from "../types";
import { SERVICES, THERAPIES, therapyOf, therapyPatch } from "../types";
import { uid } from "../lib/defaults";
import { downscaleToDataUrl } from "../lib/images";
import { goalDataCsv, goalDataFilename } from "../lib/goalExport";
import { formatDate, parseISO, sessionDays } from "../lib/scheduling";
import { todayISO } from "../lib/days";
import { MinutesDashboard } from "./ScheduleView";

export function StudentsView() {
  const students = usePlanStore((s) => s.students);
  const addStudent = usePlanStore((s) => s.addStudent);
  const classInfo = usePlanStore((s) => s.classInfo);
  const setClassInfo = usePlanStore((s) => s.setClassInfo);
  const [newName, setNewName] = useState("");
  const active = students.filter((s) => !s.archived);
  const archived = students.filter((s) => s.archived);

  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="#/"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Home
          </a>
          <h1 className="text-xl font-bold">Students</h1>
        </div>
        <a
          href="#/schedule"
          className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
        >
          Program schedule
        </a>
      </header>

      <MinutesDashboard />

      <section className="mt-6">
        <h2 className="mb-2 text-lg font-semibold">Roster</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {active.map((st) => (
            <StudentCard key={st.id} student={st} />
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            addStudent(newName.trim());
            setNewName("");
          }}
          className="mt-3 flex gap-2"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New student name"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
            + Add student
          </button>
        </form>

        {archived.length > 0 && (
          <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50">
            <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-600">
              Archived students ({archived.length})
            </summary>
            <div className="grid gap-3 p-3 md:grid-cols-2">
              {archived.map((st) => (
                <StudentCard key={st.id} student={st} />
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-lg font-semibold">Class info</h2>
        <p className="mb-1 text-xs text-slate-500">
          Staff, buses, feeding schedules, specials — printed on the sub
          sheet.
        </p>
        <textarea
          value={classInfo}
          onChange={(e) => setClassInfo(e.target.value)}
          rows={10}
          className="w-full rounded border border-slate-300 p-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </section>
    </div>
  );
}


function StudentCard({ student }: { student: Student }) {
  const updateStudent = usePlanStore((s) => s.updateStudent);
  const calendar = usePlanStore((s) => s.calendar);
  const removeStudent = usePlanStore((s) => s.removeStudent);
  const removeGoal = usePlanStore((s) => s.removeGoal);
  const setStudentArchived = usePlanStore((s) => s.setStudentArchived);
  const moveStudent = usePlanStore((s) => s.moveStudent);
  const moveGoal = usePlanStore((s) => s.moveGoal);
  const goalOrder = usePlanStore((s) => s.goalOrder);
  const [showGoals, setShowGoals] = useState(false);
  const clipboard = usePlanStore((s) => s.goalClipboard);
  const copyGoal = usePlanStore((s) => s.copyGoal);
  const pasteGoal = usePlanStore((s) => s.pasteGoal);

  const setGoal = (goalId: string, patch: Partial<GoalDef>) =>
    updateStudent(student.id, {
      goals: student.goals.map((g) =>
        g.id === goalId ? { ...g, ...patch } : g,
      ),
    });

  const setRoutineItems = (therapy: TherapyKey, items: PtItem[]) =>
    updateStudent(student.id, therapyPatch(therapy, { items }));

  const setRoutineItem = (
    therapy: TherapyKey,
    itemId: string,
    patch: Partial<PtItem>,
  ) =>
    setRoutineItems(
      therapy,
      (therapyOf(student, therapy).items ?? []).map((x) =>
        x.id === itemId ? { ...x, ...patch } : x,
      ),
    );

  /** Which goal/PT row's directions+video editor is expanded. */
  const [helpOpen, setHelpOpen] = useState<string | null>(null);
  const [rubricOpen, setRubricOpen] = useState<string | null>(null);
  /** Which goal's × has been pressed and is waiting to be confirmed. */
  const [confirmGoal, setConfirmGoal] = useState<string | null>(null);
  const hasHelp = (x: {
    directions?: string;
    videoUrl?: string;
    photos?: string[];
  }) => !!(x.directions?.trim() || x.videoUrl?.trim() || x.photos?.length);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <input
              value={student.name}
              onChange={(e) =>
                updateStudent(student.id, { name: e.target.value })
              }
              className="w-32 rounded border border-transparent px-1 text-base font-bold hover:border-slate-300 focus:border-slate-300 focus:outline-none"
            />
            <input
              type="color"
              value={student.color ?? "#e2e8f0"}
              onChange={(e) =>
                updateStudent(student.id, { color: e.target.value })
              }
              title="Student color — colors their lessons on the Calendar"
              className="h-6 w-8 cursor-pointer rounded border border-slate-300"
            />
            <input
              value={student.color ?? ""}
              onChange={(e) => {
                const v = e.target.value.trim();
                updateStudent(student.id, {
                  color: v === "" ? undefined : v.startsWith("#") ? v : `#${v}`,
                });
              }}
              placeholder="#hex"
              title="Type a hex color, e.g. #fecdd3 (blank = subject color)"
              className="w-20 rounded border border-slate-200 px-1 py-0.5 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </div>
          <input
            value={student.fullName}
            onChange={(e) =>
              updateStudent(student.id, { fullName: e.target.value })
            }
            className="w-48 rounded border border-transparent px-1 text-xs text-slate-500 hover:border-slate-300 focus:border-slate-300 focus:outline-none"
          />
          <label className="flex items-center gap-1 text-xs text-slate-500">
            Teacher:
            <input
              value={student.teacher ?? ""}
              onChange={(e) =>
                updateStudent(student.id, { teacher: e.target.value })
              }
              placeholder="e.g. Mrs. Smith"
              title="Shown under the student's name on the schedule"
              className="w-36 rounded border border-transparent px-1 hover:border-slate-300 focus:border-slate-300 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1 text-xs text-slate-500">
            IEP date:
            <input
              type="date"
              value={student.iepDate ?? ""}
              onChange={(e) =>
                updateStudent(student.id, {
                  iepDate: e.target.value || undefined,
                })
              }
              title="Annual IEP date — adds a 'Since IEP' period to the parent report"
              className="rounded border border-transparent px-1 hover:border-slate-300 focus:border-slate-300 focus:outline-none"
            />
          </label>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!student.archived && (
            <span className="flex overflow-hidden rounded border border-slate-300">
              <button
                onClick={() => moveStudent(student.id, -1)}
                title="Move earlier — reorders the card, the schedule column, and the para page"
                className="px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
              >
                ◀
              </button>
              <button
                onClick={() => moveStudent(student.id, 1)}
                title="Move later — reorders the card, the schedule column, and the para page"
                className="border-l border-slate-300 px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
              >
                ▶
              </button>
            </span>
          )}
          <button
            onClick={() =>
              setStudentArchived(student.id, !student.archived)
            }
            title={
              student.archived
                ? "Unarchive — back to the active roster"
                : "Archive — hide from the roster, schedule, and para page (data kept)"
            }
            className="rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
          >
            {student.archived ? "Unarchive" : "Archive"}
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  `Remove ${student.name}? Their schedule column is deleted too.`,
                )
              )
                removeStudent(student.id);
            }}
            className="rounded px-1.5 text-sm text-rose-600 hover:bg-rose-50"
          >
            ×
          </button>
        </div>
      </div>

      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        Required minutes / week
      </div>
      <div className="flex flex-wrap gap-2">
        {SERVICES.map((s) => (
          <label key={s.key} className="flex flex-col text-[10px] text-slate-500">
            {s.label}
            <input
              type="number"
              min={0}
              step={5}
              value={student.targets[s.key] ?? 0}
              onChange={(e) =>
                updateStudent(student.id, {
                  targets: {
                    ...student.targets,
                    [s.key]: Number(e.target.value) || 0,
                  },
                })
              }
              className="w-16 rounded border border-slate-300 px-1 py-0.5 text-xs text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>
        ))}
      </div>

      <button
        onClick={() => setShowGoals(!showGoals)}
        className="mt-2 text-xs font-medium text-indigo-600 hover:underline"
      >
        {showGoals ? "Hide" : "Show"} IEP goals ({student.goals.length})
        {/* With something on the clipboard, say so on the collapsed card
            too — otherwise the paste button is hidden behind a toggle you
            have no reason to open. */}
        {clipboard && !showGoals && (
          <span
            data-paste-hint
            className="ml-1 rounded bg-emerald-100 px-1 py-0.5 text-[10px] font-semibold text-emerald-800"
          >
            📋 paste here
          </span>
        )}
      </button>
      {showGoals && (
        <div className="mt-1 flex flex-col gap-1">
          {/* Reordering is only visible downstream while the Data
              Tracker is on "the order I entered them". Saying so beats
              a teacher moving goals about and watching nothing change
              on the page they were doing it for. */}
          {goalOrder !== "entered" && student.goals.length > 1 && (
            <p
              data-order-overridden
              className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900"
            >
              ▲▼ sets your own order, but the Data Tracker is sorting by{" "}
              <b>
                {goalOrder === "leastRecent"
                  ? "least recently scored"
                  : "fewest samples"}
              </b>{" "}
              — change that in Settings to see this order there.
            </p>
          )}
          {student.goals.map((g, gi) => (
            <Fragment key={g.id}>
<div className="rounded border border-slate-200 bg-slate-50/60 p-1">
              {/* The name gets its own line. Squeezed beside six boxes
                  it showed "CVC Wor", and a goal you cannot read the
                  name of is the one thing on this row that has to be
                  readable. */}
              <div className="flex items-center gap-1 text-xs">
                {/* The handle. Buttons rather than a drag: this list is
                    worked on a laptop trackpad and a tablet alike, and
                    a drag that needs a steady hand is a drag that drops
                    a goal somewhere nobody meant. */}
                <div className="flex shrink-0 flex-col leading-none">
                  <button
                    data-goal-up={g.id}
                    disabled={gi === 0}
                    onClick={() => moveGoal(student.id, g.id, -1)}
                    title="Move this goal up"
                    className={`px-1 text-[10px] ${
                      gi === 0
                        ? "cursor-not-allowed text-slate-200"
                        : "text-slate-400 hover:text-indigo-600"
                    }`}
                  >
                    ▲
                  </button>
                  <button
                    data-goal-down={g.id}
                    disabled={gi === student.goals.length - 1}
                    onClick={() => moveGoal(student.id, g.id, 1)}
                    title="Move this goal down"
                    className={`px-1 text-[10px] ${
                      gi === student.goals.length - 1
                        ? "cursor-not-allowed text-slate-200"
                        : "text-slate-400 hover:text-indigo-600"
                    }`}
                  >
                    ▼
                  </button>
                </div>
                <input
                  value={g.label}
                  onChange={(e) => setGoal(g.id, { label: e.target.value })}
                  placeholder="Goal"
                  className="w-full rounded border border-slate-200 px-1.5 py-1 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
  {(() => {
                  const paused = g.pausedUntil && g.pausedUntil > todayISO();
                  const untilLabel =
                    g.pausedUntil && g.pausedUntil >= "9999"
                      ? "rest of year"
                      : g.pausedUntil
                        ? formatDate(g.pausedUntil)
                        : "";
                  return (
                    <button
                      onClick={() => {
                        if (paused) {
                          if (
                            confirm(
                              `Resume "${g.label}" on the para page right away?`,
                            )
                          )
                            setGoal(g.id, { pausedUntil: undefined });
                          return;
                        }
                        const raw = prompt(
                          `Pause "${g.label}" on the para page for how many school days?`,
                          "5",
                        );
                        const n = raw ? parseInt(raw, 10) : 0;
                        if (!n || n < 1) return;
                        const future = sessionDays(calendar).filter(
                          (d) => d > todayISO(),
                        );
                        setGoal(g.id, {
                          pausedUntil: future[n] ?? "9999-12-31",
                        });
                      }}
                      title={
                        paused
                          ? `Paused for paras until ${untilLabel} — click to resume now`
                          : "Pause this goal on the para page for a number of school days"
                      }
                      className={`shrink-0 whitespace-nowrap px-1 text-xs font-bold ${
                        paused
                          ? "rounded bg-amber-100 text-amber-700"
                          : "text-slate-300 hover:text-amber-500"
                      }`}
                    >
                      {paused ? `⏸ ${untilLabel}` : "⏸"}
                    </button>
                  );
                })()}
  <button
                  onClick={() => setHelpOpen(helpOpen === g.id ? null : g.id)}
                  title="Directions & video model shown behind ⓘ on the para page"
                  className={`px-1 font-bold ${
                    hasHelp(g) ? "text-indigo-600" : "text-slate-300"
                  }`}
                >
                  ⓘ
                </button>
                <button
                  data-rubric-toggle={g.id}
                  onClick={() => {
                    // Turning it ON is what makes the goal available to a
                    // rubric round; the button then opens and closes the
                    // editor, so a mis-tap does not throw the rubric away.
                    if (!g.rubric) setGoal(g.id, { rubric: newRubric() });
                    setRubricOpen(rubricOpen === g.id ? null : g.id);
                  }}
                  title={
                    g.rubric
                      ? "Rubric — what other staff are asked to rate"
                      : "Add a rubric: let other staff rate this goal from a link"
                  }
                  className={`px-1 font-bold ${
                    g.rubric ? "text-sky-700" : "text-slate-300 hover:text-sky-600"
                  }`}
                >
                  ▦
                </button>
                <button
                  onClick={() => copyGoal(g)}
                  data-copy-goal={g.label}
                  title="Copy this goal — paste it onto another child, scores left behind"
                  className={`px-1 font-bold ${
                    clipboard?.id === g.id
                      ? "text-emerald-600"
                      : "text-slate-300 hover:text-slate-600"
                  }`}
                >
                  {clipboard?.id === g.id ? "✓" : "⧉"}
                </button>
                <button
                  data-delete-goal={g.id}
                  onClick={() => setConfirmGoal(confirmGoal === g.id ? null : g.id)}
                  className={`px-1 font-bold ${
                    confirmGoal === g.id
                      ? "rounded bg-rose-600 text-white"
                      : "text-rose-600"
                  }`}
                  title="Delete this goal"
                >
                  ×
                </button>
              </div>
              {/* Every box says what it is. Six unlabelled numbers in a
                  row is a puzzle solved by hovering, and the two that
                  matter most — where the child started and where the
                  IEP says they are going — were indistinguishable. */}
              <div className="mt-1 flex flex-wrap items-end gap-1 text-xs">
                <GoalField label="Measure">
                  <select
                    value={g.type}
                    onChange={(e) =>
                      setGoal(g.id, {
                        type: e.target.value as GoalDef["type"],
                      })
                    }
                    className="w-full rounded border border-slate-200 px-1 py-1"
                  >
                    <option value="percent">%</option>
                    <option value="numeric"># of</option>
                    <option value="count">⏱ count</option>
                  </select>
                </GoalField>
                {g.type === "count" && (
                  <GoalField label="Window" width="w-16">
                    <div className="flex items-center gap-0.5">
                      <input
                        type="number"
                        min={1}
                        value={g.windowMin ?? 10}
                        onChange={(e) =>
                          setGoal(g.id, {
                            windowMin: Math.max(1, Number(e.target.value) || 10),
                          })
                        }
                        title="Timed window in minutes — Start on the Data Tracker runs this long"
                        className="w-10 rounded border border-slate-200 px-1 py-1 text-right tabular-nums"
                      />
                      <span className="text-slate-400">m</span>
                    </div>
                  </GoalField>
                )}
                {/* Where the child started, from the IEP's present
                    levels. The other half of the goal line: on its own
                    a target says what "met" is and nothing about how
                    far there was to come. */}
                <GoalField
                  label="Baseline"
                  width="w-16"
                  title="Where this child started — the present level in the IEP. Drawn as a grey line on the parent report, under the data; blank for no line."
                >
                  <input
                    type="number"
                    data-goal-baseline={g.id}
                    min={0}
                    placeholder="—"
                    value={g.baseline ?? ""}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setGoal(g.id, {
                        baseline:
                          v === "" ? undefined : Math.max(0, Number(v) || 0),
                      });
                    }}
                    className="w-full rounded border border-slate-200 px-1 py-1 text-right tabular-nums"
                  />
                </GoalField>
                {/* The criterion, not the graph's ceiling. It is what the
                    parent report measures a score against — without it a
                    number on that page has no yardstick at all. */}
                <GoalField
                  label={g.type === "count" ? "Goal (max)" : "Goal"}
                  width="w-16"
                  title={
                    g.type === "count"
                      ? "Goal — the most prompts that still counts as met. Drawn as the green goal line on the parent report; blank for no line."
                      : "Goal — the score that counts as met (the IEP criterion). Drawn as the green goal line on the parent report; blank for no line."
                  }
                >
                  <input
                    type="number"
                    data-goal-target={g.id}
                    min={0}
                    placeholder="—"
                    value={g.target ?? ""}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setGoal(g.id, {
                        target: v === "" ? undefined : Math.max(0, Number(v) || 0),
                      });
                    }}
                    className="w-full rounded border border-slate-200 px-1 py-1 text-right tabular-nums"
                  />
                </GoalField>
                <GoalField
                  label="Graph top"
                  width="w-16"
                  title={
                    g.type === "count"
                      ? "Graph top — the most prompts you'd ever expect in a window. Only how tall the graph is."
                      : "Graph top — the upper bound of the graph and of data entry. Only how tall the graph is, not what counts as met."
                  }
                >
                  <input
                    type="number"
                    data-goal-max={g.id}
                    min={1}
                    value={g.max}
                    onChange={(e) =>
                      setGoal(g.id, {
                        max: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded border border-slate-200 px-1 py-1 text-right tabular-nums"
                  />
                </GoalField>
                <GoalField
                  label="Mine only"
                  width="w-16"
                  title="Only I can enter scores — hides this goal from the para page (e.g. executive functioning)"
                >
                  <div className="flex h-[26px] items-center justify-center rounded border border-slate-200 bg-white">
                    <input
                      type="checkbox"
                      data-goal-teacher-only={g.id}
                      checked={!!g.teacherOnly}
                      onChange={(e) =>
                        setGoal(g.id, { teacherOnly: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-indigo-600"
                    />
                  </div>
                </GoalField>
              </div>
            </div>
            {rubricOpen === g.id && g.rubric && (
              <RubricEditor
                rubric={g.rubric}
                onChange={(next) => setGoal(g.id, { rubric: next })}
                onRemove={() => {
                  setGoal(g.id, { rubric: undefined });
                  setRubricOpen(null);
                }}
              />
            )}
            {confirmGoal === g.id && (
              <DeleteGoalConfirm
                goal={g}
                student={student}
                onCancel={() => setConfirmGoal(null)}
                onPause={() => {
                  setGoal(g.id, { pausedUntil: "9999-12-31" });
                  setConfirmGoal(null);
                }}
                onDelete={() => {
                  removeGoal(student.id, g.id);
                  setConfirmGoal(null);
                }}
              />
            )}
            {helpOpen === g.id && (
              <HelpFields
                directions={g.directions ?? ""}
                videoUrl={g.videoUrl ?? ""}
                photos={g.photos ?? []}
                onChange={(patch) => setGoal(g.id, patch)}
              />
            )}
            </Fragment>
          ))}
          <button
            onClick={() =>
              updateStudent(student.id, {
                goals: [
                  ...student.goals,
                  { id: uid(), label: "New goal", type: "percent", max: 100 },
                ],
              })
            }
            className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
          >
            + Add goal
          </button>
          {clipboard && (
            <button
              onClick={() => pasteGoal(student.id)}
              data-paste-goal
              title="Add a copy of the goal on the clipboard — its directions, video and photos come too, its scores do not"
              className="self-start rounded bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-200"
            >
              📋 Paste "{clipboard.label}"
            </button>
          )}
        </div>
      )}

      {/* Off by default. It is a tool for the children being watched
          for attention, and a timer on every card is a timer nobody
          reads. */}
      <label className="mt-2 flex items-center gap-2 text-xs font-medium">
        <input
          type="checkbox"
          data-ontask-enable={student.id}
          checked={!!student.onTaskEnabled}
          onChange={(e) =>
            updateStudent(student.id, { onTaskEnabled: e.target.checked })
          }
          className="h-4 w-4 accent-teal-600"
        />
        ⏱ Time on task — a timer on my Data Tracker for this child
      </label>

      {THERAPIES.map(({ key, label, icon }) => {
        const { enabled, items = [] } = therapyOf(student, key);
        return (
          <Fragment key={key}>
            <label className="mt-2 flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={!!enabled}
                onChange={(e) =>
                  updateStudent(
                    student.id,
                    therapyPatch(key, { enabled: e.target.checked }),
                  )
                }
                className="h-4 w-4 accent-indigo-600"
              />
              {icon} {label} routine — paras check tasks off on their page
            </label>
            {enabled && (
              <div className="mt-1 flex flex-col gap-1">
                {items.map((p) => (
                  <Fragment key={p.id}>
                    <div className="flex items-center gap-1 text-xs">
                      <input
                        value={p.label}
                        onChange={(e) =>
                          setRoutineItem(key, p.id, { label: e.target.value })
                        }
                        className="w-full rounded border border-slate-200 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                      />
                      <span className="shrink-0 text-slate-500">target</span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={p.weeklyTarget ?? ""}
                        onChange={(e) => {
                          const t = e.target.value.trim();
                          setRoutineItem(key, p.id, {
                            weeklyTarget:
                              t === "" ? undefined : Math.max(1, Number(t) || 1),
                          });
                        }}
                        placeholder="—"
                        title="Prescribed times per week (optional), e.g. 3 for 3×/week"
                        className="w-12 rounded border border-slate-200 px-1 py-1 text-right tabular-nums"
                      />
                      <span className="shrink-0 text-slate-400">/wk</span>
                      <button
                        onClick={() =>
                          setHelpOpen(helpOpen === p.id ? null : p.id)
                        }
                        title="Directions & video model shown behind ⓘ on the para page"
                        className={`px-1 font-bold ${
                          hasHelp(p) ? "text-indigo-600" : "text-slate-300"
                        }`}
                      >
                        ⓘ
                      </button>
                      <button
                        onClick={() =>
                          setRoutineItems(
                            key,
                            items.filter((x) => x.id !== p.id),
                          )
                        }
                        className="px-1 text-rose-600"
                        title={`Remove ${label} task`}
                      >
                        ×
                      </button>
                    </div>
                    {helpOpen === p.id && (
                      <HelpFields
                        directions={p.directions ?? ""}
                        videoUrl={p.videoUrl ?? ""}
                        photos={p.photos ?? []}
                        onChange={(patch) => setRoutineItem(key, p.id, patch)}
                      />
                    )}
                  </Fragment>
                ))}
                <button
                  onClick={() =>
                    setRoutineItems(key, [
                      ...items,
                      { id: uid(), label: `New ${label} task` },
                    ])
                  }
                  className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
                >
                  + Add {label} task
                </button>
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/** Directions + video-model editor behind each row's ⓘ toggle. */
/**
 * The second press on a goal's ×.
 *
 * Deleting a goal is the one irreversible thing on this page: there is
 * no undo for it, and a goal that has been scored since September is a
 * year of somebody's work. So the × only ASKS, and what it asks names
 * the goal and counts what is about to stop being readable anywhere —
 * the same instinct as the recovery panel, which went unused until it
 * showed the day before it touched it.
 *
 * It also offers the gentler thing the teacher probably wanted. Most
 * presses of × are "I am done with this goal", and pausing it hides it
 * from the para page while the scores stay on the Data Tracker and the
 * reports.
 */
/**
 * One labelled box on a goal row.
 *
 * The caption repeats down the list rather than sitting in a single
 * header above it. With the timed-window box appearing only on count
 * goals, a header's columns would stop lining up with the row they
 * label as soon as two goals had different types — and a caption seven
 * rows away from the field is not a label, it is a legend.
 */
function GoalField({
  label,
  width = "w-20",
  title,
  children,
}: {
  label: string;
  width?: string;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`shrink-0 ${width}`} title={title}>
      <span className="block whitespace-nowrap text-[9px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </span>
      {children}
    </label>
  );
}

/** A date in a SPAN, which does not want a weekday on it: "Wed, Jul 29
 * to Wed, Oct 7" is two facts nobody asked for. `formatDate` keeps the
 * weekday because elsewhere it is naming one school day. */
const spanDate = (iso: string) =>
  parseISO(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

/**
 * The second press on a goal's ×.
 *
 * Deleting a goal is the one irreversible thing on this page: it takes
 * the scores with it, there is no undo, and a goal worked on since
 * September is a year of somebody's work. So the × only ASKS, and what
 * it asks names the goal and counts what is about to stop existing —
 * the same instinct as the recovery panel, which went unused until it
 * showed the day before it touched it.
 *
 * And it offers the file FIRST. A teacher deleting a goal is tidying
 * up, not thinking about backups, and the one moment to hand them a
 * copy is the moment they are about to need one. It saves the whole
 * child rather than the one goal: "all of Ava's data on the day I
 * tidied her goals" is the more useful thing to have kept.
 *
 * It also offers the gentler thing the teacher probably wanted. Most
 * presses of × are "I am done with this goal", and pausing it hides it
 * from the para page while every score stays where it is.
 */
function DeleteGoalConfirm({
  goal,
  student,
  onCancel,
  onPause,
  onDelete,
}: {
  goal: GoalDef;
  student: Student;
  onCancel: () => void;
  onPause: () => void;
  onDelete: () => void;
}) {
  const [saved, setSaved] = useState("");
  const dates = Object.keys(student.data?.[goal.id] ?? {}).sort();
  const notes = Object.keys(student.dataNotes?.[goal.id] ?? {}).length;
  const extras = [
    notes ? `${notes} ${notes === 1 ? "note" : "notes"}` : "",
    goal.rubric ? "its rubric" : "",
    goal.photos?.length ? "its photos" : "",
    goal.directions?.trim() || goal.videoUrl?.trim() ? "its directions" : "",
  ].filter(Boolean);
  const paused = !!goal.pausedUntil && goal.pausedUntil > todayISO();
  const allScores = student.goals.reduce(
    (n, g) => n + Object.keys(student.data?.[g.id] ?? {}).length,
    0,
  );

  const save = () => {
    const name = goalDataFilename(student, todayISO());
    // A BOM, because Excel opens a plain UTF-8 CSV as Windows-1252 and
    // turns a child's name with an accent in it into mojibake.
    const blob = new Blob(["\ufeff" + goalDataCsv(student)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    setSaved(name);
  };

  return (
    <div
      data-delete-goal-confirm
      className="mb-2 ml-6 rounded border-2 border-rose-400 bg-rose-50 p-2 text-sm"
    >
      <p className="font-semibold text-rose-900">
        Delete “{goal.label || "this goal"}” for good?
      </p>
      <p className="mt-1 text-rose-900">
        {dates.length ? (
          <>
            <b>
              {dates.length} {dates.length === 1 ? "score" : "scores"}
            </b>{" "}
            {dates.length === 1 ? (
              <>from {formatDate(dates[0])}</>
            ) : (
              <>
                from {spanDate(dates[0])} to{" "}
                {spanDate(dates[dates.length - 1])}
              </>
            )}{" "}
            are deleted with it
            {extras.length
              ? `, and so ${extras.length === 1 ? "is" : "are"} ${extras.join(", ")}`
              : ""}
            .
          </>
        ) : (
          <>
            It has never been scored
            {extras.length ? `, but ${extras.join(", ")} will go with it` : ""}.
          </>
        )}{" "}
        <b>Nothing puts it back.</b>
      </p>

      {/* The file, before the button that needs it. */}
      <div className="mt-2 rounded border border-rose-200 bg-white p-2">
        {saved ? (
          <p data-goal-csv-saved className="text-emerald-800">
            ✓ Saved <b>{saved}</b> — {student.name}’s {allScores}{" "}
            {allScores === 1 ? "score" : "scores"} across{" "}
            {student.goals.length}{" "}
            {student.goals.length === 1 ? "goal" : "goals"}, in a
            spreadsheet.{" "}
            <button
              onClick={save}
              className="underline hover:no-underline"
            >
              Save it again
            </button>
          </p>
        ) : (
          <>
            <button
              data-goal-csv
              onClick={save}
              className="rounded bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900"
            >
              ⬇ Save {student.name}’s goal data first
            </button>
            <span className="ml-2 text-xs text-slate-600">
              A spreadsheet of every score for this child — all{" "}
              {student.goals.length}{" "}
              {student.goals.length === 1 ? "goal" : "goals"}, with dates,
              tallies, who logged them and their notes.
            </span>
          </>
        )}
      </div>

      {!paused && (
        <p className="mt-2 text-xs text-rose-800">
          If you are just finished with it, pause it instead — it leaves the
          para page and every score stays where it is.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          data-delete-goal-cancel
          onClick={onCancel}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
        >
          Keep it
        </button>
        {!paused && (
          <button
            data-delete-goal-pause
            onClick={onPause}
            className="rounded border border-amber-400 bg-white px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-100"
          >
            ⏸ Pause instead
          </button>
        )}
        <button
          data-delete-goal-confirm-btn
          onClick={onDelete}
          className="ml-auto rounded bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
        >
          {dates.length
            ? `Delete the goal and its ${dates.length} ${dates.length === 1 ? "score" : "scores"}`
            : "Delete for good"}
        </button>
      </div>
    </div>
  );
}

function HelpFields({
  directions,
  videoUrl,
  photos,
  onChange,
}: {
  directions: string;
  videoUrl: string;
  photos: string[];
  onChange: (patch: {
    directions?: string;
    videoUrl?: string;
    photos?: string[];
  }) => void;
}) {
  const addPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const url = await downscaleToDataUrl(file);
      const n = photos.length + 1;
      const sep =
        directions.trim() === "" || directions.endsWith("\n") ? "" : "\n";
      onChange({
        photos: [...photos, url],
        directions: `${directions}${sep}Photo ${n}: `,
      });
    } catch {
      alert("Couldn't read that image — try a different photo.");
    }
  };

  const removePhoto = (idx: number) => {
    const next = photos.filter((_, i) => i !== idx);
    // Drop this photo's marker (caption text stays), then renumber the
    // later ones — both "Photo N:" and the legacy [photo N] form.
    let text = directions
      .replace(new RegExp(`Photo ${idx + 1}: ?`, "g"), "")
      .replace(new RegExp(`[ ]?\\[photo ${idx + 1}\\]`, "g"), "");
    for (let n = idx + 2; n <= photos.length; n++) {
      text = text
        .replace(new RegExp(`Photo ${n}:`, "g"), `Photo ${n - 1}:`)
        .replace(new RegExp(`\\[photo ${n}\\]`, "g"), `[photo ${n - 1}]`);
    }
    onChange({ photos: next, directions: text });
  };

  return (
    <div className="mb-1 ml-2 flex flex-col gap-1 rounded border border-indigo-100 bg-indigo-50/50 p-2 text-xs">
      <label className="flex flex-col gap-0.5">
        <span className="font-semibold text-slate-600">
          Directions for paras (shown behind ⓘ)
        </span>
        <textarea
          value={directions}
          onChange={(e) => onChange({ directions: e.target.value })}
          rows={3}
          placeholder={"1. …\n2. …"}
          className="rounded border border-slate-200 p-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </label>
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-slate-600">
          Example photos — shown where the "Photo N:" line sits
        </span>
        <div className="flex flex-wrap items-center gap-2 py-0.5">
          {photos.map((ph, i) => (
            <span key={i} className="relative">
              <img
                src={ph}
                alt={`photo ${i + 1}`}
                className="h-14 w-14 rounded border border-slate-200 object-cover"
              />
              <span className="absolute left-0.5 top-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">
                {i + 1}
              </span>
              <button
                onClick={() => removePhoto(i)}
                title="Remove photo"
                className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold leading-none text-white"
              >
                ×
              </button>
            </span>
          ))}
          {photos.length < 4 && (
            <label
              title="Add an example photo (shrunk automatically)"
              className="flex h-14 w-14 cursor-pointer items-center justify-center rounded border border-dashed border-slate-300 text-xl text-slate-400 hover:border-indigo-400 hover:text-indigo-500"
            >
              ＋
              <input
                type="file"
                accept="image/*"
                onChange={addPhoto}
                className="hidden"
              />
            </label>
          )}
        </div>
        <p className="text-[10px] text-slate-500">
          Up to 4 photos, shrunk automatically so para phones load fast.
          Move a "Photo N:" line inside the directions to choose where
          it appears; anything typed after the colon becomes its caption.
        </p>
      </div>
      <label className="flex flex-col gap-0.5">
        <span className="font-semibold text-slate-600">
          Video model link — Google Drive or YouTube, shared as "Anyone
          with the link can view"
        </span>
        <input
          value={videoUrl}
          onChange={(e) => onChange({ videoUrl: e.target.value })}
          placeholder="https://drive.google.com/file/d/…/view"
          className="rounded border border-slate-200 px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
      </label>
      <p className="text-[10px] text-slate-500">
        The ⓘ button only appears on the para page when one of these is
        filled in. Push in Para sync after changing.
      </p>
    </div>
  );
}
