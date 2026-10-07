import type { GoalDef, PtItem } from "../types";
import type { GoalOrder } from "./goalOrder";
import type { AwayRules } from "./rotations";
import {
  DEMO,
  demoClassKey,
  demoClassPhoto,
  demoEntriesForDate,
  demoGetAttendance,
  demoGoalPhotos,
  demoInsertEntries,
  demoPutAttendance,
  demoRoomState,
  demoGetRubric,
  demoPutRubric,
} from "./demo";

/**
 * Para-sync over Supabase's REST API (plain fetch — no SDK).
 *
 * Security model: the room id is an unguessable capability plus a short
 * room PIN paras type once. On top of that, each para can have a personal
 * PIN they type once per device, so a name can't be picked and logged under
 * by someone else. Both PINs sit in the room state in plaintext (like the
 * room PIN always has): they gate who logs under which name, not anyone who
 * already holds the link + anon key. The anon key only permits what the RLS
 * policies in SETUP_SQL allow. Student LAST names never leave the teacher's
 * device in the ROOM state — it carries first names and goal labels only.
 * The teacher's cloud backup (full app snapshot, including full names) is
 * stored under a separate unguessable row id (backupId) that stays on the
 * teacher's device and never appears in para links. Goal photos live in
 * their own rows, keyed by a hash of the room id + the goal id, so the
 * room state stays small enough to poll all day.
 */

export interface SyncConfig {
  url: string;
  anonKey: string;
  roomId: string;
  pin: string;
  /** Private row id for the teacher's cloud backup. Never shared —
   * unlike roomId it is not put into para links. */
  backupId?: string;
  /** Incremented to sign every para device out of this room. */
  sessionEpoch?: number;
}

/** A goal as the para page needs it: the definition plus the last date it
 * was assessed, so the page can order least-recently-scored goals first.
 *
 * Photos are deliberately NOT here — see the photo-row helpers below. */
export type PushedGoal = Omit<GoalDef, "photos"> & {
  lastAssessed?: string;
  /** Scores in the last 30 days, counted at push time — what the
   * "fewest samples" order sorts on. */
  recentSamples?: number;
  /** How many example photos this goal has, so the ⓘ button can promise
   * them before they are fetched. */
  photoCount?: number;
};

/** A routine task as the para page needs it — photos likewise stripped. */
export type PushedPtItem = Omit<PtItem, "photos"> & { photoCount?: number };

/** What paras need to run their screen: names to pick + goals to score. */
export interface RoomState {
  pin: string;
  paras: string[];
  /** Para name → personal PIN. Absent name = no personal gate for them. */
  paraPins?: Record<string, string>;
  /** Routine check-offs sync as entries with goal_id "<therapy>:<itemId>"
   * (pt/ot/slp), value 1. */
  students: {
    id: string;
    name: string;
    /** The child's general-ed teacher, shown under their name on the
     * board the same way the Program Schedule shows it. */
    teacher?: string;
    goals: PushedGoal[];
    pt?: PushedPtItem[];
    ot?: PushedPtItem[];
    slp?: PushedPtItem[];
  }[];
  pushedAt: string;
  /** The teacher's name, so "ask the teacher" can name them instead. The
   * demo leaves it unset on purpose and keeps the generic wording. */
  teacherName?: string;
  /** Bumped to sign every para device out: a device that authenticated
   * under an older epoch clears its stored PIN and name and re-gates. */
  sessionEpoch?: number;
  /** Move already-scored goals to a separate section on the para page. */
  hideScored?: boolean;
  /** How the para page should order goals. Absent means the old
   * behaviour: least recently scored on top. */
  goalOrder?: GoalOrder;
  /** Student ids marked absent on the day this state was pushed. The
   * para page only honors this when pushedAt is from today. */
  absentToday?: string[];
  /** Today's Specials rotation letter, for the morning meeting's date
   * panel. A single character — the schedule itself is already here. */
  specialsDay?: string;
  /** Which morning-meeting panels the teacher has switched on, so the
   * classroom screen shows the same ones as the laptop. */
  meetingPanels?: Record<string, boolean>;
  /** What the rotation screen counts as out of the room, so a linked
   * screen splits the groups exactly as the laptop does. */
  awayRules?: AwayRules;
  /** Today's program schedule for paras (honors per-date overrides), with
   * names already resolved. Tagged with the date it was built for so a
   * stale push isn't shown as "today". staffColors tints the board's
   * cells by covering staff. */
  schedule?: {
    date: string;
    blocks: RoomScheduleBlock[];
    staffColors?: Record<string, string>;
    /** Staff name → their real id. Blocks carry names because that is
     * what the para page prints, but the classroom screen needs the id
     * to find an adult's sealed photograph. Absent on rooms pushed
     * before staff had faces, in which case the name serves as the id
     * and everyone falls back to initials. */
    staffIds?: Record<string, string>;
    /** The day's exceptions — a meeting, a visitor. Short text only,
     * and only today's, so this adds bytes in the tens rather than the
     * thousands to a row that is polled all day. */
    notes?: RoomScheduleNote[];
  };
}

