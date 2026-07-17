import { useState } from "react";

/**
 * A tappable 📝 marker that opens the note in a small popup. Hover
 * tooltips don't exist on touchscreens, so every note marker in the app
 * goes through this instead of relying on `title`.
 */
export function NoteBadge({
  note,
  context,
  className,
}: {
  note: string;
  /** Small heading in the popup, e.g. the goal label + who wrote it. */
  context?: string;
  /** Styling for the 📝 trigger itself (position, size). */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        title={note}
        className={className ?? "cursor-pointer"}
      >
        📝
      </button>
      {open && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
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
            <p className="whitespace-pre-line text-sm text-slate-800">
              “{note}”
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
              }}
              className="mt-3 w-full rounded bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
