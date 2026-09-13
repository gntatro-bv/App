import { useState } from "react";
import { hasSpedSchedulerSave, importFromText } from "../../lib/importScheduler";
import { useClassStore } from "../../state/useClassStore";

/**
 * The two apps used to be separate, and the scheduler kept its state in this
 * browser's localStorage. This pulls it across rather than making anyone retype
 * a year's schedule.
 */
export function ImportPanel() {
  const importFromSpedScheduler = useClassStore((s) => s.importFromSpedScheduler);
  const applyImport = useClassStore((s) => s.applyImport);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPaste, setShowPaste] = useState(false);

  const found = hasSpedSchedulerSave();

  const report = (r: { students: number; adults: number; blocks: number }) =>
    setNote(
      `Imported ${r.students} students, ${r.adults} grown-ups and ${r.blocks} blocks.`,
    );

  return (
    <section className="card-surface space-y-4 p-6">
      <div>
        <h2 className="text-board font-semibold">Bring in your SpEd Scheduler</h2>
        <p className="mt-1 text-slate-600">
          Students and their IEP minutes, paras and their working rules, settings,
          and the whole weekly schedule. Times convert from slots to real clock
          times, and a block repeated Monday to Friday becomes one entry across
          five days.
        </p>
      </div>

      <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
        Importing <strong>replaces</strong> the roster, places and schedule you have
        here. Photos and today&apos;s board are untouched.
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          disabled={!found}
          onClick={() => {
            setError(null);
            setNote(null);
            try {
              report(importFromSpedScheduler());
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
          className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white disabled:opacity-40"
        >
          {found ? "Import from this browser" : "No scheduler data in this browser"}
        </button>
        <button
          onClick={() => setShowPaste((v) => !v)}
          className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm"
        >
          {showPaste ? "Cancel" : "Paste a save instead"}
        </button>
      </div>

      {showPaste && (
        <div className="space-y-3">
          <p className="text-slate-600">
            On the machine that has the scheduler, open its page, and in the
            browser console run{" "}
            <code className="rounded bg-slate-100 px-2 py-0.5">
              copy(localStorage.getItem(&apos;sped-scheduler-v1&apos;))
            </code>
            . Paste the result here.
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="Paste the scheduler save"
            className="w-full rounded-2xl border border-slate-300 px-4 py-3 font-mono text-sm"
          />
          <button
            disabled={text.trim() === ""}
            onClick={() => {
              setError(null);
              setNote(null);
              try {
                const imported = importFromText(text);
                applyImport(imported);
                report({
                  students: imported.students.length,
                  adults: imported.adults.length,
                  blocks: imported.schedule.blocks.length,
                });
                setText("");
                setShowPaste(false);
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
            className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white disabled:opacity-40"
          >
            Import pasted save
          </button>
        </div>
      )}

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">{error}</p>}
      {note && !error && (
        <p className="rounded-2xl bg-green-50 px-4 py-3 text-green-800">{note}</p>
      )}
    </section>
  );
}
