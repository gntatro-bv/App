import { useCallback, useEffect, useRef, useState } from "react";
import type { GoalDef } from "../types";
import { THERAPIES } from "../types";
import { fmtWhen, todayISO } from "../lib/days";
import { fmtTime, layoutBoard, ownSchedule } from "../lib/board";
import { formatDate } from "../lib/scheduling";
import { videoEmbedUrl } from "../lib/video";
import { NoteBadge } from "./NoteBadge";
import {
  decodeParaConfig,
  fetchEntriesForDate,
  fetchGoalPhotos,
  fetchRoomState,
  insertEntries,
  type ParaEntry as Entry,
  type RoomState,
  type SyncConfig,
} from "../lib/sync";

/** Percent shown for a run of +/− taps: round(100 · correct / attempts). */
function tallyPct(t: boolean[]): number {
  return Math.round((100 * t.filter(Boolean).length) / t.length);
}

const CFG_KEY = "para-entry-config";
const NAME_KEY = "para-entry-name";
const PIN_KEY = "para-entry-pin";
/** Which sign-out epoch this device last authenticated under. */
const EPOCH_KEY = "para-entry-epoch";
const OUTBOX_KEY = "para-entry-outbox";
/** Personal PIN accepted on this device, keyed per para name. */
const PPIN_KEY = (name: string) => `para-entry-ppin:${name}`;

type Cfg = { url: string; anonKey: string; roomId: string };

function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * The para-facing screen, opened from the teacher's link on any device.
 * No password: the link carries the room, the PIN gates first use, and
 * the chosen name sticks in this browser until switched.
 */
export function ParaEntry() {
  const [cfg] = useState<Cfg | null>(() => {
    // Link param wins (lets the teacher re-issue links); else stored.
    const m = window.location.hash.match(/[?&]c=([^&]+)/);
    if (m) {
      const decoded = decodeParaConfig(m[1]);
      if (decoded) {
        localStorage.setItem(CFG_KEY, JSON.stringify(decoded));
        return decoded;
      }
    }
    return loadJSON<Cfg>(CFG_KEY);
  });
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [pinOk, setPinOk] = useState(false);
  const [name, setName] = useState(localStorage.getItem(NAME_KEY) ?? "");
  const [ppinInput, setPpinInput] = useState("");
  // Bumped after a correct personal PIN so the derived check re-runs.
  const [, setPpinNonce] = useState(0);

  const loadRoom = useCallback(async () => {
    if (!cfg) return;
    setError("");
    try {
      const state = await fetchRoomState(cfg);
      if (!state) {
        setError("This room isn't live yet — ask the teacher to Push first.");
        return;
      }
      // The teacher can sign every device out by bumping the epoch; a
      // device holding an older one drops its PIN and name and re-gates.
      const epoch = String(state.sessionEpoch ?? 0);
      if (localStorage.getItem(EPOCH_KEY) !== epoch) {
        for (const k of Object.keys(localStorage))
          if (k.startsWith("para-entry-ppin:")) localStorage.removeItem(k);
        localStorage.removeItem(PIN_KEY);
        localStorage.removeItem(NAME_KEY);
        localStorage.setItem(EPOCH_KEY, epoch);
        setName("");
        setPinOk(false);
        setRoom(state);
        return;
      }
      setRoom(state);
      setPinOk(localStorage.getItem(PIN_KEY) === state.pin);
    } catch {
      setError("Couldn't reach the server. Check your connection and retry.");
    }
  }, [cfg]);

  useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  // Re-fetch names/goals/absences whenever the app comes back into view,
  // so a morning Push from the teacher lands without a manual reload.
  useEffect(() => {
    const onFocus = () => loadRoom();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadRoom]);

  if (!cfg) {
    return (
      <Shell>
        <p className="text-center text-slate-600">
          This page needs the link from your teacher — open it exactly as
          it was sent to you.
        </p>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <p className="mb-3 text-center text-slate-600">{error}</p>
        <button
          onClick={loadRoom}
          className="mx-auto block rounded bg-indigo-600 px-4 py-2 font-medium text-white"
        >
          Retry
        </button>
      </Shell>
    );
  }

  if (!room) {
    return (
      <Shell>
        <p className="text-center text-slate-500">Loading…</p>
      </Shell>
    );
  }

  if (!pinOk) {
    return (
      <Shell>
        <p className="mb-3 text-center text-slate-700">
          Enter the room PIN (ask the teacher).
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pinInput.trim() === room.pin) {
              localStorage.setItem(PIN_KEY, room.pin);
              setPinOk(true);
            } else {
              setPinInput("");
              setError("");
              alert("That PIN doesn't match.");
            }
          }}
          className="flex justify-center gap-2"
        >
          <input
            autoFocus
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            inputMode="numeric"
            className="w-32 rounded border border-slate-300 px-3 py-2 text-center text-xl tracking-widest"
          />
          <button className="rounded bg-indigo-600 px-4 py-2 font-medium text-white">
            Enter
          </button>
        </form>
      </Shell>
    );
  }

  const validName = name && room.paras.includes(name);
  if (!validName) {
    return (
      <Shell>
        <p className="mb-3 text-center text-slate-700">Who are you?</p>
        <div className="flex flex-wrap justify-center gap-2">
          {room.paras.map((p) => (
            <button
              key={p}
              onClick={() => {
                localStorage.setItem(NAME_KEY, p);
                setName(p);
              }}
              className="rounded-lg border-2 border-slate-300 bg-white px-5 py-3 text-lg font-semibold hover:border-indigo-400"
            >
              {p}
            </button>
          ))}
          {room.paras.length === 0 && (
            <p className="text-sm text-slate-500">
              No paras are checked in the teacher's Staff panel yet.
            </p>
          )}
        </div>
      </Shell>
    );
  }

  // Second gate: a personal PIN, only if the teacher set one for this para.
  // Read fresh from localStorage each render (keyed by name) so switching
  // names re-gates and a stored PIN never flashes the form.
  const personalRequired = room.paraPins?.[name];
  const personalOk =
    !personalRequired ||
    localStorage.getItem(PPIN_KEY(name)) === personalRequired;

  if (!personalOk) {
    return (
      <Shell>
        <p className="mb-1 text-center text-slate-700">
          Enter <span className="font-semibold">{name}</span>'s personal PIN.
        </p>
        <p className="mb-3 text-center text-xs text-slate-500">
          Not you?{" "}
          <button
            onClick={() => {
              localStorage.removeItem(NAME_KEY);
              setName("");
              setPpinInput("");
            }}
            className="underline"
          >
            pick a different name
          </button>
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ppinInput.trim() === personalRequired) {
              localStorage.setItem(PPIN_KEY(name), personalRequired);
              setPpinInput("");
              setPpinNonce((n) => n + 1);
            } else {
              setPpinInput("");
              alert("That personal PIN doesn't match.");
            }
          }}
          className="flex justify-center gap-2"
        >
          <input
            autoFocus
            type="password"
            value={ppinInput}
            onChange={(e) => setPpinInput(e.target.value)}
            inputMode="numeric"
            className="w-32 rounded border border-slate-300 px-3 py-2 text-center text-xl tracking-widest"
          />
          <button className="rounded bg-indigo-600 px-4 py-2 font-medium text-white">
            Enter
          </button>
        </form>
      </Shell>
    );
  }

  return (
    <EntryScreen
      cfg={cfg}
      room={room}
      name={name}
      onSwitchName={() => {
        localStorage.removeItem(NAME_KEY);
        setName("");
        setPpinInput("");
      }}
      onRefresh={loadRoom}
    />
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-6 text-center text-2xl font-bold">
        📊 Score Entry
      </h1>
      {children}
    </div>
  );
}

