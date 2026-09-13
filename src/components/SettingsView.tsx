import { usePlanStore } from "../state/usePlanStore";
import { RotationRules } from "./RotationRules";
import { dataUrlBytes, downscaleToDataUrl } from "../lib/images";
import { THEME_PRESETS } from "../lib/themes";
import { PasscodePanel } from "./TeacherLock";

const MAX_BG_BYTES = 350_000;


/** Which panels the morning meeting screen shows. Off means not built,
 *  not hidden — the page is only what is switched on. */
function MeetingPanels() {
  const panels = usePlanStore((s) => s.meetingPanels);
  const setMeetingPanel = usePlanStore((s) => s.setMeetingPanel);
  const rows: { key: string; label: string; hint: string }[] = [
    {
      key: "attendance",
      label: "Who is here",
      hint: "Every child's face, big enough to tap. Signing in marks the register everywhere else.",
    },
    {
      key: "today",
      label: "Day and date",
      hint: "The weekday, the date, and which specials day it is.",
    },
  ];
  return (
    <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 text-lg font-semibold">Morning meeting screen</h2>
      <p className="mb-3 text-sm text-slate-600">
        What the class sees at{" "}
        <a href="#/classroom" className="text-indigo-600 underline">
          the morning meeting
        </a>
        . Photographs stay on this device — they are never sent to para
        phones or included in a backup.
      </p>
      {rows.map((r) => (
        <label
          key={r.key}
          className="mb-2 flex items-start gap-2 text-sm last:mb-0"
        >
          <input
            type="checkbox"
            data-panel-toggle={r.key}
            checked={panels[r.key] !== false}
            onChange={(e) => setMeetingPanel(r.key, e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-indigo-600"
          />
          <span>
            <span className="font-medium">{r.label}</span>
            <span className="block text-xs text-slate-500">{r.hint}</span>
          </span>
        </label>
      ))}
    </section>
  );
}

/** Settings: pick the app's background color, or upload a photo. */
export function SettingsView() {
  const appTheme = usePlanStore((s) => s.appTheme);
  const setAppTheme = usePlanStore((s) => s.setAppTheme);
  const weekInfoEnabled = usePlanStore((s) => s.weekInfoEnabled);
  const setWeekInfoEnabled = usePlanStore((s) => s.setWeekInfoEnabled);
  const weekInfoFields = usePlanStore((s) => s.weekInfoFields);
  const setWeekInfoFields = usePlanStore((s) => s.setWeekInfoFields);
  const activePreset = appTheme?.imageData
    ? null
    : appTheme?.preset ?? "default";

  const uploadBackground = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      let data = await downscaleToDataUrl(file, 1600, 0.7);
      if (dataUrlBytes(data) > MAX_BG_BYTES) {
        data = await downscaleToDataUrl(file, 1100, 0.6);
      }
      if (dataUrlBytes(data) > MAX_BG_BYTES) {
        alert("That photo is too detailed to store — try a simpler one.");
        return;
      }
      setAppTheme({ preset: appTheme?.preset ?? "default", imageData: data });
    } catch {
      alert("Couldn't read that image — try a different photo.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex items-center gap-3">
        <a
          href="#/"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Home
        </a>
        <h1 className="text-xl font-bold">Settings</h1>
      </header>

      <PasscodePanel />

      <MeetingPanels />

      <RotationRules />

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold">Background</h2>
        <p className="mb-3 text-sm text-slate-600">
          Applies on this device only — para phones and printouts are not
          affected.
        </p>

        <div className="flex flex-wrap gap-2">
          {THEME_PRESETS.map((t) => (
            <button
              key={t.key}
              onClick={() => setAppTheme({ preset: t.key })}
              className={`flex flex-col items-center gap-1 rounded-lg border-2 p-1.5 ${
                activePreset === t.key
                  ? "border-indigo-500"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span
                className="block h-14 w-20 rounded border border-slate-200"
                style={{ background: t.color }}
              />
              <span className="text-xs font-medium text-slate-700">
                {activePreset === t.key ? "✓ " : ""}
                {t.label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-sm font-semibold text-slate-700">
            Photo background
          </span>
          <label className="cursor-pointer rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
            Upload a photo…
            <input
              type="file"
              accept="image/*"
              onChange={uploadBackground}
              className="hidden"
            />
          </label>
          {appTheme?.imageData && (
            <>
              <span className="text-xs font-medium text-emerald-700">
                ✓ photo background on
              </span>
              <button
                onClick={() =>
                  setAppTheme({ preset: appTheme.preset ?? "default" })
                }
                className="rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100"
              >
                Remove photo
              </button>
            </>
          )}
          <p className="w-full text-xs text-slate-500">
            The photo is softened with a light wash so text stays easy to
            read. It's shrunk automatically before saving.
          </p>
        </div>
      </section>

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold">
          Weekly info column (Calendar)
        </h2>
        <p className="mb-3 text-sm text-slate-600">
          Adds a column to the left of Monday on the Calendar for a core
          word of the week, weekly theme, etc., plus a monthly theme box
          in the header. You type the values on the Calendar itself.
        </p>
        <label className="mb-2 flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={weekInfoEnabled}
            onChange={(e) => setWeekInfoEnabled(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Show the weekly info column
        </label>
        {weekInfoEnabled && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-600">
              Sections in each week's cell ({weekInfoFields.length})
            </span>
            {weekInfoFields.map((f, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  value={f}
                  onChange={(e) =>
                    setWeekInfoFields(
                      weekInfoFields.map((x, j) =>
                        j === i ? e.target.value : x,
                      ),
                    )
                  }
                  className="w-52 rounded border border-slate-300 px-2 py-1 text-sm"
                />
                {weekInfoFields.length > 1 && (
                  <button
                    onClick={() =>
                      setWeekInfoFields(
                        weekInfoFields.filter((_, j) => j !== i),
                      )
                    }
                    className="px-1 text-rose-600"
                    title="Remove section"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() =>
                setWeekInfoFields([
                  ...weekInfoFields,
                  `Section ${weekInfoFields.length + 1}`,
                ])
              }
              className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
            >
              + Add section
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
