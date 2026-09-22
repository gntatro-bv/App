import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { retagWord, unknownLetters, wordInPlay } from "../lib/literacyWords";
import type { LitPointer } from "../types/literacy";

/**
 * The word bank.
 *
 * Tagging a word here IS segmenting it: each part of the word is shown
 * as its own chip carrying the skill it teaches, because that is what a
 * miss gets recorded against. The app proposes the split — longest
 * match against the sequence — and the teacher corrects the awkward
 * ones, which is much faster than typing tags per word.
 */
export function LiteracyWordBank({ pointer }: { pointer?: LitPointer }) {
  const words = usePlanStore((s) => s.litWords);
  const skills = usePlanStore((s) => s.litSkills);
  const addLitWord = usePlanStore((s) => s.addLitWord);
  const updateLitWord = usePlanStore((s) => s.updateLitWord);
  const removeLitWord = usePlanStore((s) => s.removeLitWord);

  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const label = (id?: string) =>
    skills.find((s) => s.id === id)?.label ?? "not in the sequence";

  const shown = useMemo(
    () => (filter ? words.filter((w) => w.skillIds.includes(filter)) : words),
    [words, filter],
  );
  // Only skills some word actually uses — a dropdown of 119 steps, most
  // of which match nothing, is worse than no dropdown.
  const used = skills.filter((s) => words.some((w) => w.skillIds.includes(s.id)));

  return (
    <div data-word-bank>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          draft
            .split(/[\s,]+/)
            .filter(Boolean)
            .forEach(addLitWord);
          setDraft("");
        }}
        className="mb-3 flex flex-wrap items-center gap-2"
      >
        <input
          data-new-word
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="ship shop chest — several at once is fine"
          className="w-80 rounded border border-slate-300 px-3 py-1.5 text-sm"
        />
        <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
          + Add
        </button>
        {used.length > 0 && (
          <select
            data-word-filter
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            <option value="">All {words.length} words</option>
            {used.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({words.filter((w) => w.skillIds.includes(s.id)).length})
              </option>
            ))}
          </select>
        )}
      </form>

      {words.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          No words yet. Type some in — the app splits each one into its
          graphemes against your sequence, so you only fix what it gets
          wrong rather than tagging from scratch.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {shown.map((w) => {
            const live = wordInPlay(w, skills, pointer);
            const unknown = unknownLetters(w);
            return (
              <li
                key={w.id}
                data-word={w.text}
                data-in-play={live ? "yes" : "no"}
                className={`rounded border p-2 text-sm ${
                  live ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-slate-800">
                    {w.text}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {w.segments.map((seg, i) => (
                      <span
                        key={i}
                        data-seg={seg.text}
                        title={label(seg.skillId)}
                        className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                          seg.skillId
                            ? "bg-violet-100 text-violet-900"
                            : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>
                  {!live && (
                    <span
                      data-out-of-play
                      className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800"
                    >
                      past the pointer
                    </span>
                  )}
                  {unknown.length > 0 && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-600">
                      {unknown.length} letter{unknown.length === 1 ? "" : "s"} not in
                      the sequence
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <button
                      data-edit-word={w.text}
                      onClick={() => setEditing(editing === w.id ? null : w.id)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-100"
                    >
                      Tags
                    </button>
                    <button
                      onClick={() => removeLitWord(w.id)}
                      className="rounded px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      ✕
                    </button>
                  </span>
                </div>

                {editing === w.id && (
                  <div className="mt-2 flex flex-wrap gap-3 border-t border-slate-200 pt-2">
                    {w.segments.map((seg, i) => (
                      <label key={i} className="flex flex-col gap-0.5 text-xs">
                        <span className="font-mono font-bold text-slate-700">
                          {seg.text}
                        </span>
                        <select
                          data-seg-skill={`${w.text}:${i}`}
                          value={seg.skillId ?? ""}
                          onChange={(e) => {
                            const next = w.segments.map((x, j) =>
                              j === i
                                ? { ...x, skillId: e.target.value || undefined }
                                : x,
                            );
                            updateLitWord(w.id, retagWord(w, next));
                          }}
                          className="rounded border border-slate-300 px-1 py-0.5 text-xs"
                        >
                          <option value="">— none —</option>
                          {skills.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <p className="w-full text-xs text-slate-500">
                      A split digraph like a–e is not guessed at, because its
                      letters are not next to each other. Put it on the vowel.
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The drill settings, none of which had anywhere to be set. */
export function LiteracyDrillSettings() {
  const order = usePlanStore((s) => s.litPriorityOrder);
  const vowelFocus = usePlanStore((s) => s.litVowelFocus);
  const vowelCap = usePlanStore((s) => s.litVowelCap);
  const presentation = usePlanStore((s) => s.litPresentation);
  const skills = usePlanStore((s) => s.litSkills);
  const set = usePlanStore((s) => s.setLitSetting);

  const LABEL: Record<string, string> = {
    missedYesterday: "Missed in the last session",
    vowels: "Vowels",
    missedVisual: "Missed in today's visual drill",
    remainder: "Everything else, in rotation",
  };
  const vowelCards = [
    ...new Set(skills.filter((s) => s.isVowel).flatMap((s) => s.cards)),
  ];

  return (
    <div data-drill-settings className="flex flex-col gap-4">
      <section className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="mb-1 text-sm font-bold text-slate-800">
          Auditory drill — the order the queue fills
        </h3>
        <p className="mb-2 text-xs text-slate-500">
          Each band takes what it can until the card count is reached. If
          the ones above fill it, the ones below are skipped that day.
        </p>
        <ol className="flex flex-col gap-1">
          {order.map((band, i) => (
            <li
              key={band}
              data-band={band}
              className="flex items-center gap-2 rounded border border-slate-200 px-2 py-1 text-sm"
            >
              <span className="w-5 text-xs text-slate-400">{i + 1}</span>
              <span className="font-medium text-slate-800">{LABEL[band]}</span>
              <span className="ml-auto flex gap-1">
                <button
                  data-band-up={band}
                  disabled={i === 0}
                  onClick={() => {
                    const next = [...order];
                    [next[i - 1], next[i]] = [next[i], next[i - 1]];
                    set("litPriorityOrder", next);
                  }}
                  className="rounded border border-slate-300 px-1.5 text-xs disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  data-band-down={band}
                  disabled={i === order.length - 1}
                  onClick={() => {
                    const next = [...order];
                    [next[i + 1], next[i]] = [next[i], next[i + 1]];
                    set("litPriorityOrder", next);
                  }}
                  className="rounded border border-slate-300 px-1.5 text-xs disabled:opacity-30"
                >
                  ▼
                </button>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="mb-1 text-sm font-bold text-slate-800">
          Most vowels in one drill
        </h3>
        <p className="mb-2 text-xs leading-snug text-slate-600">
          Late in the sequence there are dozens of vowel cards in play.
          Uncapped, the vowel band can fill the whole queue every day and
          the rotation below it never runs — so the consonants stop coming
          up at all. A cap deals a few vowels a day and rotates through
          them, leaving room for the rest.
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {[0, 2, 3, 4, 5, 6, 8].map((n) => (
            <button
              key={n}
              data-vowel-cap={n}
              aria-pressed={vowelCap === n}
              onClick={() => set("litVowelCap", n)}
              className={`rounded px-2.5 py-1 text-sm font-medium ${
                vowelCap === n
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {n === 0 ? "No cap" : n}
            </button>
          ))}
        </div>
        {vowelCap === 0 && vowelCards.length > 8 && (
          <p
            data-cap-warning
            className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800"
          >
            ⚠ {vowelCards.length} vowel cards in your sequence — with no cap,
            the rotation may never run.
          </p>
        )}
      </section>

      {vowelCards.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-3">
          <h3 className="mb-1 text-sm font-bold text-slate-800">
            Which vowels the band prioritises
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            None ticked means all of them.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {vowelCards.map((c) => (
              <button
                key={c}
                data-vowel={c}
                aria-pressed={vowelFocus.includes(c)}
                onClick={() =>
                  set(
                    "litVowelFocus",
                    vowelFocus.includes(c)
                      ? vowelFocus.filter((x) => x !== c)
                      : [...vowelFocus, c],
                  )
                }
                className={`rounded px-2 py-1 font-mono text-sm ${
                  vowelFocus.includes(c)
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {c.replace("_", "–")}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="mb-1 text-sm font-bold text-slate-800">How cards are shown</h3>
        <p className="mb-2 text-xs text-slate-500">
          This changes the order they appear in, never which ones were chosen.
        </p>
        <span className="flex overflow-hidden rounded border border-slate-300">
          {(["random", "priority"] as const).map((v) => (
            <button
              key={v}
              data-presentation={v}
              aria-pressed={presentation === v}
              onClick={() => set("litPresentation", v)}
              className={`px-3 py-1.5 text-sm font-medium ${
                presentation === v
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {v === "random" ? "Shuffled every time" : "In priority order"}
            </button>
          ))}
        </span>
      </section>
    </div>
  );
}
