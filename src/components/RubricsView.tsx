import { newKeyString } from "../lib/lockbox";
import { useMemo, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { uid } from "../lib/defaults";
import {
  cellText,
  collectedOn,
  newCode,
  pctOfScale,
  ratersFor,
  roundMark,
  roundState,
  scoreRound,
} from "../lib/rubrics";
import {
  deleteRubricRound,
  encodeRubricLink,
  pushRubricRound,
  isSealed,
  type RubricRow,
} from "../lib/sync";
import type { GoalDef, RubricRound, Student } from "../types";
import { DEMO } from "../lib/demo";

/**
 * Rubrics: asking the adults who see a child somewhere else.
 *
 * A gen-ed teacher, a PE teacher, an art teacher — none of them are in
 * this app and none of them should have to be. They get a link, tap
 * their own name, and tap a level for each thing being asked about.
 *
 * A ROUND is one send. It keeps its own rater list and its own copy of
 * the rubric, so October's answers still mean what they meant even if
 * the rubric is rewritten in January, and the two can be read side by
 * side. Its due date closes it without anyone pressing anything;
 * reopening is the teacher's, and deliberately asks for a new date.
 */
export function RubricsView() {
  const students = usePlanStore((s) => s.students).filter((s) => !s.archived);
  const rounds = usePlanStore((s) => s.rubricRounds);
  const responses = usePlanStore((s) => s.rubricResponses);
  // Only an encrypted room can carry a round; a config from before the
  // security update sends nothing.
  const stored = usePlanStore((s) => s.syncConfig);
  const paused = usePlanStore((s) => s.syncPaused);
  const cfg = isSealed(stored) && !paused ? stored : null;
  const addRound = usePlanStore((s) => s.addRubricRound);
  const today = todayISO();
  const [building, setBuilding] = useState(false);
  const [status, setStatus] = useState("");

  // Every goal that offers a rubric — the only things a round can ask
  // about. A goal without one is simply not on this page.
  const rubricGoals = useMemo(
    () =>
      students.flatMap((st) =>
        st.goals
          .filter((g) => g.rubric && g.rubric.categories.length > 0)
          .map((g) => ({ student: st, goal: g })),
      ),
    [students],
  );

  const sorted = [...rounds].sort((a, b) => (a.due < b.due ? 1 : -1));

  return (
    <div className="mx-auto max-w-5xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Rubrics</h1>
          <p className="text-xs text-slate-500">
            Ask other staff what a child looks like in their room. They need
            no account — just the link and their own name.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="#/data"
            className="rounded bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300"
          >
            ← Data Tracker
          </a>
          <button
            data-new-round
            disabled={rubricGoals.length === 0}
            onClick={() => setBuilding((b) => !b)}
            className="rounded bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800 disabled:bg-slate-300"
          >
            {building ? "Cancel" : "＋ New round"}
          </button>
        </div>
      </div>

      {rubricGoals.length === 0 && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          No goal offers a rubric yet. Open{" "}
          <a href="#/students" className="font-semibold underline">
            Students
          </a>
          , find the goal you want other staff to rate, and tap its ▦ button
          to give it one.
        </div>
      )}

      {!cfg && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {DEMO
            ? "The demo has no classroom to send to, so Send does nothing here — the rounds below already have their answers in."
            : "Set up para sync in Settings first (or finish its security update, or turn cloud sync back on) — a rubric link goes over the same room as the para page, and there is nowhere to send it until that exists."}
        </div>
      )}

      {building && (
        <RoundBuilder
          choices={rubricGoals}
          onCancel={() => setBuilding(false)}
          onCreate={(round) => {
            addRound(round);
            setBuilding(false);
            setStatus(
              `"${round.name}" created — copy the link and send it with the code.`,
            );
          }}
        />
      )}

      {status && (
        <div className="mb-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {status}
        </div>
      )}

      {sorted.length === 0 && !building && (
        <p className="text-sm text-slate-500">Nothing sent yet.</p>
      )}

      <div className="flex flex-col gap-3">
        {sorted.map((round) => (
          <RoundCard
            key={round.id}
            round={round}
            students={students}
            responses={responses}
            today={today}
            onStatus={setStatus}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------- one round */

function RoundCard({
  round,
  students,
  responses,
  today,
  onStatus,
}: {
  round: RubricRound;
  students: Student[];
  responses: ReturnType<typeof usePlanStore.getState>["rubricResponses"];
  today: string;
  onStatus: (s: string) => void;
}) {
  // Only an encrypted room can carry a round; a config from before the
  // security update sends nothing.
  const stored = usePlanStore((s) => s.syncConfig);
  const paused = usePlanStore((s) => s.syncPaused);
  const cfg = isSealed(stored) && !paused ? stored : null;
  const teacherName = usePlanStore(
    (s) => s.staff.find((m) => m.isTeacher)?.name,
  );
  const patch = usePlanStore((s) => s.patchRubricRound);
  const close = usePlanStore((s) => s.closeRubricRound);
  const reopen = usePlanStore((s) => s.reopenRubricRound);
  const remove = usePlanStore((s) => s.removeRubricRound);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");

  const state = roundState(round, today);
  const link =
    cfg && round.key
      ? encodeRubricLink(cfg, round.id, round.key, window.location.href.split("#")[0])
      : "";

  const rows = round.items
    .map((item) => {
      const st = students.find((s) => s.id === item.studentId);
      const goal = st?.goals.find((g) => g.id === item.goalId);
      if (!st || !goal?.rubric) return null;
      return {
        item,
        st,
        goal,
        res: scoreRound(round, item, goal.rubric, responses),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  // A round changed since it was sent still shows the raters the old
  // dates and the old names — the most likely way to be misled here is
  // to reopen one and never send it. The rubrics go into the mark as
  // well, since rewriting one after sending leaves the link asking the
  // old questions.
  const mark = roundMark(
    round,
    JSON.stringify(rows.map((r) => r.goal.rubric)),
  );
  // A round sent before encryption has no key, so its old link opens
  // nothing now — it needs sending again just as much as an edited one.
  const unkeyed = !!round.sentAt && !round.key;
  const stale = round.sentMark !== mark || unkeyed;

  const asked = new Set(rows.flatMap((r) => ratersFor(round, r.item)));
  const done = [...asked].filter((name) =>
    rows.every(
      (r) => !ratersFor(round, r.item).includes(name) || name in r.res.byRater,
    ),
  );

  const chip =
    state === "closed"
      ? { text: `Closed · collected ${formatDate(collectedOn(round))}`, cls: "bg-slate-200 text-slate-700" }
      : state === "past-due"
        ? { text: `Closed on its own · was due ${formatDate(round.due)}`, cls: "bg-amber-100 text-amber-800" }
        : state === "due-today"
          ? { text: "Open · due today", cls: "bg-rose-100 text-rose-800" }
          : { text: `Open · due ${formatDate(round.due)}`, cls: "bg-emerald-100 text-emerald-800" };

  // Sending is what puts the round where the raters can reach it. It is
  // also how a reopen takes effect, since the page reads the due date
  // off the pushed row rather than trusting the device that opens it.
  const send = async () => {
    if (!cfg) return;
    setBusy("Sending…");
    try {
      const row: RubricRow = {
        kind: "rubric",
        id: round.id,
        name: round.name,
        due: round.due,
        closedAt: round.closedAt,
        raters: round.raters,
        note: round.note,
        code: round.code,
        teacherName,
        items: rows.map((r) => ({
          studentId: r.st.id,
          // First name only — the rule the room state follows, and it
          // matters more here: this link leaves the caseload team.
          name: r.st.name,
          goalId: r.goal.id,
          goalLabel: r.goal.label,
          raters: ratersFor(round, r.item),
          levels: r.goal.rubric!.levels,
          style: r.goal.rubric!.style,
          categories: r.goal.rubric!.categories,
        })),
        updatedAt: new Date().toISOString(),
      };
      const key = round.key ?? newKeyString();
      await pushRubricRound(cfg, row, key);
      patch(round.id, {
        key,
        sentAt: new Date().toISOString(),
        sentMark: mark,
      });
      setBusy("");
      onStatus(`"${round.name}" is live. Send the link and the code.`);
    } catch (e) {
      setBusy(`Could not send: ${(e as Error).message}`);
    }
  };

  return (
    <div
      data-round={round.id}
      className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          data-round-toggle
          onClick={() => setOpen((o) => !o)}
          className="text-left text-sm font-bold"
        >
          {open ? "▾" : "▸"} {round.name}
        </button>
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${chip.cls}`}>
          {chip.text}
        </span>
        {stale && (
          <span
            data-round-stale
            className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800"
            title="The link still shows what was last sent. Tap Send / update."
          >
            {unkeyed
              ? "Send again — its old link stopped with the security update"
              : round.sentAt
                ? "Changed since it was sent"
                : "Not sent yet"}
          </span>
        )}
        <span data-round-progress className="text-xs text-slate-500">
          {done.length} of {asked.size} answered · {rows.length}{" "}
          {rows.length === 1 ? "child" : "children"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {link && (
            <button
              data-round-copy
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                onStatus(
                  round.code
                    ? `Link copied. The code is ${round.code}.`
                    : "Link copied.",
                );
              }}
              className="rounded bg-slate-100 px-2 py-1 text-xs font-medium hover:bg-slate-200"
            >
              🔗 Copy link
            </button>
          )}
          <button
            data-round-send
            onClick={send}
            disabled={!cfg}
            className={`rounded px-2 py-1 text-xs font-medium text-white disabled:bg-slate-300 ${
              stale ? "bg-amber-600 hover:bg-amber-700" : "bg-sky-700 hover:bg-sky-800"
            }`}
          >
            {busy || "Send / update"}
          </button>
          {state === "closed" || state === "past-due" ? (
            <button
              data-round-reopen
              onClick={() => {
                const raw = prompt(
                  "Reopen until which date? (YYYY-MM-DD)",
                  addDays(today, 7),
                );
                if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return;
                if (raw < today) {
                  onStatus("That date has already gone by — pick a later one.");
                  return;
                }
                reopen(round.id, raw);
                onStatus(
                  `"${round.name}" is open again until ${formatDate(raw)} — tap Send so the link picks up the new date.`,
                );
              }}
              className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              ↻ Reopen
            </button>
          ) : (
            <button
              data-round-close
              onClick={() => close(round.id)}
              className="rounded bg-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-300"
            >
              Close now
            </button>
          )}
          <button
            onClick={async () => {
              if (!confirm(`Delete "${round.name}" and every answer given to it?`))
                return;
              if (cfg) await deleteRubricRound(cfg, round.id).catch(() => {});
              remove(round.id);
            }}
            title="Delete this round"
            className="px-1 text-sm font-bold text-rose-600"
          >
            ×
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-2 border-t border-slate-100 pt-2">
          {round.code && (
            <div className="mb-2 text-xs text-slate-600">
              Code to send with the link:{" "}
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold tabular-nums">
                {round.code}
              </span>
            </div>
          )}
          {rows.length === 0 && (
            <p className="text-xs text-slate-500">
              The goals this round asked about have been deleted.
            </p>
          )}
          {rows.map((r) => (
            <ResultTable
              key={`${r.st.id}-${r.goal.id}`}
              student={r.st}
              goal={r.goal}
              res={r.res}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------- one child's result */

function ResultTable({
  student,
  goal,
  res,
}: {
  student: Student;
  goal: GoalDef;
  res: ReturnType<typeof scoreRound>;
}) {
  const def = goal.rubric!;
  const raters = Object.keys(res.byRater).sort();
  return (
    <div data-result={`${student.id}-${goal.id}`} className="mb-3">
      <div className="mb-1 text-sm font-semibold">
        {student.name} · <span className="font-normal">{goal.label}</span>
      </div>
      {res.overall === null ? (
        <p className="text-xs text-slate-500">
          Nobody has answered yet
          {res.missing.length ? ` — waiting on ${res.missing.join(", ")}.` : "."}
        </p>
      ) : (
        <>
          <div className="mb-1 flex flex-wrap items-baseline gap-3 text-xs text-slate-500">
            <span>
              <span
                data-result-avg
                className="text-lg font-bold text-slate-900 tabular-nums"
              >
                {res.overall.toFixed(1)}
              </span>{" "}
              of {res.levels}
            </span>
            <span data-result-pct>{res.pct}% of the scale</span>
            <span>
              {res.answered.length}{" "}
              {res.answered.length === 1 ? "rater" : "raters"}
            </span>
            {res.missing.length > 0 && (
              <span className="text-amber-700">
                still to answer: {res.missing.join(", ")}
              </span>
            )}
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-left text-slate-500">
                <th className="border border-slate-200 px-2 py-1">Category</th>
                {raters.map((n) => (
                  <th key={n} className="border border-slate-200 px-2 py-1">
                    {n}
                  </th>
                ))}
                <th className="border border-slate-200 px-2 py-1">Average</th>
              </tr>
            </thead>
            <tbody>
              {def.categories.map((cat) => {
                const stat = res.byCategory[cat.id];
                return (
                  <tr key={cat.id}>
                    <td className="border border-slate-200 px-2 py-1 font-medium">
                      {cat.label}
                    </td>
                    {raters.map((n) => {
                      const v = res.rawByRater?.[n]?.[cat.id];
                      return (
                        <td
                          key={n}
                          className="border border-slate-200 px-2 py-1 text-center tabular-nums"
                          // On a written-out rubric the number alone
                          // says little — hovering gives back the words
                          // they actually chose.
                          title={v ? cellText(def, cat, v - 1) : undefined}
                        >
                          {v ?? "–"}
                        </td>
                      );
                    })}
                    <td
                      className={`border border-slate-200 px-2 py-1 text-center font-semibold tabular-nums ${
                        stat?.split ? "bg-amber-50 text-amber-800" : ""
                      }`}
                      title={
                        stat?.split
                          ? `They disagreed: ${stat.low} to ${stat.high}. An average across that is worth reading twice.`
                          : undefined
                      }
                    >
                      {stat ? stat.avg.toFixed(1) : "–"}
                      {stat?.split ? " ⚠" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-1 text-[11px] text-slate-500">
            {def.style === "cells"
              ? `Written out: each category has its own words for levels 1–${def.levels.length}. Hover a number to see what they picked. `
              : `Level 1 = "${def.levels[0]}", level ${def.levels.length} = "${def.levels[def.levels.length - 1]}". `}
            Percent is where the average sits on this scale, so a {res.levels}
            -point rubric can be read beside a longer one.
          </div>
          {res.comments.length > 0 && (
            <div className="mt-1 flex flex-col gap-0.5 text-[11px] text-slate-600">
              {res.comments.map((c, i) => (
                <div key={i}>
                  <span className="font-medium">{c.rater}:</span> {c.text}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------ making one */

function RoundBuilder({
  choices,
  onCancel,
  onCreate,
}: {
  choices: { student: Student; goal: GoalDef }[];
  onCancel: () => void;
  onCreate: (round: RubricRound) => void;
}) {
  const today = todayISO();
  const [name, setName] = useState(
    `Rubric — ${new Date().toLocaleDateString(undefined, { month: "long" })}`,
  );
  const [due, setDue] = useState(addDays(today, 7));
  const [raters, setRaters] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [perItem, setPerItem] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState("");
  const [code, setCode] = useState(newCode());

  const keyOf = (c: { student: Student; goal: GoalDef }) =>
    `${c.student.id}|${c.goal.id}`;

  const addRater = () => {
    const n = typed.trim();
    if (!n || raters.includes(n)) return setTyped("");
    setRaters([...raters, n]);
    setTyped("");
  };

  const create = () => {
    const items = choices
      .filter((c) => picked.includes(keyOf(c)))
      .map((c) => {
        const only = perItem[keyOf(c)];
        return {
          studentId: c.student.id,
          goalId: c.goal.id,
          ...(only && only.length && only.length < raters.length
            ? { raters: only }
            : {}),
        };
      });
    onCreate({
      id: uid(),
      name: name.trim() || "Rubric",
      opened: today,
      due,
      raters,
      items,
      code: code.trim() || undefined,
      note: note.trim() || undefined,
    });
  };

  const ready = raters.length > 0 && picked.length > 0 && due >= today;

  return (
    <div
      data-round-builder
      className="mb-4 rounded-lg border border-sky-200 bg-sky-50/60 p-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1">
          <span className="font-medium">Name</span>
          <input
            data-round-name
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded border border-sky-200 px-2 py-1"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="font-medium">Answers by</span>
          <input
            data-round-due
            type="date"
            value={due}
            min={today}
            onChange={(e) => setDue(e.target.value)}
            className="rounded border border-sky-200 px-2 py-1"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="font-medium">Code</span>
          <input
            data-round-code
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="none"
            className="w-20 rounded border border-sky-200 px-2 py-1 tabular-nums"
          />
        </label>
      </div>
      <p className="mb-2 text-[11px] text-slate-600">
        After {formatDate(due)} the link stops taking answers and says to ask
        you. It stays that way until you reopen it.
      </p>

      <div className="mb-2">
        <div className="mb-1 text-sm font-medium">Who I'm asking</div>
        <div className="mb-1 flex flex-wrap gap-1">
          {raters.map((n) => (
            <span
              key={n}
              data-rater-chip={n}
              className="flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs shadow-sm"
            >
              {n}
              <button
                onClick={() => {
                  setRaters(raters.filter((r) => r !== n));
                  setPerItem(
                    Object.fromEntries(
                      Object.entries(perItem).map(([k, v]) => [
                        k,
                        v.filter((r) => r !== n),
                      ]),
                    ),
                  );
                }}
                className="font-bold text-slate-400 hover:text-rose-600"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-1">
          <input
            data-rater-input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addRater();
              }
            }}
            placeholder="Type a name and press Enter — they need no account"
            className="flex-1 rounded border border-sky-200 px-2 py-1 text-sm"
          />
          <button
            data-rater-add
            onClick={addRater}
            className="rounded bg-sky-700 px-2 py-1 text-sm font-medium text-white hover:bg-sky-800"
          >
            Add
          </button>
        </div>
      </div>

      <div className="mb-2">
        <div className="mb-1 text-sm font-medium">
          Which children, and which goal
        </div>
        <div className="flex flex-col gap-1">
          {choices.map((c) => {
            const k = keyOf(c);
            const on = picked.includes(k);
            const only = perItem[k] ?? raters;
            return (
              <div key={k} className="rounded bg-white/70 px-2 py-1 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    data-pick-item={k}
                    checked={on}
                    onChange={(e) =>
                      setPicked(
                        e.target.checked
                          ? [...picked, k]
                          : picked.filter((x) => x !== k),
                      )
                    }
                    className="h-4 w-4 accent-sky-700"
                  />
                  <span className="font-medium">{c.student.name}</span>
                  <span className="text-slate-500">{c.goal.label}</span>
                  <span className="text-slate-400">
                    {c.goal.rubric!.categories.length} categories ·{" "}
                    {c.goal.rubric!.levels.length} levels
                  </span>
                </label>
                {on && raters.length > 0 && (
                  <div className="ml-6 mt-0.5 flex flex-wrap items-center gap-1">
                    <span className="text-[11px] text-slate-500">Asked:</span>
                    {raters.map((n) => {
                      const asked = only.includes(n);
                      return (
                        <button
                          key={n}
                          data-item-rater={`${k}|${n}`}
                          onClick={() =>
                            setPerItem({
                              ...perItem,
                              [k]: asked
                                ? only.filter((r) => r !== n)
                                : [...only, n],
                            })
                          }
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            asked
                              ? "bg-sky-700 text-white"
                              : "bg-slate-200 text-slate-500 line-through"
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <label className="mb-2 block text-sm">
        <span className="font-medium">A line for them (optional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Thinking of a typical week, not their best day."
          className="mt-0.5 w-full rounded border border-sky-200 px-2 py-1"
        />
      </label>

      <div className="flex items-center gap-2">
        <button
          data-round-create
          disabled={!ready}
          onClick={create}
          className="rounded bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800 disabled:bg-slate-300"
        >
          Create round
        </button>
        <button
          onClick={onCancel}
          className="rounded bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300"
        >
          Cancel
        </button>
        {!ready && (
          <span className="text-xs text-slate-500">
            Needs at least one name and one child.
          </span>
        )}
      </div>
    </div>
  );
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export { pctOfScale };