/** A note beside the day, as a board sees it: a time range, the words,
 * and the adults in it BY NAME — a linked screen has no staff list to
 * look an id up in. */
export interface RoomScheduleNote {
  time: string;
  text: string;
  who?: string[];
}

/** One schedule block as paras see it (names, not ids). */
export interface RoomScheduleBlock {
  time: string;
  student: string;
  activity: string;
  /** Covering staff member's name, if assigned. */
  staff?: string;
  /** Short service label (INT-R, Speech…), if set. */
  service?: string;
}

/**
 * para_name on a score the TEACHER typed into the Data Tracker, mirrored
 * to the cloud so para screens can see the goal is already done. It is
 * deliberately not the teacher's real name: the pull skips this marker to
 * avoid an old mirror overwriting a newer local edit, and the teacher
 * also logs from the para page under their real name — those must merge.
 */
export const MIRROR_NAME = "__teacher-mirror";

export interface ParaEntry {
  id?: number;
  room_id: string;
  student_id: string;
  goal_id: string;
  date: string;
  value: number;
  para_name: string;
  created_at?: string;
  /** Raw trial tally behind a percent score (e.g. 2 of 3 → 67). Only
   * present when the +/− buttons were used. */
  correct?: number | null;
  attempts?: number | null;
  /** Optional one-line note from the para ("refused twice, then 4/5"). */
  note?: string | null;
}

export const SETUP_SQL = `-- SPED Planner para-sync setup (run once in Supabase SQL editor)
create table if not exists rooms (
  id uuid primary key,
  state jsonb not null,
  updated_at timestamptz default now()
);
create table if not exists entries (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  student_id text not null,
  goal_id text not null,
  date text not null,
  value double precision not null,
  para_name text not null,
  created_at timestamptz default now(),
  correct double precision,
  attempts double precision,
  note text
);
alter table rooms enable row level security;
alter table entries enable row level security;
create policy "rooms_all" on rooms for all using (true) with check (true);
create policy "entries_select" on entries for select using (true);
create policy "entries_insert" on entries for insert with check (true);`;

/** For rooms set up before trial counts + notes existed: adds the new
 * nullable columns. Safe to run more than once. */
export const UPGRADE_SQL = `alter table entries add column if not exists correct double precision;
alter table entries add column if not exists attempts double precision;
alter table entries add column if not exists note text;`;

