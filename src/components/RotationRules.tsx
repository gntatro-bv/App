import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { SERVICES } from "../types";
import { DEFAULT_AWAY_RULES, isAway, type AwayRules } from "../lib/rotations";

/**
 * Which blocks the rotation screen puts in the room and which it sends
 * to the "out of the room" column.
 *
 * A tag on its own cannot decide this. In a real week "Gen Ed" covers
 * Specials, which is down the corridor, and Morning Meeting, which is
 * not — so the tag sets the rule and an activity's own name overrides
 * it. The preview at the bottom is the point of the panel: it shows the
 * answer for the week actually loaded, so a change can be checked here
 * rather than by walking to the screen.
 */
export function RotationRules() {
  const rules = usePlanStore((s) => s.awayRules);
  const setAwayRules = usePlanStore((s) => s.setAwayRules);
  const schedule = usePlanStore((s) => s.masterSchedule);

  const set = (patch: Partial<AwayRules>) => setAwayRules({ ...rules, ...patch });

  // Every activity actually painted this week, with the tag it carries.
  const seen = new Map<string, { activity: string; service: string }>();
  for (const day of Object.values(schedule))
    for (const row of Object.values(day))
      for (const c of row) {
        if (!c || !c.activity?.trim()) continue;
        const k = `${c.activity}|${c.service ?? ""}`;
        if (!seen.has(k))
          seen.set(k, { activity: c.activity, service: c.service ?? "" });
      }
  const painted = [...seen.values()].sort((a, b) =>
    a.activity.localeCompare(b.activity),
  );
  const out = painted.filter((c) =>
    isAway({ activity: c.activity, service: c.service } as never, rules),
  );
  const inRoom = painted.filter((c) => !out.includes(c));

  const isDefault =
    JSON.stringify(rules) === JSON.stringify(DEFAULT_AWAY_RULES);

  return (
    <section
      data-rotation-rules
      className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 className="mb-1 text-lg font-semibold">Rotation screen</h2>
      <p className="mb-3 text-sm text-slate-600">
        Who counts as being in the room on{" "}
        <a href="#/rotations" className="text-indigo-600 underline">
          the rotation screen
        </a>
        . Everything else goes to the "out of the room" column with the
        time it comes back.
      </p>

      <h3 className="mb-1.5 text-sm font-bold text-slate-700">By tag</h3>
      <div className="mb-4 flex flex-col gap-1">
        {SERVICES.map((s) => {
          const away = !!rules.tags[s.key];
          return (
            <div
              key={s.key}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1.5"
            >
              <span className="text-sm font-medium text-slate-800">
                {s.label}
              </span>
              <span className="flex overflow-hidden rounded border border-slate-300">
                {([false, true] as const).map((v) => (
                  <button
                    key={String(v)}
                    data-tag-rule={`${s.key}:${v ? "out" : "in"}`}
                    aria-pressed={away === v}
                    onClick={() =>
                      set({ tags: { ...rules.tags, [s.key]: v } })
                    }
                    className={`px-2.5 py-1 text-xs font-semibold ${
                      away === v
                        ? v
                          ? "bg-slate-700 text-white"
                          : "bg-emerald-600 text-white"
                        : "bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {v ? "Out of the room" : "In the room"}
                  </button>
                ))}
              </span>
            </div>
          );
        })}
      </div>

      <WordList
        label="Always out, whatever the tag"
        hint="Specials, lunch, anything down the corridor. Matched as whole words in the activity name."
        words={rules.outWords}
        onChange={(outWords) => set({ outWords })}
        tone="slate"
        field="out"
      />
      <WordList
        label="Always in, whatever the tag"
        hint='Use this when a tag is out but one activity is not — mark "Gen Ed" out of the room and Morning Meeting still belongs here.'
        words={rules.inWords}
        onChange={(inWords) => set({ inWords })}
        tone="emerald"
        field="in"
      />

      <h3 className="mt-4 mb-1.5 text-sm font-bold text-slate-700">
        This week, as the rules stand
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <Preview
          title={`In the room (${inRoom.length})`}
          items={inRoom}
          tone="emerald"
          field="in"
        />
        <Preview
          title={`Out of the room (${out.length})`}
          items={out}
          tone="slate"
          field="out"
        />
      </div>

      {!isDefault && (
        <button
          onClick={() => setAwayRules(DEFAULT_AWAY_RULES)}
          className="mt-3 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          ↩ Back to the defaults
        </button>
      )}
    </section>
  );
}

function WordList({
  label,
  hint,
  words,
  onChange,
  tone,
  field,
}: {
  label: string;
  hint: string;
  words: string[];
  onChange: (v: string[]) => void;
  tone: "slate" | "emerald";
  field: string;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const w = draft.trim();
    if (!w || words.some((x) => x.toLowerCase() === w.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...words, w]);
    setDraft("");
  };
  const chip =
    tone === "emerald"
      ? "bg-emerald-100 text-emerald-900"
      : "bg-slate-200 text-slate-800";
  return (
    <div className="mb-3">
      <h3 className="text-sm font-bold text-slate-700">{label}</h3>
      <p className="mb-1.5 text-xs text-slate-500">{hint}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {words.map((w) => (
          <span
            key={w}
            data-word={`${field}:${w}`}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${chip}`}
          >
            {w}
            <button
              data-word-remove={`${field}:${w}`}
              onClick={() => onChange(words.filter((x) => x !== w))}
              title={`Remove ${w}`}
              className="opacity-60 hover:opacity-100"
            >
              ✕
            </button>
          </span>
        ))}
        <input
          data-word-add={field}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder="+ add"
          className="w-24 rounded border border-slate-300 px-2 py-1 text-xs"
        />
      </div>
    </div>
  );
}

function Preview({
  title,
  items,
  tone,
  field,
}: {
  title: string;
  items: { activity: string; service: string }[];
  tone: "slate" | "emerald";
  field: string;
}) {
  return (
    <div
      data-preview={field}
      className={`rounded border p-2 ${
        tone === "emerald"
          ? "border-emerald-200 bg-emerald-50/50"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">Nothing.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {items.map((c) => (
            <li
              key={`${c.activity}|${c.service}`}
              data-preview-item={c.activity}
              className="text-xs text-slate-700"
            >
              {c.activity}
              <span className="ml-1 text-slate-400">
                {c.service || "untagged"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
