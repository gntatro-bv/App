import type { MeetingSectionKey } from "../../types";
import { useClassStore } from "../../state/useClassStore";

/**
 * Wraps a board panel so it can be switched off from the board itself. The
 * button only appears while the board is in customise mode, so a child cannot
 * dismiss half the morning by mis-tapping.
 */
export function SectionShell({
  sectionKey,
  label,
  customising,
  children,
}: {
  sectionKey: MeetingSectionKey;
  label: string;
  customising: boolean;
  children: React.ReactNode;
}) {
  const enabled = useClassStore((s) => s.settings.sections[sectionKey]);
  const toggleSection = useClassStore((s) => s.toggleSection);

  if (!enabled && !customising) return null;

  if (!enabled) {
    return (
      <section className="flex items-center justify-between gap-4 rounded-3xl border-2 border-dashed border-slate-300 px-6 py-4">
        <span className="text-board font-medium text-slate-500">
          {label} — hidden
        </span>
        <button
          onClick={() => toggleSection(sectionKey)}
          className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
        >
          Show
        </button>
      </section>
    );
  }

  return (
    <div className="relative">
      {customising && (
        <button
          onClick={() => toggleSection(sectionKey)}
          aria-label={`Hide ${label}`}
          className="absolute -right-2 -top-2 z-10 touch-target rounded-2xl bg-slate-900 px-5 py-3 text-lg font-semibold text-white shadow-lg"
        >
          Hide {label}
        </button>
      )}
      {children}
    </div>
  );
}
