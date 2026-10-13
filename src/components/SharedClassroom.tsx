import { rememberDeviceHome } from "../lib/deviceHome";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEMO } from "../lib/demo";
import { todayDayKey, todayISO } from "../lib/days";
import { deriveKey, passesCheck, unseal } from "../lib/lockbox";
import {
  roomRules,
  roomStaff,
  roomStudents,
  roomToSchedule,
  type ClassData,
} from "../lib/classData";
import {
  decodeParaConfig,
  type LinkConfig,
  fetchAttendance,
  fetchClassKey,
  fetchClassPhoto,
  fetchClassSettings,
  fetchRoomState,
  pushAttendance,
  type RoomState,
} from "../lib/sync";
import { PhotoContext } from "./Face";
import { MorningMeeting } from "./MorningMeeting";
import { RotationBoard } from "./RotationBoard";

type Cfg = LinkConfig;

/** Faces are the expensive part of this page, so once they are open they
 *  stay open — a screen left up all day fetches them once. */
const PASS_KEY = "sped-classroom-pass";
const faceCache = new Map<string, string>();

/**
 * The classroom screens on a link: the same morning meeting and the same
 * rotation board, running on the iPad by the door or the TV on the wall.
 *
 * `viewOnly` is the version to hand round the building: no photographs,
 * and therefore no passcode to hand round with it. Children can still
 * tap themselves in — a screen by the door is for exactly that — but the
 * away button, which is a decision an adult makes, is not on it.
 *
 * Otherwise this is the one page that needs children's photographs to
 * travel, so it is the one page with a passcode. The faces are sealed with a key
 * derived from that passcode before they are ever uploaded, which means
 * the lock is real rather than a screen to click past: a row read
 * straight out of the database is ciphertext, and holding the room link
 * is not enough to open it.
 */
