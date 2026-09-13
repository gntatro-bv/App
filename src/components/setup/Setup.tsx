import { useState } from "react";
import { navigate } from "../../App";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";
import { MEETING_SECTIONS } from "../../lib/meeting";
import { RosterEditor } from "./RosterEditor";
import { SyncPanel } from "./SyncPanel";
import { ImportPanel } from "./ImportPanel";

export function Setup() {
  const settings = useClassStore((s) => s.settings);
  const setSettings = useClassStore((s) => s.setSettings);
  const toggleSection = useClassStore((s) => s.toggleSection);
  const seedExampleClass = useClassStore((s) => s.seedExampleClass);
  const resetAll = useClassStore((s) => s.resetAll);
  const studentCount = useClassStore((s) => s.students.length);
  const clearDay = useTodayStore((s) => s.clearDay);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 p-5">
      <header className="flex items-center justify-between gap-4">
        <button
          onClick={() => navigate("/")}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          ← Home
        </button>
        <h1 className="text-board-lg font-bold">Setup</h1>
      </header>

      <RosterEditor
        kind="student"
        title="Students"
        hint="Photos are shrunk to a small square and kept on this device."
      />
      <RosterEditor
        kind="adult"
        title="Grown-ups"
        hint="You and your paraeducators. These are the names and faces on the rotation slides."
      />

      <section className="card-surface space-y-4 p-6">
        <div>
          <h2 className="text-board font-semibold">What&apos;s on the morning board</h2>
          <p className="text-slate-600">
            Switch off anything you don&apos;t use. The children&apos;s faces are
            always the main screen and cannot be hidden. You can also hide a panel
            straight from the board with the Customise button.
          </p>
        </div>

        <ul className="divide-y divide-slate-200">
          {MEETING_SECTIONS.map((section) => (
            <li key={section.key} className="flex items-start gap-4 py-3">
              <input
                id={`section-${section.key}`}
                type="checkbox"
                checked={settings.sections[section.key]}
                onChange={() => toggleSection(section.key)}
                className="mt-1 h-6 w-6 shrink-0"
              />
              <label htmlFor={`section-${section.key}`} className="min-w-0">
                <span className="block text-board font-medium">{section.label}</span>
                <span className="block text-slate-600">{section.hint}</span>
              </label>
            </li>
          ))}
        </ul>

        <p className="text-slate-500">
          Turning off the feelings check-in or the question also stops the app
          asking children for them at check-in — no point collecting an answer
          nothing shows.
        </p>
      </section>

      <section className="card-surface space-y-4 p-6">
        <h2 className="text-board font-semibold">Board settings</h2>

        <label className="flex flex-wrap items-center gap-3">
          <span className="font-medium">First day of school</span>
          <input
            type="date"
            value={settings.schoolYearStart}
            onChange={(e) => setSettings({ schoolYearStart: e.target.value })}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-board"
          />
          <span className="text-slate-500">Used for the &ldquo;day N&rdquo; counter.</span>
        </label>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={settings.chimeEnabled}
            onChange={(e) => setSettings({ chimeEnabled: e.target.checked })}
            className="h-6 w-6"
          />
          <span className="font-medium">Chime when a round ends</span>
        </label>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={settings.autoAdvance}
            onChange={(e) => setSettings({ autoAdvance: e.target.checked })}
            className="h-6 w-6"
          />
          <span className="font-medium">
            Move to the next round automatically when time is up
          </span>
        </label>
      </section>

      <ImportPanel />

      <SyncPanel />

      <section className="card-surface space-y-4 p-6">
        <h2 className="text-board font-semibold">Housekeeping</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={clearDay}
            className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
          >
            Clear today&apos;s board
          </button>

          {confirmSeed ? (
            <span className="flex gap-2">
              <button
                onClick={() => {
                  seedExampleClass();
                  setConfirmSeed(false);
                }}
                className="touch-target rounded-2xl bg-amber-600 px-6 py-3 text-board font-medium text-white"
              >
                Replace with example class
              </button>
              <button
                onClick={() => setConfirmSeed(false)}
                className="touch-target rounded-2xl bg-slate-100 px-6 py-3 text-board font-medium"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              onClick={() => setConfirmSeed(true)}
              className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
            >
              Load an example class
            </button>
          )}

          {confirmReset ? (
            <span className="flex gap-2">
              <button
                onClick={() => {
                  resetAll();
                  clearDay();
                  setConfirmReset(false);
                }}
                className="touch-target rounded-2xl bg-red-600 px-6 py-3 text-board font-medium text-white"
              >
                Erase everything
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="touch-target rounded-2xl bg-slate-100 px-6 py-3 text-board font-medium"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium text-red-700 shadow-sm"
            >
              Erase everything
            </button>
          )}
        </div>
        <p className="text-slate-500">
          {studentCount === 0
            ? "The example class fills in 22 students, 3 grown-ups, 4 stations and a rotation so you can see how it all fits together."
            : "Loading the example class replaces the roster you have now."}
        </p>
      </section>
    </div>
  );
}