function EntryScreen({
  cfg,
  room,
  name,
  onSwitchName,
  onRefresh,
}: {
  cfg: Cfg;
  room: RoomState;
  name: string;
  onSwitchName: () => void;
  onRefresh: () => void;
}) {
  const today = todayISO();
  const [studentId, setStudentId] = useState(room.students[0]?.id ?? "");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** Per-goal run of +/− taps (true = correct) feeding the % box live. */
  const [tallies, setTallies] = useState<Record<string, boolean[]>>({});
  /** Optional one-line note to the teacher, per goal, sent with the score. */
  const [goalNotes, setGoalNotes] = useState<Record<string, string>>({});
  /** Today's schedule view: just this para's blocks vs the whole room. */
  const [schedMine, setSchedMine] = useState(true);
  /** Scores staged for the "Are you sure?" confirmation before sending. */
  const [pending, setPending] = useState<{
    queue: Entry[];
    newSubmitted: typeof submitted;
    lines: { label: string; text: string; note?: string }[];
  } | null>(null);
  /** key `${studentId}:${goalId}` → latest score today, who logged it, when,
   * plus the raw tally (c/a) and note when the entry carried them. */
  const [submitted, setSubmitted] = useState<
    Record<
      string,
      { value: number; by: string; at?: string; c?: number; a?: number; note?: string }
    >
  >({});
  /** Routine tasks ticked but not yet sent, keyed `${studentId}:${therapy}:${itemId}`. */
  const [routineChecks, setRoutineChecks] = useState<Record<string, boolean>>({});
  const [outbox, setOutbox] = useState<Entry[]>(
    () => loadJSON<Entry[]>(OUTBOX_KEY) ?? [],
  );
  const [status, setStatus] = useState("");
  /** ⓘ popup content. Photos are named, not carried: the sheet fetches
   * them on open so the room state stays small. */
  const [help, setHelp] = useState<{
    title: string;
    ownerId: string;
    directions?: string;
    videoUrl?: string;
    photoCount?: number;
  } | null>(null);

  const student = room.students.find((s) => s.id === studentId);

  // Absences only count when the room state was pushed TODAY — a stale
  // push must not carry yesterday's absent list into today.
  const absentIds =
    room.pushedAt?.slice(0, 10) === today ? room.absentToday ?? [] : [];

  /** created_at of the newest entry already merged, so the repeat polls
   * ask only for what came after it. Empty = fetch the whole day. */
  const seenThrough = useRef("");

  // Everything logged today by ANYONE (teacher included) + own outbox,
  // so already-covered goals can move to the "done" section. Refreshes
  // when switching students, on focus, and every minute — so a score
  // the teacher types on her dashboard shows up here without reloading.
  //
  // Only the first call pulls the day; after that it asks for entries
  // newer than the last one seen. Entries are append-only — a re-score
  // is a new row, not an edit — so merging the newer ones over the map
  // lands in the same place as rebuilding it, for a fraction of the
  // bytes. This runs on every para phone all day, so the difference is
  // the bulk of what the room costs.
  const refreshEntries = useCallback(async () => {
    try {
      const fresh = await fetchEntriesForDate(cfg, today, seenThrough.current);
      const toRow = (e: Entry) => ({
        value: e.value,
        by: e.para_name,
        at: e.created_at,
        ...(e.correct != null && e.attempts != null
          ? { c: e.correct, a: e.attempts }
          : {}),
        ...(e.note ? { note: e.note } : {}),
      });
      for (const e of fresh)
        if (e.created_at && e.created_at > seenThrough.current)
          seenThrough.current = e.created_at;
      setSubmitted((prev) => {
        // The outbox is re-applied every time, not merged once: its rows
        // are the ones NOT yet on the server, and they must keep winning
        // until they are.
        const map = { ...prev };
        for (const e of fresh) map[`${e.student_id}:${e.goal_id}`] = toRow(e);
        for (const e of loadJSON<Entry[]>(OUTBOX_KEY) ?? [])
          map[`${e.student_id}:${e.goal_id}`] = toRow(e);
        return map;
      });
    } catch {
      /* offline is fine — outbox still shows */
    }
  }, [cfg, today]);

  // A new date means a new day's scores: drop the watermark and the map
  // so the next poll re-reads from scratch rather than carrying
  // yesterday's "already scored" marks past midnight.
  useEffect(() => {
    seenThrough.current = "";
    setSubmitted({});
  }, [cfg, today]);

  useEffect(() => {
    refreshEntries();
    const timer = setInterval(refreshEntries, 60_000);
    const onFocus = () => refreshEntries();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshEntries, studentId, name]);

  const flush = useCallback(
    async (queue: Entry[]) => {
      if (queue.length === 0) return;
      try {
        await insertEntries(cfg, queue);
        setOutbox([]);
        localStorage.setItem(OUTBOX_KEY, "[]");
        setStatus(`✓ Saved ${queue.length} score${queue.length === 1 ? "" : "s"} — sent to the teacher.`);
      } catch {
        setOutbox(queue);
        localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
        setStatus("Saved on this device — will send when you're back online.");
      }
    },
    [cfg],
  );

  useEffect(() => {
    const onOnline = () => flush(loadJSON<Entry[]>(OUTBOX_KEY) ?? []);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  /**
   * Ticking a routine (PT/OT/Speech) task only marks it here — it sends
   * on Save, like the goal scores. Sending on the tick meant a mis-tap
   * was already recorded and there was no way to take it back.
   */
  const toggleRoutine = (therapy: string, itemId: string) => {
    if (!student) return;
    const key = `${student.id}:${therapy}:${itemId}`;
    setRoutineChecks((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  };

  /** Send every ticked task in one therapy section. */
  const saveRoutines = (therapy: string, itemIds: string[]) => {
    if (!student) return;
    const picked = itemIds.filter(
      (id) => routineChecks[`${student.id}:${therapy}:${id}`],
    );
    if (picked.length === 0) return;
    const at = new Date().toISOString();
    const nextSubmitted = { ...submitted };
    const nextChecks = { ...routineChecks };
    for (const id of picked) {
      nextSubmitted[`${student.id}:${therapy}:${id}`] = { value: 1, by: name, at };
      delete nextChecks[`${student.id}:${therapy}:${id}`];
    }
    setSubmitted(nextSubmitted);
    setRoutineChecks(nextChecks);
    flush([
      ...outbox,
      ...picked.map((id) => ({
        room_id: cfg.roomId,
        student_id: student.id,
        goal_id: `${therapy}:${id}`,
        date: today,
        value: 1,
        para_name: name,
      })),
    ]);
  };

  const tapTally = (goalId: string, correct: boolean) => {
    const next = [...(tallies[goalId] ?? []), correct];
    setTallies({ ...tallies, [goalId]: next });
    setDrafts({ ...drafts, [goalId]: String(tallyPct(next)) });
  };

  /** Take back the last tap; an empty tally clears the score box too. */
  const undoTally = (goalId: string) => {
    const cur = tallies[goalId] ?? [];
    if (cur.length === 0) return;
    const next = cur.slice(0, -1);
    setTallies({ ...tallies, [goalId]: next });
    setDrafts({
      ...drafts,
      [goalId]: next.length > 0 ? String(tallyPct(next)) : "",
    });
  };

  /** Gather typed scores, then open the "Are you sure?" confirmation
   * instead of sending straight away. */
  const save = () => {
    if (!student) return;
    const queue = [...outbox];
    const newSubmitted = { ...submitted };
    const lines: { label: string; text: string; note?: string }[] = [];
    for (const g of student.goals) {
      const raw = drafts[g.id]?.trim();
      if (!raw) continue;
      const n = Number(raw);
      if (Number.isNaN(n)) continue;
      const value = Math.max(0, Math.min(g.max, n));
      const tally = tallies[g.id];
      const note = goalNotes[g.id]?.trim();
      queue.push({
        room_id: cfg.roomId,
        student_id: student.id,
        goal_id: g.id,
        date: today,
        value,
        para_name: name,
        ...(tally?.length
          ? { correct: tally.filter(Boolean).length, attempts: tally.length }
          : {}),
        ...(note ? { note } : {}),
      });
      newSubmitted[`${student.id}:${g.id}`] = {
        value,
        by: name,
        at: new Date().toISOString(),
        ...(tally?.length
          ? { c: tally.filter(Boolean).length, a: tally.length }
          : {}),
        ...(note ? { note } : {}),
      };
      lines.push({
        label: g.label,
        text: `${value}${g.type === "percent" ? "%" : ` / ${g.max}`}${
          tally?.length ? ` (${tally.filter(Boolean).length}/${tally.length})` : ""
        }`,
        note: note || undefined,
      });
    }
    if (queue.length === outbox.length) {
      setStatus("Nothing to save — type at least one score.");
      return;
    }
    setPending({ queue, newSubmitted, lines });
  };

  /** The para tapped "Yes, submit" — actually send it. */
  const confirmSubmit = () => {
    if (!pending) return;
    setSubmitted(pending.newSubmitted);
    setDrafts({});
    setTallies({});
    setGoalNotes({});
    flush(pending.queue);
    setPending(null);
  };

  return (
    <div className="mx-auto max-w-md p-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">📊 Score Entry</h1>
        <div className="text-right text-xs text-slate-500">
          <div className="font-semibold text-slate-700">{name}</div>
          <button onClick={onSwitchName} className="underline">
            switch name
          </button>
        </div>
      </header>

      {status && (
        <p className="mb-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {status}
        </p>
      )}
      {outbox.length > 0 && (
        <button
          onClick={() => flush(outbox)}
          className="mb-3 w-full rounded border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800"
        >
          {outbox.length} unsent score{outbox.length === 1 ? "" : "s"} — tap to
          retry sending
        </button>
      )}

      {room.schedule &&
        (() => {
          // Only show it when the teacher's last push was for today —
          // otherwise it's a stale day, not "today's" schedule.
          const fresh = room.schedule!.date === today;
          const all = fresh ? room.schedule!.blocks : [];
          const mine = all.filter((b) => b.staff === name);
          const shown = schedMine ? mine : all;
          return (
            <details className="mb-4 rounded-lg border border-slate-200 bg-white">
              <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700">
                🗓 Today's schedule
                <span className="ml-1 font-normal text-slate-400">
                  ({formatDate(today)})
                </span>
              </summary>
              <div className="border-t border-slate-100 px-3 py-2">
                <div className="mb-2 flex overflow-hidden rounded border border-slate-300 text-sm">
                  <button
                    onClick={() => setSchedMine(true)}
                    className={`flex-1 px-3 py-1.5 font-medium ${
                      schedMine
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-slate-600"
                    }`}
                  >
                    Just mine
                  </button>
                  <button
                    onClick={() => setSchedMine(false)}
                    className={`flex-1 px-3 py-1.5 font-medium ${
                      !schedMine
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-slate-600"
                    }`}
                  >
                    Everyone
                  </button>
                </div>
                {shown.length === 0 ? (
                  <p className="py-2 text-center text-sm text-slate-500">
                    {!fresh
                      ? room.teacherName
                        ? `Tell ${room.teacherName} to push the button.`
                        : "Ask your teacher to push today's schedule."
                      : schedMine
                        ? "Nothing assigned to you today."
                        : "No schedule for today."}
                  </p>
                ) : schedMine ? (
                  // The time is said once per block, with everyone the para
                  // has then gathered under what they're doing — rather than
                  // one row per child repeating the same time.
                  <div className="flex flex-col">
                    {ownSchedule(shown).map((row) => (
                      <div
                        key={row.time}
                        className="flex items-baseline gap-3 border-b border-slate-100 py-1.5 text-sm last:border-0"
                      >
                        <span className="w-24 shrink-0 font-semibold tabular-nums text-slate-600">
                          {row.time}
                        </span>
                        <span className="min-w-0 flex-1">
                          {row.groups.map((g, i) => (
                            <span key={i} className="block leading-snug">
                              <span className="font-semibold">
                                {g.students.join(", ")}
                              </span>
                              <span className="text-slate-700">
                                {" · "}
                                {g.activity}
                              </span>
                              {g.service ? (
                                <span className="text-slate-500">
                                  {" "}
                                  ({g.service})
                                </span>
                              ) : null}
                            </span>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  (() => {
                    // Everyone at a glance: time rows × staff columns, so
                    // concurrent blocks sit side by side instead of scrolling.
                    const cols = [...new Set(all.map((b) => b.staff ?? "—"))].sort(
                      (a, b) =>
                        a === "—" ? 1 : b === "—" ? -1 : a.localeCompare(b),
                    );
                    // One shared time axis: paras merge their days
                    // differently, so a row per distinct time string leaves
                    // the table full of holes.
                    const { rows, cells } = layoutBoard(
                      all,
                      cols,
                      (b) => b.staff ?? "—",
                    );
                    return (
                      <div className="-mx-1 overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr>
                              <th className="sticky left-0 z-10 bg-white p-1 text-left font-semibold text-slate-500">
                                Time
                              </th>
                              {cols.map((c) => (
                                <th
                                  key={c}
                                  className="border-b border-slate-200 p-1 text-center font-semibold text-slate-700"
                                >
                                  {c === "—" ? "—" : c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row, ri) => (
                              <tr
                                key={row.from}
                                className="border-t border-slate-100"
                              >
                                <td className="sticky left-0 z-10 whitespace-nowrap bg-white p-1 font-medium tabular-nums text-slate-600">
                                  {fmtTime(row.from)}–{fmtTime(row.to)}
                                </td>
                                {cols.map((c) => {
                                  const cell = cells.get(c)?.get(ri);
                                  // null = still covered by a block above.
                                  if (cell === null) return null;
                                  const mineCol = c === name;
                                  const tint = mineCol ? "bg-indigo-50" : "";
                                  if (!cell)
                                    return (
                                      <td
                                        key={c}
                                        className={`p-1 text-center align-top ${tint}`}
                                      />
                                    );
                                  return (
                                    <td
                                      key={c}
                                      rowSpan={cell.span}
                                      className={`p-1 text-center align-top ${tint}`}
                                    >
                                      {cell.blocks.map((b, i) => (
                                        <div key={i} className="leading-tight">
                                          <span className="font-semibold">
                                            {b.student}
                                          </span>
                                          <div className="text-slate-500">
                                            {b.activity}
                                          </div>
                                        </div>
                                      ))}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()
                )}
              </div>
            </details>
          );
        })()}

      <div className="mb-4 flex flex-wrap gap-1.5">
        {room.students.map((st) => {
          const abs = absentIds.includes(st.id);
          return (
            <button
              key={st.id}
              onClick={() => {
                setStudentId(st.id);
                setDrafts({});
                setTallies({});
                setGoalNotes({});
              }}
              title={abs ? "Marked absent today" : undefined}
              className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${
                st.id === studentId
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-300 bg-white text-slate-700"
              } ${abs ? "opacity-50" : ""}`}
            >
              {st.name}
              {abs ? " · abs" : ""}
            </button>
          );
        })}
      </div>

      {student && absentIds.includes(student.id) && (
        <p className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
          🚌 {student.name} is marked absent today — no data needed unless
          they came in later.
        </p>
      )}

      {student && student.goals.length === 0 && (
        <p className="rounded border border-slate-200 bg-white p-4 text-center text-sm text-slate-500">
          {student.name} has no goals set up yet.
        </p>
      )}

      {student && student.goals.length > 0 && (() => {
        const hideScored = room.hideScored !== false;
        // Goals the teacher paused stay hidden until their resume date.
        const activeGoals = student.goals.filter(
          (g) => !g.pausedUntil || g.pausedUntil <= today,
        );
        if (activeGoals.length === 0) {
          return (
            <p className="rounded border border-slate-200 bg-white p-4 text-center text-sm text-slate-500">
              No goals to score for {student.name} right now.
            </p>
          );
        }
        // Order goals so the one assessed least recently is on top. A goal
        // scored today counts as most recent (sinks to the bottom); a goal
        // never assessed (no date) floats to the very top.
        const lastOf = (g: (typeof student.goals)[number]) =>
          submitted[`${student.id}:${g.id}`] ? today : g.lastAssessed ?? "";
        const ordered = [...activeGoals].sort((a, b) =>
          lastOf(a).localeCompare(lastOf(b)),
        );
        const doneToday = ordered.filter(
          (g) => submitted[`${student.id}:${g.id}`] !== undefined,
        );
        const toDo = hideScored
          ? ordered.filter(
              (g) => submitted[`${student.id}:${g.id}`] === undefined,
            )
          : ordered;
        return (
          <div className="flex flex-col gap-2.5">
            {toDo.map((g) => (
              <GoalRow
                key={g.id}
                goal={g}
                draft={drafts[g.id] ?? ""}
                tally={tallies[g.id] ?? []}
                submitted={
                  hideScored
                    ? undefined
                    : submitted[`${student.id}:${g.id}`]
                }
                onChange={(v) => {
                  // Typing a score by hand takes over from the tally.
                  setDrafts({ ...drafts, [g.id]: v });
                  if (tallies[g.id]?.length) {
                    const rest = { ...tallies };
                    delete rest[g.id];
                    setTallies(rest);
                  }
                }}
                onTally={(correct) => tapTally(g.id, correct)}
                onUndoTally={() => undoTally(g.id)}
                note={goalNotes[g.id] ?? ""}
                onNote={(v) => setGoalNotes({ ...goalNotes, [g.id]: v })}
                onHelp={
                  g.directions?.trim() || g.videoUrl?.trim() || g.photoCount
                    ? () =>
                        setHelp({
                          title: g.label,
                          ownerId: g.id,
                          directions: g.directions,
                          videoUrl: g.videoUrl,
                          photoCount: g.photoCount,
                        })
                    : undefined
                }
              />
            ))}
            {toDo.length === 0 && (
              <p className="rounded border border-emerald-200 bg-emerald-50 p-4 text-center text-sm font-medium text-emerald-800">
                All of {student.name}'s goals have a score today. 🎉
              </p>
            )}
            {toDo.length > 0 && (
              <button
                onClick={save}
                className="mt-1 rounded-lg bg-indigo-600 px-4 py-3 text-base font-bold text-white hover:bg-indigo-700"
              >
                Save {student.name}'s scores
              </button>
            )}
            {hideScored && doneToday.length > 0 && (
              <section className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                <h2 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                  ✓ Already scored today
                </h2>
                <div className="flex flex-col gap-1">
                  {doneToday.map((g) => {
                    const s = submitted[`${student.id}:${g.id}`]!;
                    return (
                      <div
                        key={g.id}
                        className="flex items-baseline justify-between gap-2 text-sm"
                      >
                        <span className="min-w-0 truncate text-slate-700">
                          {g.label}
                        </span>
                        <span className="shrink-0 font-semibold text-emerald-800 tabular-nums">
                          {s.value}
                          {g.type === "percent" ? "%" : ""}
                          {s.a ? ` (${s.c}/${s.a})` : ""}{" "}
                          <span className="font-normal text-slate-500">
                            · {s.by}
                            {s.at ? ` · ${fmtWhen(s.at)}` : ""}
                            {s.note ? (
                              <>
                                {" · "}
                                <NoteBadge
                                  note={s.note}
                                  context={`${g.label} — ${s.by}`}
                                  className="text-sm"
                                />
                              </>
                            ) : null}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {student &&
        THERAPIES.map(({ key, label, icon }) => {
          const items =
            key === "pt"
              ? student.pt
              : key === "ot"
                ? student.ot
                : student.slp;
          if (!items?.length) return null;
          const rowKey = (id: string) => `${student.id}:${key}:${id}`;
          const toDo = items.filter((p) => !submitted[rowKey(p.id)]);
          const done = items.filter((p) => submitted[rowKey(p.id)]);
          return (
            <section key={key} className="mt-5">
              <h2 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                {icon} {label} — tick what's done, then save
              </h2>
              <div className="flex flex-col gap-1.5">
                {toDo.map((p) => (
                  <label
                    key={p.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${
                      routineChecks[rowKey(p.id)]
                        ? "border-emerald-300 bg-emerald-50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!routineChecks[rowKey(p.id)]}
                      onChange={() => toggleRoutine(key, p.id)}
                      className="h-5 w-5 accent-emerald-600"
                    />
                    <span className="text-sm font-semibold">{p.label}</span>
                    {(p.directions?.trim() ||
                      p.videoUrl?.trim() ||
                      p.photoCount) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setHelp({
                            title: p.label,
                            ownerId: p.id,
                            directions: p.directions,
                            videoUrl: p.videoUrl,
                            photoCount: p.photoCount,
                          });
                        }}
                        title="Directions"
                        className="ml-auto rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-sm font-bold text-indigo-600"
                      >
                        ⓘ
                      </button>
                    )}
                  </label>
                ))}
                {(() => {
                  const ticked = toDo.filter((p) => routineChecks[rowKey(p.id)]);
                  if (ticked.length === 0) return null;
                  return (
                    <button
                      onClick={() => saveRoutines(key, toDo.map((p) => p.id))}
                      className="mt-1 rounded-lg bg-indigo-600 px-4 py-3 text-base font-bold text-white hover:bg-indigo-700"
                    >
                      Save {ticked.length} {label}
                      {ticked.length === 1 ? " task" : " tasks"}
                    </button>
                  );
                })()}
                {toDo.length === 0 && (
                  <p className="rounded border border-emerald-200 bg-emerald-50 p-3 text-center text-sm font-medium text-emerald-800">
                    All of {student.name}'s {label} is done today. 💪
                  </p>
                )}
                {done.length > 0 && toDo.length > 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                    <div className="flex flex-col gap-1">
                      {done.map((p) => {
                        const s = submitted[rowKey(p.id)]!;
                        return (
                          <div
                            key={p.id}
                            className="flex items-baseline justify-between gap-2 text-sm"
                          >
                            <span className="min-w-0 truncate text-slate-700">
                              ✓ {p.label}
                            </span>
                            <span className="shrink-0 text-xs text-slate-500">
                              {s.by}
                              {s.at ? ` · ${fmtWhen(s.at)}` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {done.length > 0 && toDo.length === 0 && (
                  <div className="flex flex-col gap-1 px-1 text-xs text-slate-500">
                    {done.map((p) => {
                      const s = submitted[rowKey(p.id)]!;
                      return (
                        <span key={p.id}>
                          ✓ {p.label} — {s.by}
                          {s.at ? ` · ${fmtWhen(s.at)}` : ""}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })}

      <p className="mt-4 text-center text-xs text-slate-400">
        Today only ({today}).{" "}
        <button onClick={onRefresh} className="underline">
          Refresh names & goals
        </button>
        <br />
        <span title="Which version of the app this device is running">
          build {__BUILD_STAMP__}
        </span>
      </p>

      {pending && (
        <div
          onClick={() => setPending(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-5 shadow-xl"
          >
            <h2 className="mb-1 text-center text-lg font-bold">
              Are you sure you want to submit?
            </h2>
            <p className="mb-3 text-center text-sm text-slate-500">
              {student?.name}'s scores for today:
            </p>
            <div className="mb-4 flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              {pending.lines.map((l, i) => (
                <div key={i} className="text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-slate-700">{l.label}</span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-900">
                      {l.text}
                    </span>
                  </div>
                  {l.note && (
                    <div className="text-xs italic text-slate-500">
                      📝 {l.note}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPending(null)}
                className="flex-1 rounded-lg border border-slate-300 px-4 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
              >
                Go back
              </button>
              <button
                onClick={confirmSubmit}
                className="flex-1 rounded-lg bg-emerald-600 px-4 py-3 text-base font-bold text-white hover:bg-emerald-700"
              >
                Yes, submit
              </button>
            </div>
          </div>
        </div>
      )}

      {help && (
        <HelpSheet {...help} cfg={cfg} onClose={() => setHelp(null)} />
      )}
    </div>
  );
}

/**
 * Photos already fetched, kept for the life of the page.
 *
 * The ⓘ sheet unmounts when it closes, so without this a para checking
 * the same stander setup six times in a day pulls the same ~70KB six
 * times. Bounded because a phone should not end the day holding every
 * picture in the room; oldest out first.
 */
const photoCache = new Map<string, string[]>();
const PHOTO_CACHE_MAX = 24;

function rememberPhotos(key: string, photos: string[]): void {
  photoCache.delete(key); // re-insert so it counts as most recent
  photoCache.set(key, photos);
  while (photoCache.size > PHOTO_CACHE_MAX)
    photoCache.delete(photoCache.keys().next().value!);
}

/**
 * One example photo, or the space it will occupy while it loads. The
 * placeholder is 3:2 — the shape a downscaled phone photo lands in — so
 * the directions do not jump around when the picture arrives.
 *
 * Module level on purpose: declared inside HelpSheet it would be a new
 * component type on every render, remounting the <img> and re-fetching
 * the picture each time.
 */
function HelpPic({
  src,
  alt,
  failed,
}: {
  src: string;
  alt: string;
  failed: boolean;
}) {
  if (src)
    return (
      <img
        src={src}
        alt={alt}
        className="w-full rounded border border-slate-200 object-contain"
      />
    );
  return (
    <div className="flex aspect-[3/2] w-full items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
      {failed ? "Photo didn't load" : "Loading photo…"}
    </div>
  );
}

/** The ⓘ popup: directions with photos placed at their [photo N] tags,
 * plus an embedded video model.
 *
 * The photos are fetched here rather than shipped in the room state —
 * they are big, and most sheets are never opened. `photoCount` comes
 * down with the goal, so the slots can be held open at the right size
 * while they load instead of the text jumping when they arrive. */
function HelpSheet({
  title,
  ownerId,
  directions,
  videoUrl,
  photoCount,
  cfg,
  onClose,
}: {
  title: string;
  ownerId: string;
  directions?: string;
  videoUrl?: string;
  photoCount?: number;
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">;
  onClose: () => void;
}) {
  const embed = videoUrl?.trim() ? videoEmbedUrl(videoUrl.trim()) : null;
  const want = photoCount ?? 0;
  const cacheKey = `${cfg.roomId}:${ownerId}`;
  // Seeded from the cache so a second open paints immediately instead of
  // flashing placeholders at a picture the phone already has.
  const [loaded, setLoaded] = useState<string[] | null>(
    () => photoCache.get(cacheKey) ?? null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!want) return;
    const hit = photoCache.get(cacheKey);
    if (hit) {
      setLoaded(hit);
      setFailed(false);
      return;
    }
    let off = false;
    setLoaded(null);
    setFailed(false);
    fetchGoalPhotos(cfg, ownerId)
      .then((p) => {
        if (off) return;
        setLoaded(p);
        // Fewer than promised means the row isn't up yet — most likely
        // the teacher hasn't pushed since photos moved out of the room
        // state. Say so in the slot rather than leaving a bare marker,
        // and don't cache it: a push should fix it without a reload.
        if (p.length < want) setFailed(true);
        else rememberPhotos(cacheKey, p);
      })
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
    };
  }, [cacheKey, cfg, ownerId, want]);

  // Until they land, stand in placeholders so the "Photo N:" markers
  // still resolve and the directions read in the right order. Padded to
  // the promised count so a short answer keeps its slots too.
  const pics: string[] = Array.from(
    { length: Math.max(want, loaded?.length ?? 0) },
    (_, i) => loaded?.[i] ?? "",
  );

  // "Photo N:" lines place the matching picture right there, with any
  // text after the colon shown as its caption. Legacy [photo N] tags
  // render the same way; unreferenced photos come after the text.
  const used = new Set<number>();
  const blocks: React.ReactNode[] = [];
  const norm = (directions ?? "").replace(/\[photo (\d+)\]/g, "\nPhoto $1:\n");
  let buf: string[] = [];
  const flush = (key: string) => {
    const text = buf.join("\n").replace(/^\n+|\n+$/g, "");
    buf = [];
    if (text.trim()) {
      blocks.push(
        <p
          key={key}
          className="whitespace-pre-line rounded bg-slate-50 p-3 text-sm text-slate-700"
        >
          {text}
        </p>,
      );
    }
  };
  norm.split("\n").forEach((line, li) => {
    const m = /^\s*Photo (\d+):(.*)$/.exec(line);
    const idx = m ? Number(m[1]) - 1 : -1;
    if (m && pics[idx] !== undefined) {
      flush(`t${li}`);
      used.add(idx);
      const caption = m[2].trim();
      if (caption) {
        blocks.push(
          <p key={`c${li}`} className="text-xs font-semibold text-slate-600">
            Photo {m[1]}: {caption}
          </p>,
        );
      }
      blocks.push(
        <HelpPic
          key={`p${li}`}
          src={pics[idx]}
          alt={`${title} example ${m[1]}`}
          failed={failed}
        />,
      );
    } else {
      buf.push(line);
    }
  });
  flush("tend");
  const extras = pics.filter((_, i) => !used.has(i));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-xl"
      >
        <h2 className="mb-2 text-base font-bold">{title} — Directions</h2>
        {(blocks.length > 0 || extras.length > 0) && (
          <div className="mb-3 flex flex-col gap-2">
            {blocks}
            {extras.map((src, i) => (
              <HelpPic
                key={`x${i}`}
                src={src}
                alt={`${title} example`}
                failed={failed}
              />
            ))}
          </div>
        )}
        {embed && (
          <div className="mb-2 aspect-video w-full overflow-hidden rounded border border-slate-200">
            <iframe
              src={embed}
              title={`${title} video model`}
              allow="autoplay; encrypted-media"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
        )}
        {videoUrl?.trim() && (
          <a
            href={videoUrl.trim()}
            target="_blank"
            rel="noreferrer"
            className="mb-1 block text-center text-xs text-indigo-600 underline"
          >
            {embed
              ? "Video not loading? Open it in a new tab ↗"
              : "▶ Open the video ↗"}
          </a>
        )}
        <button
          onClick={onClose}
          className="mt-2 w-full rounded bg-indigo-600 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-700"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function GoalRow({
  goal,
  draft,
  tally,
  submitted,
  note,
  onChange,
  onTally,
  onUndoTally,
  onNote,
  onHelp,
}: {
  goal: GoalDef;
  draft: string;
  tally: boolean[];
  submitted: { value: number; by: string; at?: string } | undefined;
  note: string;
  onChange: (v: string) => void;
  onTally: (correct: boolean) => void;
  onUndoTally: () => void;
  onNote: (v: string) => void;
  onHelp?: () => void;
}) {
  const unit = goal.type === "percent" ? "%" : ` / ${goal.max}`;
  // Live trial counting only makes sense for % goals — numeric goals
  // (raw counts) keep the plain type-in box.
  const showTally = goal.type === "percent";
  const attempts = tally.length;
  const correct = tally.filter(Boolean).length;
  const [noteOpen, setNoteOpen] = useState(false);
  return (
    <label className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3">
      <span className="flex items-center gap-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight">
          {goal.label}
          {onHelp && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onHelp();
              }}
              title="Directions"
              className="ml-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-1.5 text-xs font-bold text-indigo-600"
            >
              ⓘ
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setNoteOpen(!noteOpen);
            }}
            title="Add a note for the teacher (sent with the score)"
            className={`ml-1.5 rounded-full border px-1.5 text-xs ${
              note.trim() || noteOpen
                ? "border-amber-300 bg-amber-50 text-amber-700"
                : "border-slate-200 bg-slate-50 text-slate-400"
            }`}
          >
            📝
          </button>
        </span>
        {submitted !== undefined && (
          <span className="text-xs text-emerald-700">
            ✓ logged today: {submitted.value}
            {goal.type === "percent" ? "%" : ""} · {submitted.by}
            {submitted.at ? ` · ${fmtWhen(submitted.at)}` : ""}
          </span>
        )}
      </span>
      {showTally && (
        <span className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Correct"
            onClick={(e) => {
              e.preventDefault();
              onTally(true);
            }}
            className="h-10 w-10 rounded-lg border border-emerald-300 bg-emerald-50 text-xl font-bold text-emerald-700 active:bg-emerald-100"
          >
            +
          </button>
          <button
            type="button"
            title="Incorrect — counts the attempt"
            onClick={(e) => {
              e.preventDefault();
              onTally(false);
            }}
            className="h-10 w-10 rounded-lg border border-rose-300 bg-rose-50 text-xl font-bold text-rose-700 active:bg-rose-100"
          >
            −
          </button>
          <button
            type="button"
            title="Undo last tap"
            disabled={attempts === 0}
            onClick={(e) => {
              e.preventDefault();
              onUndoTally();
            }}
            className="h-10 w-8 rounded-lg border border-slate-300 bg-white text-base text-slate-600 active:bg-slate-100 disabled:opacity-30"
          >
            ↩
          </button>
        </span>
      )}
      <span className="flex shrink-0 flex-col items-center gap-0.5">
        <span className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={goal.max}
            value={draft}
            onChange={(e) => onChange(e.target.value)}
            placeholder="—"
            className="w-20 rounded border border-slate-300 px-2 py-2.5 text-center text-lg tabular-nums"
          />
          <span className="text-sm text-slate-500">{unit}</span>
        </span>
        {showTally && (
          // Always in the layout so the row doesn't jump on the first tap.
          <span
            className={`text-[11px] font-semibold leading-none tabular-nums text-indigo-600 ${
              attempts > 0 ? "" : "invisible"
            }`}
          >
            {attempts > 0 ? `${correct}/${attempts}` : "0/0"}
          </span>
        )}
      </span>
      </span>
      {(noteOpen || note.trim() !== "") && (
        <input
          value={note}
          onChange={(e) => onNote(e.target.value)}
          onClick={(e) => e.preventDefault()}
          placeholder="Note for the teacher (optional) — sent with the score"
          className="w-full rounded border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
        />
      )}
    </label>
  );
}
