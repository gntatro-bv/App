import { useCallback, useEffect, useState } from "react";
import type { GoalDef } from "../types";
import { todayISO } from "../lib/days";
import {
  decodeParaConfig,
  fetchOwnEntriesToday,
  fetchRoomState,
  insertEntries,
  type ParaEntry as Entry,
  type RoomState,
} from "../lib/sync";

const CFG_KEY = "para-entry-config";
const NAME_KEY = "para-entry-name";
const PIN_KEY = "para-entry-pin";
const OUTBOX_KEY = "para-entry-outbox";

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

  const loadRoom = useCallback(async () => {
    if (!cfg) return;
    setError("");
    try {
      const state = await fetchRoomState(cfg);
      if (!state) {
        setError("This room isn't live yet — ask the teacher to Push first.");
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

  return (
    <EntryScreen
      cfg={cfg}
      room={room}
      name={name}
      onSwitchName={() => {
        localStorage.removeItem(NAME_KEY);
        setName("");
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
  const [submitted, setSubmitted] = useState<Record<string, number>>({});
  const [outbox, setOutbox] = useState<Entry[]>(
    () => loadJSON<Entry[]>(OUTBOX_KEY) ?? [],
  );
  const [status, setStatus] = useState("");

  const student = room.students.find((s) => s.id === studentId);

  // What this para already logged today (server + unsent outbox).
  useEffect(() => {
    (async () => {
      try {
        const own = await fetchOwnEntriesToday(cfg, name, today);
        const map: Record<string, number> = {};
        for (const e of own) map[`${e.student_id}:${e.goal_id}`] = e.value;
        for (const e of outbox) map[`${e.student_id}:${e.goal_id}`] = e.value;
        setSubmitted(map);
      } catch {
        /* offline is fine — outbox still shows */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, name, today]);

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

  const save = () => {
    if (!student) return;
    const queue = [...outbox];
    const newSubmitted = { ...submitted };
    for (const g of student.goals) {
      const raw = drafts[g.id]?.trim();
      if (!raw) continue;
      const n = Number(raw);
      if (Number.isNaN(n)) continue;
      const value = Math.max(0, Math.min(g.max, n));
      queue.push({
        room_id: cfg.roomId,
        student_id: student.id,
        goal_id: g.id,
        date: today,
        value,
        para_name: name,
      });
      newSubmitted[`${student.id}:${g.id}`] = value;
    }
    if (queue.length === outbox.length) {
      setStatus("Nothing to save — type at least one score.");
      return;
    }
    setSubmitted(newSubmitted);
    setDrafts({});
    flush(queue);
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

      <div className="mb-4 flex flex-wrap gap-1.5">
        {room.students.map((st) => (
          <button
            key={st.id}
            onClick={() => {
              setStudentId(st.id);
              setDrafts({});
            }}
            className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${
              st.id === studentId
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {st.name}
          </button>
        ))}
      </div>

      {student && student.goals.length === 0 && (
        <p className="rounded border border-slate-200 bg-white p-4 text-center text-sm text-slate-500">
          {student.name} has no goals set up yet.
        </p>
      )}

      {student && student.goals.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {student.goals.map((g) => (
            <GoalRow
              key={g.id}
              goal={g}
              draft={drafts[g.id] ?? ""}
              submitted={submitted[`${student.id}:${g.id}`]}
              onChange={(v) => setDrafts({ ...drafts, [g.id]: v })}
            />
          ))}
          <button
            onClick={save}
            className="mt-1 rounded-lg bg-indigo-600 px-4 py-3 text-base font-bold text-white hover:bg-indigo-700"
          >
            Save {student.name}'s scores
          </button>
        </div>
      )}

      <p className="mt-4 text-center text-xs text-slate-400">
        Today only ({today}).{" "}
        <button onClick={onRefresh} className="underline">
          Refresh names & goals
        </button>
      </p>
    </div>
  );
}

function GoalRow({
  goal,
  draft,
  submitted,
  onChange,
}: {
  goal: GoalDef;
  draft: string;
  submitted: number | undefined;
  onChange: (v: string) => void;
}) {
  const unit = goal.type === "percent" ? "%" : ` / ${goal.max}`;
  return (
    <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight">
          {goal.label}
        </span>
        {submitted !== undefined && (
          <span className="text-xs text-emerald-700">
            ✓ logged today: {submitted}
            {goal.type === "percent" ? "%" : ""}
          </span>
        )}
      </span>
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
    </label>
  );
}
