import { useState } from "react";
import {
  clearPasscode,
  hasPasscode,
  isUnlocked,
  lockNow,
  setPasscode,
  unlock,
  verify,
} from "../lib/lock";

/** Waved the setup prompt away for this browser session. */
const SKIP = "teacher-lock-skipped";

/**
 * The gate in front of the teacher side. The para page, the schedule
 * board, and the demo are deliberately outside it — those are meant to
 * be opened from a link on someone else's phone.
 */
export function TeacherGate({ children }: { children: React.ReactNode }) {
  // With no passcode set the gate still shows once, to offer one — but
  // it can be waved off, so a fresh install (or a shared demo machine)
  // is never stuck behind a passcode nobody chose.
  const [open, setOpen] = useState(
    () =>
      isUnlocked() ||
      (!hasPasscode() && sessionStorage.getItem(SKIP) === "1"),
  );
  const [entry, setEntry] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const setting = !hasPasscode();

  if (open) return <>{children}</>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (setting) {
      if (entry.trim().length < 4)
        return setError("Use at least 4 characters.");
      if (entry !== confirm) return setError("The two entries don't match.");
      await setPasscode(entry.trim());
      setOpen(true);
      return;
    }
    if (await verify(entry.trim())) {
      unlock();
      setOpen(true);
    } else {
      setEntry("");
      setError("That passcode doesn't match.");
    }
  };

  return (
    <div className="mx-auto max-w-sm p-6">
      <h1 className="mb-1 text-center text-2xl font-bold">🔒 Lesson Planner</h1>
      <p className="mb-4 text-center text-sm text-slate-600">
        {setting
          ? // "the app", not "the browser": the same screen now opens in a
            // desktop window with no browser anywhere in sight.
            "Set a passcode for this device. You'll enter it each time the app reopens."
          : "Enter your passcode."}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <input
          autoFocus
          type="password"
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          placeholder="Passcode"
          className="rounded border border-slate-300 px-3 py-2 text-lg"
        />
        {setting && (
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type it again"
            className="rounded border border-slate-300 px-3 py-2 text-lg"
          />
        )}
        {error && (
          <p className="rounded bg-rose-50 px-2 py-1 text-sm text-rose-700">
            {error}
          </p>
        )}
        <button className="rounded bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700">
          {setting ? "Set passcode" : "Unlock"}
        </button>
      </form>
      {setting && (
        <button
          onClick={() => {
            sessionStorage.setItem(SKIP, "1");
            setOpen(true);
          }}
          className="mx-auto mt-3 block text-sm text-slate-500 underline"
        >
          Not now
        </button>
      )}
      <p className="mt-4 text-center text-xs text-slate-500">
        This locks the screen on this device. It does not encrypt anything —
        keep the device itself signed out and locked.
      </p>
      {!setting && (
        <p className="mt-3 text-center text-xs text-slate-400">
          Forgotten it? There's no reset — clearing it means clearing this
          browser's site data, which also erases the classroom stored here.
          Keep a backup file.
        </p>
      )}
    </div>
  );
}

/** Passcode controls for the Settings page. */
export function PasscodePanel() {
  const [, bump] = useState(0);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState("");
  const on = hasPasscode();

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (on && !(await verify(current.trim())))
      return setMsg("The current passcode doesn't match.");
    if (next.trim().length < 4) return setMsg("Use at least 4 characters.");
    await setPasscode(next.trim());
    setCurrent("");
    setNext("");
    setMsg("Passcode saved.");
    bump((n) => n + 1);
  };

  const remove = async () => {
    if (!(await verify(current.trim())))
      return setMsg("The current passcode doesn't match.");
    if (!confirm("Remove the passcode? Anyone opening this browser gets in."))
      return;
    clearPasscode();
    setCurrent("");
    setMsg("Passcode removed.");
    bump((n) => n + 1);
  };

  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 text-sm font-semibold">
        🔒 Passcode{" "}
        <span
          className={`ml-1 rounded px-1.5 py-0.5 text-xs font-medium ${
            on ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"
          }`}
        >
          {on ? "on" : "off"}
        </span>
      </h2>
      <p className="mb-2 text-xs text-slate-500">
        Locks this device's teacher screens. The para link and the schedule
        board are not affected — those are meant to open without one.
      </p>
      {msg && (
        <p className="mb-2 rounded bg-indigo-50 px-2 py-1 text-sm text-indigo-800">
          {msg}
        </p>
      )}
      <form onSubmit={change} className="flex flex-wrap items-center gap-2">
        {on && (
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Current"
            className="w-32 rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        )}
        <input
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          placeholder={on ? "New passcode" : "Set a passcode"}
          className="w-40 rounded border border-slate-300 px-2 py-1.5 text-sm"
        />
        <button className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
          {on ? "Change" : "Set"}
        </button>
        {on && (
          <>
            <button
              type="button"
              onClick={remove}
              className="rounded border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
            >
              Remove
            </button>
            <button
              type="button"
              onClick={() => {
                lockNow();
                location.reload();
              }}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
            >
              Lock now
            </button>
          </>
        )}
      </form>
    </section>
  );
}