export function SharedClassroom({ viewOnly = false }: { viewOnly?: boolean }) {
  const [cfg] = useState<Cfg | null>(() => {
    if (DEMO) return { url: "demo", anonKey: "demo", roomId: "demo" };
    const m = window.location.hash.match(/[?&]c=([^&]+)/);
    // These screens open the wall copy of the room, so the link has to
    // carry the view key; one from before encryption carries nothing.
    const parsed = m ? decodeParaConfig(m[1]) : null;
    const decoded = parsed?.viewKey ? parsed : null;
    // Remember the link, so an installed icon comes back here rather
    // than to the teacher's app with the config stripped off the hash.
    if (decoded) rememberDeviceHome(window.location.hash);
    return decoded;
  });
  const [tab, setTab] = useState<"meeting" | "rotations">("meeting");
  const [key, setKey] = useState<CryptoKey | null>(null);
  // null while we are still finding out whether this room has faces at all.
  const [locked, setLocked] = useState<boolean | null>(null);
  const [stamp, setStamp] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [attendance, setAttendance] = useState({
    present: [] as string[],
    away: [] as string[],
  });
  // Written by the laptop the moment a setting changes, rather than
  // waiting for the next Push — see pushClassSettings.
  const [live, setLive] = useState<{
    awayRules?: ClassData["rules"];
    meetingPanels?: Record<string, boolean>;
    specialsDay?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const lastLocal = useRef(0);
  const roomStamp = useRef<string>("");
  const today = todayISO();

  // ---- the room itself -------------------------------------------------
  const load = useCallback(async () => {
    if (!cfg) return;
    try {
      const state = await fetchRoomState(cfg);
      if (state) {
        roomStamp.current = state.pushedAt ?? roomStamp.current;
        setRoom(state);
        setError("");
      } else setError("This room isn't live yet — ask the teacher to push.");
    } catch {
      setError("Couldn't reach the server. Retrying…");
    }
  }, [cfg]);

  useEffect(() => {
    void load();
    // Five minutes, like the board: this screen is up from 8:40 to 3:45
    // and the schedule behind it changes a handful of times a day.
    const t = setInterval(load, 5 * 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // ---- the passcode ----------------------------------------------------
  const tryPass = useCallback(
    async (pass: string, remember: boolean): Promise<boolean> => {
      if (!cfg) return false;
      if (DEMO) {
        // No room, no rows, nothing to seal — the demo hands the faces
        // over so the screen can be shown without inventing a passcode.
        setKey(null);
        setLocked(false);
        return true;
      }
      const row = await fetchClassKey(cfg);
      if (!row) {
        setLocked(false);
        return true;
      }
      const k = await deriveKey(pass, cfg.roomId);
      if (!(await passesCheck(k, row.check))) return false;
      if (remember) {
        try {
          localStorage.setItem(PASS_KEY, pass);
        } catch {
          /* a locked-down browser just re-asks tomorrow */
        }
      }
      setKey(k);
      setStamp(row.sentAt);
      setLocked(false);
      return true;
    },
    [cfg],
  );

  /**
   * Work out whether there is anything to unlock.
   *
   * A room with no faces in it has nothing the board doesn't already
   * show, so it opens straight onto initials rather than demanding a
   * passcode for a screen that has none. And a device left in the room
   * should not be asked again every morning.
   */
  useEffect(() => {
    if (!cfg || locked !== null) return;
    let stop = false;
    void (async () => {
      // A view-only screen shows no faces, so there is nothing to unlock
      // and no reason to ask the building for the classroom passcode.
      if (viewOnly) {
        setLocked(false);
        return;
      }
      if (DEMO) {
        if (!stop) setLocked(false);
        return;
      }
      let row = null;
      try {
        row = await fetchClassKey(cfg);
      } catch {
        // Can't tell yet — ask, rather than opening something that
        // should have been locked.
        if (!stop) setLocked(true);
        return;
      }
      if (stop) return;
      if (!row) {
        setLocked(false);
        return;
      }
      setStamp(row.sentAt);
      let saved = "";
      try {
        saved = localStorage.getItem(PASS_KEY) ?? "";
      } catch {
        /* a locked-down browser just re-asks */
      }
      if (saved && (await tryPass(saved, false))) return;
      if (!stop) setLocked(true);
    })();
    return () => {
      stop = true;
    };
  }, [cfg, locked, tryPass, viewOnly]);

  // ---- the faces -------------------------------------------------------
  useEffect(() => {
    if (locked !== false || viewOnly || !cfg || !room) return;
    let stop = false;
    void (async () => {
      const out: Record<string, string> = {};
      const faces = [
        ...room.students.map((s) => s.id),
        ...roomStaff(room).map((s) => s.id),
      ];
      for (const id of faces) {
        const cacheKey = `${cfg.roomId}:${stamp}:${id}`;
        const hit = faceCache.get(cacheKey);
        if (hit) {
          out[id] = hit;
          continue;
        }
        try {
          const blob = await fetchClassPhoto(cfg, id);
          if (!blob) continue;
          const url = key ? await unseal(key, blob) : blob;
          if (!url) continue;
          faceCache.set(cacheKey, url);
          out[id] = url;
        } catch {
          /* a missing face falls back to initials, which is fine */
        }
      }
      if (!stop) setPhotos(out);
    })();
    return () => {
      stop = true;
    };
  }, [locked, viewOnly, cfg, room, key, stamp]);

  // ---- attendance, both ways ------------------------------------------
  const pullAttendance = useCallback(async () => {
    if (!cfg) return;
    // One timer, two small rows: who is here, and how the teacher wants
    // the day split. Both are a few hundred bytes.
    const [row, settings] = await Promise.all([
      fetchAttendance(cfg, today).catch(() => null),
      fetchClassSettings(cfg).catch(() => null),
    ]);
    if (settings) {
      setLive({
        awayRules: settings.awayRules,
        meetingPanels: settings.meetingPanels,
        specialsDay: settings.specialsDay,
      });
      // The laptop uploads the room whenever today's schedule changes
      // and stamps it here. Coming back for it now beats waiting out the
      // five-minute poll with a child drawn under the wrong tag.
      if (
        settings.roomPushedAt &&
        settings.roomPushedAt > (roomStamp.current ?? "")
      ) {
        roomStamp.current = settings.roomPushedAt;
        void load();
      }
    }
    if (!row) return;
    if (Date.parse(row.updatedAt) <= lastLocal.current) return;
    setAttendance({ present: row.present, away: row.away });
  }, [cfg, today, load]);

  useEffect(() => {
    if (locked !== false) return;
    void pullAttendance();
    const t = setInterval(pullAttendance, 60_000);
    return () => clearInterval(t);
  }, [locked, pullAttendance]);

  const write = useCallback(
    (next: { present: string[]; away: string[] }) => {
      setAttendance(next);
      lastLocal.current = Date.now();
      if (!cfg) return;
      void pushAttendance(cfg, {
        kind: "attendance",
        date: today,
        ...next,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [cfg, today],
  );

  // ---- assemble --------------------------------------------------------
  const data: ClassData | null = useMemo(() => {
    if (!room) return null;
    const students = roomStudents(room);
    const day = todayDayKey();
    const idOf = new Map(students.map((s) => [s.name, s.id]));
    // A room pushed on an earlier day would draw yesterday's rotations
    // under today's date, which is worse than drawing none.
    const stale = room.schedule?.date !== today;
    return {
      date: today,
      day,
      students,
      staff: roomStaff(room),
      schedule: stale
        ? ({ [day]: {} } as ClassData["schedule"])
        : roomToSchedule(
            room.schedule?.blocks ?? [],
            idOf,
            day,
            room.schedule?.staffIds ?? {},
          ),
      // The teacher's own absence marks arrive with the room; the ones
      // taken on a screen arrive in the attendance row. Either counts.
      absentIds: [
        ...new Set([
          ...(room.schedule?.date === today ? (room.absentToday ?? []) : []),
          ...attendance.away,
        ]),
      ],
      presentIds: attendance.present.filter(
        (id) => !attendance.away.includes(id),
      ),
      signInOnly: viewOnly
        ? "Signing someone out is done on the teacher's screen."
        : undefined,
      // The settings row is newer than the room by definition — it is
      // written on change, the room only on Push.
      specialsDay: live?.specialsDay ?? room.specialsDay,
      panels:
        live?.meetingPanels ??
        room.meetingPanels ?? { attendance: true, today: true },
      rules: live?.awayRules ?? roomRules(room),
      photos,
      signIn: (id) =>
        write({
          present: [...new Set([...attendance.present, id])],
          away: attendance.away.filter((x) => x !== id),
        }),
      setAway: (id, away) =>
        viewOnly
          ? undefined
          : write({
              present: away
                ? attendance.present.filter((x) => x !== id)
                : attendance.present,
              away: away
                ? [...new Set([...attendance.away, id])]
                : attendance.away.filter((x) => x !== id),
            }),
    };
  }, [room, today, attendance, photos, write, viewOnly, live]);

  if (!cfg)
    return (
      <Frame>
        <p className="text-center text-slate-300">
          This screen needs the link from the teacher — open it exactly as
          it was sent.
        </p>
      </Frame>
    );

  if (locked === null)
    return (
      <Frame>
        <p className="text-center text-slate-400">Opening the classroom…</p>
      </Frame>
    );

  if (locked)
    return (
      <Frame>
        <Keypad onTry={tryPass} error={error} />
      </Frame>
    );

  if (!data)
    return (
      <Frame>
        <p className="text-center text-slate-400">
          {error || "Loading the classroom…"}
        </p>
      </Frame>
    );

  return (
    <PhotoContext.Provider value={photos}>
      <div
        className={`bg-slate-900 p-3 text-white ${
          tab === "rotations"
            ? "flex h-screen flex-col overflow-hidden"
            : "min-h-screen"
        }`}
      >
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(
              [
                ["meeting", "🙋 Morning meeting"],
                ["rotations", "🔄 Rotations"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                data-tab={k}
                onClick={() => setTab(k)}
                className={`rounded-lg px-4 py-2 text-lg font-bold ${
                  tab === k
                    ? "bg-white text-slate-900"
                    : "bg-slate-700 text-slate-200 hover:bg-slate-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="flex items-center gap-3">
            {viewOnly && (
              <span
                data-view-only
                className="rounded-full bg-slate-700 px-3 py-1 text-sm font-semibold text-slate-300"
              >
                👁 View only · sign-in works
              </span>
            )}
            {error && <span className="text-sm text-amber-300">{error}</span>}
          </span>
        </div>
        {tab === "meeting" ? (
          <MorningMeeting data={data} />
        ) : (
          <RotationBoard data={data} />
        )}
      </div>
    </PhotoContext.Provider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-6 text-white">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}

function Keypad({
  onTry,
  error,
}: {
  onTry: (pass: string, remember: boolean) => Promise<boolean>;
  error: string;
}) {
  const [pass, setPass] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  const submit = async () => {
    if (!pass.trim() || busy) return;
    setBusy(true);
    setWrong(false);
    const ok = await onTry(pass.trim(), remember);
    if (!ok) {
      setWrong(true);
      setPass("");
    }
    setBusy(false);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="rounded-2xl bg-slate-800 p-6"
    >
      <h1 className="text-2xl font-extrabold">Classroom screen</h1>
      <p className="mt-1 mb-4 text-sm text-slate-400">
        This screen shows the children's pictures, so it needs the
        classroom passcode.
      </p>
      <input
        data-passcode
        type="password"
        inputMode="text"
        autoFocus
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        placeholder="Passcode"
        className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-3 text-lg text-white placeholder:text-slate-500"
      />
      <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        Remember on this screen
      </label>
      {wrong && (
        <p data-wrong className="mt-3 text-sm font-semibold text-rose-400">
          That passcode doesn't open this room.
        </p>
      )}
      {error && <p className="mt-3 text-sm text-amber-300">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full rounded-lg bg-emerald-500 px-4 py-3 text-lg font-bold text-emerald-950 disabled:opacity-50"
      >
        {busy ? "Opening…" : "Open"}
      </button>
    </form>
  );
}
