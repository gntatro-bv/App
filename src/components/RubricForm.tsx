import { useEffect, useMemo, useState } from "react";
import {
  decodeRubricConfig,
  fetchRubricRound,
  submitRubric,
  type RubricRow,
} from "../lib/sync";
import { todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { DEMO } from "../lib/demo";

/**
 * The page a colleague opens.
 *
 * Everything about it assumes someone who has never seen this app, is
 * doing this between classes, and will not come back if it is annoying:
 * no account, no password to invent, their name in a list to tap, and
 * one screen of big buttons per child. Their taps are kept on their own
 * device as they go, so a lesson interrupting them costs nothing.
 *
 * The due date is read off the pushed row, not off this device's clock
 * alone — the round the teacher closed is closed for everybody, and a
 * phone with the wrong date cannot talk its way back in.
 */
export function RubricForm() {
  const param = new URLSearchParams(
    window.location.hash.split("?")[1] ?? "",
  ).get("c");
  const cfg = useMemo(() => (param ? decodeRubricConfig(param) : null), [param]);

  const [row, setRow] = useState<RubricRow | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [me, setMe] = useState("");

  const memKey = cfg ? `rubric-me:${cfg.roundId}` : "";

  useEffect(() => {
    if (!cfg) {
      setError("This link is incomplete. Ask for it again.");
      setLoading(false);
      return;
    }
    let live = true;
    fetchRubricRound(cfg, cfg.roundId)
      .then((r) => {
        if (!live) return;
        if (!r) setError("This rubric is no longer here.");
        setRow(r);
        const saved = localStorage.getItem(memKey) ?? "";
        if (r && r.raters.includes(saved)) setMe(saved);
        if (r && !r.code) setUnlocked(true);
        const savedCode = localStorage.getItem(`${memKey}:code`);
        if (r?.code && savedCode === r.code) setUnlocked(true);
      })
      .catch((e) => live && setError((e as Error).message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [cfg, memKey]);

  if (loading)
    return <Shell><p className="text-slate-500">Opening…</p></Shell>;
  if (error || !row)
    return (
      <Shell>
        <p className="text-slate-700">{error || "Nothing here."}</p>
      </Shell>
    );

  const today = todayISO();
  const closed = !!row.closedAt || today > row.due;
  const who = row.teacherName ?? "the teacher";

  if (closed)
    return (
      <Shell title={row.name}>
        <div
          data-rubric-closed
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900"
        >
          <p className="font-semibold">This one has closed.</p>
          <p className="mt-1 text-sm">
            Answers were due {formatDate(row.due)}. Nothing you send now would
            reach anyone — if you still want to answer, ask {who} to open it
            again and the same link will work.
          </p>
        </div>
      </Shell>
    );

  if (!unlocked)
    return (
      <Shell title={row.name}>
        <p className="mb-2 text-sm text-slate-600">
          {who} sent a code with this link.
        </p>
        <div className="flex gap-2">
          <input
            data-rubric-code
            value={code}
            inputMode="numeric"
            onChange={(e) => setCode(e.target.value)}
            className="w-28 rounded border border-slate-300 px-3 py-2 text-lg tabular-nums"
          />
          <button
            data-rubric-unlock
            onClick={() => {
              if (code.trim() === row.code) {
                localStorage.setItem(`${memKey}:code`, code.trim());
                setUnlocked(true);
              } else setCode("");
            }}
            className="rounded bg-sky-700 px-4 py-2 font-medium text-white"
          >
            Open
          </button>
        </div>
      </Shell>
    );

  if (!me)
    return (
      <Shell title={row.name}>
        <p className="mb-2 text-sm text-slate-600">Which one are you?</p>
        <div className="flex flex-col gap-2">
          {row.raters.map((n) => (
            <button
              key={n}
              data-rubric-me={n}
              onClick={() => {
                localStorage.setItem(memKey, n);
                setMe(n);
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-left text-lg font-medium shadow-sm hover:bg-sky-50"
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Not on the list? Ask {who} to add you.
        </p>
      </Shell>
    );

  const mine = row.items.filter((it) => it.raters.includes(me));

  return (
    <Shell title={row.name}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-slate-600">
          Answering as <span className="font-semibold">{me}</span>
        </span>
        <button
          data-rubric-not-me
          onClick={() => {
            localStorage.removeItem(memKey);
            setMe("");
          }}
          className="rounded bg-slate-200 px-2 py-1 text-xs font-medium"
        >
          Not me
        </button>
      </div>
      {row.note && (
        <p className="mb-3 rounded bg-sky-50 px-3 py-2 text-sm text-sky-900">
          {row.note}
        </p>
      )}
      <p className="mb-3 text-xs text-slate-500">
        Due {formatDate(row.due)}. You can come back and change an answer
        until then.
      </p>
      {mine.length === 0 && (
        <p className="text-slate-600">
          Nothing is being asked of you on this one.
        </p>
      )}
      {mine.map((item) => (
        <ChildCard
          key={`${item.studentId}-${item.goalId}`}
          cfg={cfg!}
          roundId={row.id}
          rater={me}
          item={item}
        />
      ))}
    </Shell>
  );
}

/* --------------------------------------------------------- one child */

function ChildCard({
  cfg,
  roundId,
  rater,
  item,
}: {
  cfg: { url: string; anonKey: string; roomId: string };
  roundId: string;
  rater: string;
  item: RubricRow["items"][number];
}) {
  const draftKey = `rubric-draft:${roundId}:${item.studentId}:${item.goalId}:${rater}`;
  const [scores, setScores] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) ?? "{}");
    } catch {
      return {};
    }
  });
  const [comment, setComment] = useState(
    () => localStorage.getItem(`${draftKey}:note`) ?? "",
  );
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState("");

  const set = (catId: string, level: number) => {
    const next = { ...scores, [catId]: level };
    setScores(next);
    setSent(false);
    try {
      localStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      /* a locked-down browser is not a reason to stop taking taps */
    }
  };

  const written = item.style === "cells";
  const answered = item.categories.filter((c) => scores[c.id]).length;
  const all = answered === item.categories.length;

  const send = async () => {
    setBusy("Sending…");
    try {
      await submitRubric(cfg, {
        roundId,
        studentId: item.studentId,
        goalId: item.goalId,
        rater,
        scores,
        comment,
        date: todayISO(),
      });
      setSent(true);
      setBusy("");
    } catch (e) {
      setBusy(`Didn't send: ${(e as Error).message}`);
    }
  };

  return (
    <div
      data-rubric-child={item.studentId}
      className="mb-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="mb-1 text-lg font-bold">{item.name}</div>
      <div className="mb-3 text-sm text-slate-600">{item.goalLabel}</div>

      {item.categories.map((cat) => (
        <div key={cat.id} className="mb-3">
          <div className="mb-1 text-sm font-medium">{cat.label}</div>
          {cat.help && (
            <div className="mb-1 text-xs text-slate-500">{cat.help}</div>
          )}
          {/* A written-out rubric is sentences, not labels: side by side
              they shrink to two words a line on a phone. So its choices
              stack full width and read as a list, and only the short
              shared labels keep the row of columns. */}
          <div className={written ? "flex flex-col gap-1" : "flex flex-wrap gap-1"}>
            {item.levels.map((label, i) => {
              const level = i + 1;
              const on = scores[cat.id] === level;
              const words = written ? cat.cells?.[i]?.trim() || label : label;
              return (
                <button
                  key={level}
                  data-level={`${item.studentId}|${cat.id}|${level}`}
                  onClick={() => set(cat.id, level)}
                  className={`rounded-lg border px-2 py-3 text-sm font-medium ${
                    written
                      ? "flex w-full items-start gap-2 text-left"
                      : "min-w-[5.5rem] flex-1"
                  } ${
                    on
                      ? "border-sky-700 bg-sky-700 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-sky-50"
                  }`}
                >
                  <span
                    className={
                      written
                        ? `mt-0.5 shrink-0 rounded px-1.5 text-xs font-bold tabular-nums ${
                            on ? "bg-white/20" : "bg-slate-200"
                          }`
                        : "block text-xs opacity-70"
                    }
                  >
                    {level}
                  </span>
                  <span className={written ? "font-normal" : ""}>{words}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <textarea
        data-rubric-comment={item.studentId}
        value={comment}
        onChange={(e) => {
          setComment(e.target.value);
          setSent(false);
          try {
            localStorage.setItem(`${draftKey}:note`, e.target.value);
          } catch {
            /* ignore */
          }
        }}
        rows={2}
        placeholder="Anything worth saying in words (optional)"
        className="mb-2 w-full rounded border border-slate-200 px-2 py-1 text-sm"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          data-rubric-send={item.studentId}
          disabled={answered === 0}
          onClick={send}
          className="rounded-lg bg-sky-700 px-4 py-2 font-medium text-white disabled:bg-slate-300"
        >
          {busy || (sent ? "Sent ✓ — send again" : "Send")}
        </button>
        <span className="text-xs text-slate-500">
          {answered} of {item.categories.length} answered
          {!all && answered > 0 && " — you can send part of it and finish later"}
        </span>
        {DEMO && (
          <span className="text-xs text-slate-400">demo — goes nowhere</span>
        )}
      </div>
      {sent && (
        <p data-rubric-sent className="mt-1 text-xs text-emerald-700">
          Thank you — that reached the classroom.
        </p>
      )}
    </div>
  );
}

function Shell({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100 p-4">
      <div className="mx-auto max-w-xl">
        {title && <h1 className="mb-3 text-xl font-bold">{title}</h1>}
        {children}
      </div>
    </div>
  );
}
