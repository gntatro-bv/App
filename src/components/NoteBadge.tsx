import { useEffect, useState } from "react";

/**
 * A tappable 📝 marker that opens the note in a small popup. Hover
 * tooltips don't exist on touchscreens, so every note marker in the app
 * goes through this instead of relying on `title`.
 *
 * Pass `onSave` and the popup can be written in as well as read — which
 * is how the teacher's Data Tracker gets the same notes the paras have
 * always been able to write. Without it the popup is read-only, which
 * is what a para's own note on someone else's entry should be.
 */
export function NoteBadge({
  note,
  context,
  className,
  onSave,
  placeholder = "What happened — the bit a number can't say",
}: {
  note: string;
  /** Small heading in the popup, e.g. the goal label + who wrote it. */
  context?: string;
  /** Styling for the 📝 trigger itself (position, size). */
  className?: string;
  /** Given, the note becomes editable. Saving "" removes it. */
  onSave?: (text: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(note);
  // Someone else's edit (a para's note arriving on a sync) should show
  // next time the popup opens, not be overwritten by a stale draft.
  useEffect(() => {
    if (open) setDraft(note);
  }, [open, note]);

  const close = () => setOpen(false);
  const save = () => {
    onSave?.(draft);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        data-note-badge
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        title={note || (onSave ? "Add a note" : undefined)}
        className={className ?? "cursor-pointer"}
      >
        📝
      </button>
      {open && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            close();
          }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-4 text-left shadow-xl"
          >
            {context && (
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {context}
              </div>
            )}
            {onSave ? (
              <>
                <textarea
                  data-note-edit
                  autoFocus
                  value={draft}
                  rows={4}
                  placeholder={placeholder}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter is a newline in a note; the shortcut is the
                    // one every other textarea in the world uses.
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
                    if (e.key === "Escape") close();
                  }}
                  className="w-full rounded border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-note-save
                    onClick={save}
                    className="flex-1 rounded bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-700"
                  >
                    Save
                  </button>
                  {note && (
                    <button
                      type="button"
                      data-note-delete
                      onClick={() => {
                        onSave("");
                        setOpen(false);
                      }}
                      className="rounded border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={close}
                    className="rounded border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="whitespace-pre-line text-sm text-slate-800">
                  “{note}”
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    close();
                  }}
                  className="mt-3 w-full rounded bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