function headers(cfg: Pick<SyncConfig, "anonKey">): Record<string, string> {
  return {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${cfg.anonKey}`,
    "Content-Type": "application/json",
  };
}

function rest(cfg: Pick<SyncConfig, "url">, path: string): string {
  // Tolerate someone pasting the full REST endpoint (with /rest/v1
  // already on it) instead of the bare project URL.
  const base = cfg.url.replace(/\/rest\/v1\/?$/i, "").replace(/\/$/, "");
  return `${base}/rest/v1/${path}`;
}

export async function pushRoomState(
  cfg: SyncConfig,
  state: RoomState,
): Promise<void> {
  const res = await fetch(rest(cfg, "rooms"), {
    method: "POST",
    headers: {
      ...headers(cfg),
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify([
      { id: cfg.roomId, state, updated_at: new Date().toISOString() },
    ]),
  });
  if (!res.ok) throw new Error(`Push failed (${res.status})`);
}

export async function fetchRoomState(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
): Promise<RoomState | null> {
  if (DEMO) return demoRoomState();
  const res = await fetch(
    rest(cfg, `rooms?id=eq.${cfg.roomId}&select=state`),
    { headers: headers(cfg) },
  );
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  const rows = (await res.json()) as { state: RoomState }[];
  return rows[0]?.state ?? null;
}

export async function insertEntries(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  entries: ParaEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  if (DEMO) return demoInsertEntries(entries);
  const post = (body: ParaEntry[]) =>
    fetch(rest(cfg, "entries"), {
      method: "POST",
      headers: headers(cfg),
      body: JSON.stringify(body),
    });
  let res = await post(entries);
  // A room whose entries table predates trial counts + notes rejects the
  // new columns (PostgREST 400). Retry without them so scores still land;
  // the teacher can run UPGRADE_SQL whenever.
  const hasExtras = entries.some(
    (e) => e.correct != null || e.attempts != null || e.note != null,
  );
  if (!res.ok && res.status === 400 && hasExtras) {
    res = await post(
      entries.map(({ correct, attempts, note, ...rest }) => rest),
    );
  }
  if (!res.ok) throw new Error(`Save failed (${res.status})`);
}

/** Entries newer than `since` (ISO timestamp), oldest first. */
export async function fetchEntriesSince(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  since: string,
): Promise<ParaEntry[]> {
  const filter = since ? `&created_at=gt.${encodeURIComponent(since)}` : "";
  const res = await fetch(
    rest(
      cfg,
      `entries?room_id=eq.${cfg.roomId}${filter}&order=created_at.asc&select=*`,
    ),
    { headers: headers(cfg) },
  );
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  return (await res.json()) as ParaEntry[];
}

/** The columns the para page actually reads. Naming them instead of
 * `*` drops `id` and `room_id` — a third of every row, on a request that
 * repeats all day. */
const ENTRY_COLS = "student_id,goal_id,date,value,para_name,created_at";
const ENTRY_EXTRAS = ",correct,attempts,note";

/**
 * Entries for one date, by anyone (teacher included).
 *
 * `since` makes the repeat polls incremental: entries are append-only —
 * a re-score inserts a newer row rather than editing the old one — so
 * everything after the newest row already seen is enough to keep the
 * page current. A quiet minute then costs an empty array instead of the
 * whole day's scores over and over.
 */
export async function fetchEntriesForDate(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  date: string,
  since = "",
): Promise<ParaEntry[]> {
  if (DEMO) return demoEntriesForDate(date, since);
  const after = since ? `&created_at=gt.${encodeURIComponent(since)}` : "";
  const get = (cols: string) =>
    fetch(
      rest(
        cfg,
        `entries?room_id=eq.${cfg.roomId}&date=eq.${date}${after}&order=created_at.asc&select=${cols}`,
      ),
      { headers: headers(cfg) },
    );
  let res = await get(ENTRY_COLS + ENTRY_EXTRAS);
  // A room whose entries table predates trial counts + notes rejects the
  // named columns (PostgREST 400), where select=* used to tolerate them.
  if (!res.ok && res.status === 400) res = await get(ENTRY_COLS);
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  return (await res.json()) as ParaEntry[];
}

/** Today's entries by one para (so they can see/fix what they logged). */
export async function fetchOwnEntriesToday(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  paraName: string,
  date: string,
): Promise<ParaEntry[]> {
  const res = await fetch(
    rest(
      cfg,
      `entries?room_id=eq.${cfg.roomId}&para_name=eq.${encodeURIComponent(paraName)}&date=eq.${date}&order=created_at.asc&select=*`,
    ),
    { headers: headers(cfg) },
  );
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  return (await res.json()) as ParaEntry[];
}

/**
 * Example photos, kept OUT of the room state.
 *
 * They are by far the heaviest thing the app stores — a 900px JPEG data
 * URL runs 70–140KB, and a caseload's worth came to 1.6MB, which was 99%
 * of the room payload. The board re-reads that payload every few minutes
 * and never looks at a photo, so the whole caseload's pictures were being
 * pulled down all day to draw a timetable. Now each owner's photos sit in
 * their own row and are fetched once, on the tap that opens the ⓘ sheet.
 *
 * The row id is derived from the room id rather than stored: `rooms.id`
 * is a uuid, so a compound key would need a schema change the teacher
 * would have to run by hand. Whoever holds the room can compute it and
 * nobody else can guess it — the same capability the link already grants.
 */
const PHOTO_NS = "sped-planner-photos";

export async function photoRowId(
  roomId: string,
  ownerId: string,
  ns: string = PHOTO_NS,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${ns}:${roomId}:${ownerId}`),
  );
  const b = [...new Uint8Array(digest).slice(0, 16)];
  b[6] = (b[6] & 0x0f) | 0x50; // version nibble
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = b.map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Tagged like the backup row so a stray read can't mistake it for one. */
export interface PhotoRow {
  kind: "photos";
  photos: string[];
}

/** Upsert one goal's (or routine item's) photos into its own row. */
export async function pushGoalPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  ownerId: string,
  photos: string[],
): Promise<void> {
  const state: PhotoRow = { kind: "photos", photos };
  const res = await fetch(rest(cfg, "rooms"), {
    method: "POST",
    headers: { ...headers(cfg), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([
      {
        id: await photoRowId(cfg.roomId, ownerId),
        state,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
}

/** Drop the row for an owner whose photos were all removed. */
export async function deleteGoalPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  ownerId: string,
): Promise<void> {
  const id = await photoRowId(cfg.roomId, ownerId);
  const res = await fetch(rest(cfg, `rooms?id=eq.${id}`), {
    method: "DELETE",
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Photo cleanup failed (${res.status})`);
}

/** One owner's photos, fetched when their directions are actually opened. */
export async function fetchGoalPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  ownerId: string,
): Promise<string[]> {
  if (DEMO) return demoGoalPhotos(ownerId);
  const id = await photoRowId(cfg.roomId, ownerId);
  const res = await fetch(rest(cfg, `rooms?id=eq.${id}&select=state`), {
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  const rows = (await res.json()) as { state: PhotoRow }[];
  const state = rows[0]?.state;
  return state?.kind === "photos" ? state.photos : [];
}

/**
 * The classroom link's own rows.
 *
 * A child's photograph is the one thing here that should not be legible
 * to whoever holds a room link, so it travels sealed (see lockbox.ts)
 * and is opened on the classroom device with the passcode the teacher
 * says out loud once. Each child gets a row of their own for the same
 * reason goal photos do: the room state is polled all day by the board
 * and by every para phone, and none of them draw a face.
 */
const CLASS_NS = "sped-planner-classroom";

export interface ClassKeyRow {
  kind: "classroom";
  /** Sealed known plaintext — the passcode test. */
  check: string;
  /** How many faces are up there, so the teacher's panel can say. */
  count: number;
  sentAt: string;
}

export interface ClassPhotoRow {
  kind: "class-photo";
  /** Sealed data URL. */
  blob: string;
}

/** Who has signed themselves in, and who is out. Written by whichever
 *  device the tap happened on and merged by the others. */
export interface AttendanceRow {
  kind: "attendance";
  date: string;
  present: string[];
  away: string[];
  updatedAt: string;
}

async function classRowId(roomId: string, what: string): Promise<string> {
  return photoRowId(roomId, what, CLASS_NS);
}

async function upsertRow(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  id: string,
  state: unknown,
  what: string,
): Promise<void> {
  const res = await fetch(rest(cfg, "rooms"), {
    method: "POST",
    headers: { ...headers(cfg), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([
      { id, state, updated_at: new Date().toISOString() },
    ]),
  });
  if (!res.ok) throw new Error(`${what} failed (${res.status})`);
}

async function readRow<T>(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  id: string,
  kind: string,
): Promise<T | null> {
  const res = await fetch(rest(cfg, `rooms?id=eq.${id}&select=state`), {
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  const rows = (await res.json()) as { state: { kind?: string } }[];
  const state = rows[0]?.state;
  return state?.kind === kind ? (state as T) : null;
}

export async function pushClassKey(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  row: ClassKeyRow,
): Promise<void> {
  await upsertRow(cfg, await classRowId(cfg.roomId, "key"), row, "Passcode");
}

export async function fetchClassKey(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
): Promise<ClassKeyRow | null> {
  if (DEMO) return demoClassKey();
  return readRow<ClassKeyRow>(
    cfg,
    await classRowId(cfg.roomId, "key"),
    "classroom",
  );
}

export async function pushClassPhoto(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  studentId: string,
  blob: string,
): Promise<void> {
  const row: ClassPhotoRow = { kind: "class-photo", blob };
  await upsertRow(
    cfg,
    await classRowId(cfg.roomId, `face:${studentId}`),
    row,
    "Picture upload",
  );
}

export async function fetchClassPhoto(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  studentId: string,
): Promise<string | null> {
  if (DEMO) return demoClassPhoto(studentId);
  const row = await readRow<ClassPhotoRow>(
    cfg,
    await classRowId(cfg.roomId, `face:${studentId}`),
    "class-photo",
  );
  return row?.blob ?? null;
}

/** Take a face back down. Used when a picture is removed and when the
 *  teacher switches the classroom link off altogether. */
export async function deleteClassRow(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  what: string,
): Promise<void> {
  const id = await classRowId(cfg.roomId, what);
  const res = await fetch(rest(cfg, `rooms?id=eq.${id}`), {
    method: "DELETE",
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Removal failed (${res.status})`);
}

/**
 * The classroom screens' own settings, in a row of their own.
 *
 * These also ride along in the room state, but that is pushed by hand a
 * few times a day — so a teacher who changes what counts as "in the
 * room" would watch the board go on splitting the day the old way until
 * they remembered to Push. This row is written the moment the setting
 * changes and read on the poll the screen already runs for attendance,
 * so the two stop disagreeing on their own.
 */
export interface ClassSettingsRow {
  kind: "class-settings";
  awayRules?: AwayRules;
  meetingPanels?: Record<string, boolean>;
  specialsDay?: string;
  /** `pushedAt` of the newest room. A screen that is holding an older
   * one refetches instead of waiting out its five-minute poll. */
  roomPushedAt?: string;
  updatedAt: string;
}

export async function pushClassSettings(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  row: ClassSettingsRow,
): Promise<void> {
  if (DEMO) return;
  await upsertRow(
    cfg,
    await classRowId(cfg.roomId, "settings"),
    row,
    "Classroom settings",
  );
}

export async function fetchClassSettings(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
): Promise<ClassSettingsRow | null> {
  if (DEMO) return null;
  return readRow<ClassSettingsRow>(
    cfg,
    await classRowId(cfg.roomId, "settings"),
    "class-settings",
  );
}

export async function pushAttendance(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  row: AttendanceRow,
): Promise<void> {
  if (DEMO) return demoPutAttendance(row);
  await upsertRow(
    cfg,
    await classRowId(cfg.roomId, `attendance:${row.date}`),
    row,
    "Attendance",
  );
}

export async function fetchAttendance(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  date: string,
): Promise<AttendanceRow | null> {
  if (DEMO) return demoGetAttendance(date);
  return readRow<AttendanceRow>(
    cfg,
    await classRowId(cfg.roomId, `attendance:${date}`),
    "attendance",
  );
}

/** The classroom screens on a link: the same two screens as on the
 *  laptop, but they ask for the passcode before they show a face. */
export function encodeClassLink(cfg: SyncConfig, appUrl: string): string {
  const payload = btoa(
    JSON.stringify({ u: cfg.url, k: cfg.anonKey, r: cfg.roomId }),
  );
  return `${appUrl}#/room?c=${payload}`;
}

/**
 * The same two screens to look at and not touch — for the office, an
 * RSP, a sub, anyone who wants to see where the class is right now.
 *
 * It carries no photographs, which is why it needs no passcode: there
 * is nothing on it the schedule board link does not already show, and
 * that keeps the classroom passcode out of a link handed round the
 * building. Nobody can sign a child in or out from it.
 */
export function encodeClassViewLink(cfg: SyncConfig, appUrl: string): string {
  const payload = btoa(
    JSON.stringify({ u: cfg.url, k: cfg.anonKey, r: cfg.roomId }),
  );
  return `${appUrl}#/room-view?c=${payload}`;
}

/** Wrapper stored in the backup row so it can't be mistaken for a room. */
export interface TeacherBackup {
  kind: "teacher-backup";
  savedAt: string;
  /** The app's persisted snapshot ({ version, state } from localStorage). */
  payload: unknown;
}

/** Upsert the teacher's full app snapshot under its private backupId. */
export async function pushTeacherBackup(
  cfg: SyncConfig,
  backupId: string,
  payload: unknown,
): Promise<void> {
  const state: TeacherBackup = {
    kind: "teacher-backup",
    savedAt: new Date().toISOString(),
    payload,
  };
  const res = await fetch(rest(cfg, "rooms"), {
    method: "POST",
    headers: { ...headers(cfg), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([
      { id: backupId, state, updated_at: new Date().toISOString() },
    ]),
  });
  if (!res.ok) throw new Error(`Backup failed (${res.status})`);
}

export async function fetchTeacherBackup(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  backupId: string,
): Promise<TeacherBackup | null> {
  const res = await fetch(rest(cfg, `rooms?id=eq.${backupId}&select=state`), {
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
  const rows = (await res.json()) as { state: TeacherBackup }[];
  const state = rows[0]?.state;
  return state?.kind === "teacher-backup" ? state : null;
}

/* ---------- rubrics sent to staff outside the app ---------- */

/**
 * One round, as the people answering it need it.
 *
 * It carries first names and goal labels only — the same rule the room
 * state follows, and it matters more here, because this link goes to
 * colleagues who are not on the caseload team at all. No photographs
 * travel with it: the rubric page never asks for one.
 *
 * The rubric definition is copied ONTO the round rather than read from
 * the goal, so a rubric rewritten in November does not silently change
 * what October's raters were shown.
 */
export interface RubricRow {
  kind: "rubric";
  id: string;
  name: string;
  /** ISO date, inclusive. Past it the form is read-only — the page
   * enforces it, and so does the teacher's own reading of the round. */
  due: string;
  closedAt?: string;
  /** Names to pick from. */
  raters: string[];
  note?: string;
  /** Four digits typed once. Like the room PIN it is in the row in
   * plaintext: it decides which colleague answers under which name, not
   * whether someone holding the link can read it. */
  code?: string;
  /** Who is asking, so the page can say a name instead of "the teacher". */
  teacherName?: string;
  items: {
    studentId: string;
    /** First name only. */
    name: string;
    goalId: string;
    goalLabel: string;
    /** Who is asked about this child. */
    raters: string[];
    levels: string[];
    /** "cells" = every box is written out; the level names are then only
     * the column headings. Missing means the shared-words shape. */
    style?: "shared" | "cells";
    categories: {
      id: string;
      label: string;
      help?: string;
      /** One description per level, index-aligned, on a written-out
       * rubric. */
      cells?: string[];
    }[];
  }[];
  updatedAt: string;
}

export async function pushRubricRound(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  row: RubricRow,
): Promise<void> {
  if (DEMO) return demoPutRubric(row);
  await upsertRow(
    cfg,
    await classRowId(cfg.roomId, `rubric:${row.id}`),
    row,
    "Rubric",
  );
}

export async function fetchRubricRound(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  roundId: string,
): Promise<RubricRow | null> {
  if (DEMO) return demoGetRubric(roundId);
  return readRow<RubricRow>(
    cfg,
    await classRowId(cfg.roomId, `rubric:${roundId}`),
    "rubric",
  );
}

/** Take a round down altogether, so its link stops resolving. */
export async function deleteRubricRound(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  roundId: string,
): Promise<void> {
  if (DEMO) return;
  await deleteClassRow(cfg, `rubric:${roundId}`);
}

/**
 * One rater's answers for one child, written as entries.
 *
 * Entries are insert-only and append-only, which is exactly what this
 * needs: several colleagues answer at the same time and none of them
 * can overwrite another, and a change of mind is a newer row. The
 * teacher's existing pull collects them with everything else, so a
 * rubric adds no second poll to the day.
 */
export async function submitRubric(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  args: {
    roundId: string;
    studentId: string;
    goalId: string;
    rater: string;
    /** categoryId → level, 1-based. */
    scores: Record<string, number>;
    comment?: string;
    date: string;
  },
): Promise<void> {
  const rows: ParaEntry[] = Object.entries(args.scores)
    .filter(([, v]) => Number.isFinite(v) && v >= 1)
    .map(([categoryId, value]) => ({
      room_id: cfg.roomId,
      student_id: args.studentId,
      goal_id: `rubric:${args.roundId}:${args.goalId}:${categoryId}`,
      date: args.date,
      value,
      para_name: args.rater,
      ...(args.comment?.trim() ? { note: args.comment.trim() } : {}),
    }));
  await insertEntries(cfg, rows);
}

/** The rubric link: the room capability plus which round to open. */
export function encodeRubricLink(
  cfg: SyncConfig,
  roundId: string,
  appUrl: string,
): string {
  const payload = btoa(
    JSON.stringify({ u: cfg.url, k: cfg.anonKey, r: cfg.roomId, d: roundId }),
  );
  return `${appUrl}#/rubric?c=${payload}`;
}

/** The round id rides in the same `c=` payload as the room. */
export function decodeRubricConfig(
  param: string,
): (Pick<SyncConfig, "url" | "anonKey" | "roomId"> & { roundId: string }) | null {
  const base = decodeParaConfig(param);
  if (!base) return null;
  try {
    const { d } = JSON.parse(atob(param));
    return typeof d === "string" && d ? { ...base, roundId: d } : null;
  } catch {
    return null;
  }
}

/** The para link carries everything except the PIN. */
export function encodeParaLink(cfg: SyncConfig, appUrl: string): string {
  const payload = btoa(
    JSON.stringify({ u: cfg.url, k: cfg.anonKey, r: cfg.roomId }),
  );
  return `${appUrl}#/para-entry?c=${payload}`;
}

/** A no-login, view-only link to today's schedule board (same room
 * capability as the para link, but the board page never lets you edit). */
export function encodeBoardLink(cfg: SyncConfig, appUrl: string): string {
  const payload = btoa(
    JSON.stringify({ u: cfg.url, k: cfg.anonKey, r: cfg.roomId }),
  );
  return `${appUrl}#/board?c=${payload}`;
}

/** Remove a room row, so links pointing at it stop resolving. */
export async function deleteRoom(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  roomId: string,
): Promise<void> {
  const res = await fetch(rest(cfg, `rooms?id=eq.${roomId}`), {
    method: "DELETE",
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Could not remove the old room (${res.status})`);
}

export function decodeParaConfig(
  param: string,
): Pick<SyncConfig, "url" | "anonKey" | "roomId"> | null {
  try {
    const { u, k, r } = JSON.parse(atob(param));
    if (typeof u !== "string" || typeof k !== "string" || typeof r !== "string")
      return null;
    return { url: u, anonKey: k, roomId: r };
  } catch {
    return null;
  }
}

export function newRoomId(): string {
  // uuid v4 via crypto
  return crypto.randomUUID();
}
