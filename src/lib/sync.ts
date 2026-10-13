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
import { keyFromString, newKeyString, seal, unseal } from "./lockbox";

/**
 * Para-sync over Supabase's REST API (plain fetch — no SDK).
 *
 * Security model. Every row and every score is sealed (AES-256-GCM) on
 * the device that writes it, so the database only ever holds ciphertext.
 * The keys travel in the links, after the `#`, which browsers never send
 * to a server — so neither Supabase nor anyone reading its tables can
 * open anything. Each link carries only the key for what its page shows
 * (see "links" below), and the database itself refuses to be browsed:
 * every read and write goes through a function that needs the id of the
 * thing it touches (SETUP_SQL). The teacher's backup is sealed with a key
 * that is in no link at all.
 *
 * The room and para PINs are inside the sealed room state. They gate who
 * logs under which name on a phone that already holds the para link;
 * the link's key is what decides who can read anything. Student LAST
 * names never leave the teacher's device except inside the sealed backup
 * — the room carries first names and goal labels only. Goal photos live
 * in their own rows, so the room state stays small enough to poll all
 * day.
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
  /** Opens the whole room: names, goals, scores, goal photos. Carried by
   * the para link only. */
  roomKey?: string;
  /** Opens what a wall screen draws: first names, today's schedule,
   * attendance, the classroom rows. Carried by the board and classroom
   * links (and the para link). */
  viewKey?: string;
  /** Lets this laptop overwrite or delete the rows it wrote. In no link. */
  ownerKey?: string;
  /** Seals the cloud backup. In no link. */
  backupKey?: string;
}

/** What a link hands a device: where the room is, and the key(s) to it. */
export type LinkConfig = Pick<SyncConfig, "url" | "anonKey" | "roomId"> &
  Pick<SyncConfig, "roomKey" | "viewKey">;

/**
 * Whether this config is the encrypted kind. A config saved before
 * encryption has no keys, and nothing may be sent with it: the old
 * tables were readable by anyone holding a link.
 */
export function isSealed(cfg: SyncConfig | null | undefined): cfg is SyncConfig &
  Required<Pick<SyncConfig, "roomKey" | "viewKey" | "ownerKey" | "backupId" | "backupKey">> {
  return !!(
    cfg?.roomKey &&
    cfg.viewKey &&
    cfg.ownerKey &&
    cfg.backupId &&
    cfg.backupKey
  );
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

/**
 * The database, as the teacher pastes it into Supabase once.
 *
 * Nothing in it can be read by browsing. The two tables have row-level
 * security on and NO policies, so the public key that every link carries
 * cannot select, list, change or delete a single row of them directly.
 * Everything goes through five functions, and each one needs the id of
 * the thing it touches — a link can reach its own room and nothing else,
 * which is what the old `using (true)` policies got wrong: they let any
 * link holder list every row in the table, the teacher's backup included.
 *
 * Every row is ciphertext before it arrives (see `putRow` below), so the
 * functions only ever move sealed text about. `owner_hash` is the hash of
 * a secret that never leaves the teacher's laptop: a row written with it
 * can only be overwritten or deleted by the same secret, so a para's link
 * can read the room but cannot replace it or wipe it.
 *
 * The first block closes the old open tables (`rooms`, `entries`) without
 * deleting them, so nothing is lost by running this; CLEANUP_SQL removes
 * them once the encrypted room is working.
 */
export const SETUP_SQL = `-- SPED Planner: encrypted sync. Run once in the Supabase SQL editor.
-- Safe to run again.

-- 1. Close the old, unencrypted tables to the public (data is kept for now).
do $$ begin
  if to_regclass('public.rooms') is not null then
    drop policy if exists "rooms_all" on public.rooms;
    alter table public.rooms enable row level security;
    revoke all on public.rooms from anon, authenticated;
  end if;
  if to_regclass('public.entries') is not null then
    drop policy if exists "entries_select" on public.entries;
    drop policy if exists "entries_insert" on public.entries;
    alter table public.entries enable row level security;
    revoke all on public.entries from anon, authenticated;
  end if;
end $$;

-- 2. Sealed tables. No policies: nobody reads them directly.
create table if not exists public.sealed_rows (
  id uuid primary key,
  owner_hash text,
  data text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.sealed_entries (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  date text not null,
  data text not null,
  created_at timestamptz not null default now()
);
create index if not exists sealed_entries_room
  on public.sealed_entries (room_id, created_at);
alter table public.sealed_rows enable row level security;
alter table public.sealed_entries enable row level security;
revoke all on public.sealed_rows, public.sealed_entries from anon, authenticated;

-- 3. The only ways in. Each needs the id of what it touches.
create or replace function public.sp_hash(p text) returns text
language sql immutable set search_path = public as
$f$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $f$;

create or replace function public.sp_get(p_id uuid) returns text
language sql stable security definer set search_path = public as
$f$ select data from sealed_rows where id = p_id $f$;

create or replace function public.sp_put(p_id uuid, p_data text, p_owner text default null)
returns boolean language plpgsql security definer set search_path = public as $f$
declare
  h text := case when coalesce(p_owner, '') = '' then null else sp_hash(p_owner) end;
  n integer;
begin
  if length(p_data) > 8000000 then raise exception 'row too large'; end if;
  insert into sealed_rows as r (id, owner_hash, data, updated_at)
  values (p_id, h, p_data, now())
  on conflict (id) do update
    set data = excluded.data,
        updated_at = now(),
        owner_hash = coalesce(r.owner_hash, excluded.owner_hash)
    where r.owner_hash is null or r.owner_hash = h;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not yours to change' using errcode = '42501'; end if;
  return true;
end $f$;

create or replace function public.sp_del(p_id uuid, p_owner text) returns boolean
language plpgsql security definer set search_path = public as $f$
declare n integer;
begin
  delete from sealed_rows
   where id = p_id and owner_hash is not null and owner_hash = sp_hash(p_owner);
  get diagnostics n = row_count;
  return n > 0;
end $f$;

create or replace function public.sp_add_entries(p_room uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $f$
declare n integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'bad entries';
  end if;
  insert into sealed_entries (room_id, date, data)
  select p_room, x->>'date', x->>'data'
    from jsonb_array_elements(p_rows) x
   where x->>'date' is not null and x->>'data' is not null
     and length(x->>'data') < 20000;
  get diagnostics n = row_count;
  return n;
end $f$;

create or replace function public.sp_entries(
  p_room uuid, p_date text default null, p_since timestamptz default null
) returns table (date text, data text, created_at timestamptz)
language sql stable security definer set search_path = public as $f$
  select e.date, e.data, e.created_at
    from sealed_entries e
   where e.room_id = p_room
     and (p_date is null or e.date = p_date)
     and (p_since is null or e.created_at > p_since)
   order by e.created_at, e.id
$f$;

revoke all on function public.sp_get(uuid), public.sp_put(uuid, text, text),
  public.sp_del(uuid, text), public.sp_add_entries(uuid, jsonb),
  public.sp_entries(uuid, text, timestamptz) from public;
grant execute on function public.sp_get(uuid), public.sp_put(uuid, text, text),
  public.sp_del(uuid, text), public.sp_add_entries(uuid, jsonb),
  public.sp_entries(uuid, text, timestamptz) to anon, authenticated;

notify pgrst, 'reload schema';`;

/** Deletes the old unencrypted tables. Only once the new room works. */
export const CLEANUP_SQL = `-- SPED Planner: delete the old, unencrypted copies. This cannot be undone.
drop table if exists public.rooms;
drop table if exists public.entries;`;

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

/**
 * The teacher's off switch. Every request goes through `rpc`, so this is
 * the one place it has to be checked: while it is on, nothing leaves this
 * device and nothing is fetched. The store sets it (see usePlanStore).
 */
let syncPaused = false;
export function setSyncPaused(paused: boolean): void {
  syncPaused = paused;
}

/** Call one of SETUP_SQL's functions. */
async function rpc<T>(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  fn: string,
  args: Record<string, unknown>,
  what: string,
): Promise<T> {
  if (syncPaused) throw new Error("cloud sync is turned off on this laptop");
  const res = await fetch(rest(cfg, `rpc/${fn}`), {
    method: "POST",
    headers: headers(cfg),
    body: JSON.stringify(args),
  });
  if (res.status === 404)
    throw new Error(
      "the database isn't set up for encrypted sync yet — run the setup script in Supabase",
    );
  if (!res.ok) throw new Error(`${what} failed (${res.status})`);
  return (await res.json()) as T;
}

const NO_KEY = "this link is missing its key — ask the teacher for a new one";

async function sealJson(key: string | undefined, value: unknown): Promise<string> {
  if (!key) throw new Error(NO_KEY);
  return seal(await keyFromString(key), JSON.stringify(value));
}

async function openJson<T>(key: string | undefined, blob: string): Promise<T | null> {
  if (!key) throw new Error(NO_KEY);
  const text = await unseal(await keyFromString(key), blob);
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Seal `value` with `key` and store it under `id`. A row written with
 * an owner secret can afterwards only be changed by the same secret. */
async function putRow(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  id: string,
  key: string | undefined,
  value: unknown,
  owner: string | null,
  what: string,
): Promise<void> {
  await rpc(cfg, "sp_put", {
    p_id: id,
    p_data: await sealJson(key, value),
    p_owner: owner,
  }, what);
}

/** Read and open one row; null if it is absent, will not open with this
 * key, or is not the `kind` of row the caller expects. */
async function getRow<T>(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  id: string,
  key: string | undefined,
  kind?: string,
): Promise<T | null> {
  const blob = await rpc<string | null>(cfg, "sp_get", { p_id: id }, "Fetch");
  if (!blob) return null;
  const value = await openJson<T & { kind?: string }>(key, blob);
  if (!value) return null;
  return kind && value.kind !== kind ? null : value;
}

async function delRow(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  id: string,
  owner: string | undefined,
  what: string,
): Promise<void> {
  if (!owner) throw new Error(NO_KEY);
  await rpc(cfg, "sp_del", { p_id: id, p_owner: owner }, what);
}

/** The owner secret, or a clear error on a config that predates it. */
function ownerOf(cfg: Partial<Pick<SyncConfig, "ownerKey">>): string {
  if (!cfg.ownerKey) throw new Error("set up encrypted sync first");
  return cfg.ownerKey;
}

/* ---------- the room ---------- */

/**
 * What a wall screen gets: the room with everything it never draws taken
 * out — goals, routines, PINs, para names. The board, the classroom
 * screens and the view-only link hold only the key to THIS copy, so the
 * office, a sub or a specialist handed a board link cannot open a goal or
 * a score, however they go about it.
 */
export function viewOfRoom(state: RoomState): RoomState {
  return {
    pin: "",
    paras: [],
    students: state.students.map((s) => ({
      id: s.id,
      name: s.name,
      ...(s.teacher ? { teacher: s.teacher } : {}),
      goals: [],
    })),
    pushedAt: state.pushedAt,
    teacherName: state.teacherName,
    sessionEpoch: state.sessionEpoch,
    absentToday: state.absentToday,
    specialsDay: state.specialsDay,
    meetingPanels: state.meetingPanels,
    awayRules: state.awayRules,
    schedule: state.schedule,
  };
}

/** The room in two rows: the whole of it under the para key, and the
 * wall screens' cut-down copy under the view key. */
export async function pushRoomState(
  cfg: SyncConfig,
  state: RoomState,
): Promise<void> {
  const owner = ownerOf(cfg);
  await putRow(cfg, cfg.roomId, cfg.roomKey, state, owner, "Push");
  await putRow(
    cfg,
    await classRowId(cfg.roomId, "view"),
    cfg.viewKey,
    viewOfRoom(state),
    owner,
    "Push",
  );
}

/** The room as this link is allowed to see it: the whole room for a para
 * link, the wall screens' copy for a board or classroom link. */
export async function fetchRoomState(cfg: LinkConfig): Promise<RoomState | null> {
  if (DEMO) return demoRoomState();
  if (cfg.roomKey) return getRow<RoomState>(cfg, cfg.roomId, cfg.roomKey);
  return getRow<RoomState>(
    cfg,
    await classRowId(cfg.roomId, "view"),
    cfg.viewKey,
  );
}

/** Remove a room, so links pointing at it stop resolving. */
export async function deleteRoom(cfg: SyncConfig, roomId: string): Promise<void> {
  const owner = ownerOf(cfg);
  await delRow(cfg, await classRowId(roomId, "view"), owner, "Removing the old room");
  await delRow(cfg, roomId, owner, "Removing the old room");
}

/* ---------- scores ---------- */

/**
 * Entries are sealed one by one. The date and the time it arrived stay
 * readable, because the database has to answer "this day" and "newer
 * than" without opening anything; the child, the goal, the score, the
 * note and who logged it do not.
 *
 * Each sealed entry is prefixed with which key opens it: `r` for the
 * room key, `q:<round>` for a rubric round's own key. A colleague
 * answering a rubric never holds the room key, so their answers are
 * sealed with the round's — and the teacher only accepts a round-sealed
 * entry for that round's own rubric ids, so a rubric link cannot be used
 * to slip in a score.
 */
type EntryBody = Omit<ParaEntry, "id" | "room_id" | "date" | "created_at">;

async function addEntries(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  entries: ParaEntry[],
  tag: string,
  key: string | undefined,
): Promise<void> {
  const rows = await Promise.all(
    entries.map(async ({ id: _i, room_id: _r, date, created_at: _c, ...body }) => ({
      date,
      data: `${tag}|${await sealJson(key, body)}`,
    })),
  );
  await rpc(cfg, "sp_add_entries", { p_room: cfg.roomId, p_rows: rows }, "Save");
}

export async function insertEntries(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId" | "roomKey">,
  entries: ParaEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  if (DEMO) return demoInsertEntries(entries);
  await addEntries(cfg, entries, "r", cfg.roomKey);
}

/** The keys a reader has: the room key, and on the teacher's laptop the
 * key of every rubric round it has sent. */
export interface EntryKeys {
  roomKey?: string;
  roundKeys?: Record<string, string>;
}

async function openEntries(
  roomId: string,
  rows: { date: string; data: string; created_at: string }[],
  keys: EntryKeys,
): Promise<ParaEntry[]> {
  const opened = await Promise.all(
    rows.map(async (row): Promise<ParaEntry | null> => {
      const bar = row.data.indexOf("|");
      if (bar < 0) return null;
      const tag = row.data.slice(0, bar);
      const round = tag.startsWith("q:") ? tag.slice(2) : null;
      const key = tag === "r" ? keys.roomKey : round ? keys.roundKeys?.[round] : undefined;
      if (!key) return null;
      const body = await openJson<EntryBody>(key, row.data.slice(bar + 1));
      if (!body) return null;
      if (round && !body.goal_id?.startsWith(`rubric:${round}:`)) return null;
      return { ...body, room_id: roomId, date: row.date, created_at: row.created_at };
    }),
  );
  return opened.filter((e): e is ParaEntry => e !== null);
}

async function readEntries(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId"> & EntryKeys,
  date: string | null,
  since: string,
): Promise<ParaEntry[]> {
  const rows = await rpc<{ date: string; data: string; created_at: string }[]>(
    cfg,
    "sp_entries",
    { p_room: cfg.roomId, p_date: date, p_since: since || null },
    "Fetch",
  );
  return openEntries(cfg.roomId, rows, cfg);
}

/** Entries newer than `since` (ISO timestamp), oldest first. */
export async function fetchEntriesSince(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId"> & EntryKeys,
  since: string,
): Promise<ParaEntry[]> {
  return readEntries(cfg, null, since);
}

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
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId"> & EntryKeys,
  date: string,
  since = "",
): Promise<ParaEntry[]> {
  if (DEMO) return demoEntriesForDate(date, since);
  return readEntries(cfg, date, since);
}

/** Every rubric round's key, for the teacher's pull. */
export function roundKeysOf(rounds: { id: string; key?: string }[]): Record<string, string> {
  return Object.fromEntries(
    rounds.filter((r) => r.key).map((r) => [r.id, r.key!]),
  );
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
 * The row id is derived from the room id rather than stored, and the row
 * is sealed with the room key, so only a para link can open it.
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
  cfg: SyncConfig,
  ownerId: string,
  photos: string[],
): Promise<void> {
  const row: PhotoRow = { kind: "photos", photos };
  await putRow(
    cfg,
    await photoRowId(cfg.roomId, ownerId),
    cfg.roomKey,
    row,
    ownerOf(cfg),
    "Photo upload",
  );
}

/** Drop the row for an owner whose photos were all removed. */
export async function deleteGoalPhotos(
  cfg: SyncConfig,
  ownerId: string,
): Promise<void> {
  await delRow(cfg, await photoRowId(cfg.roomId, ownerId), ownerOf(cfg), "Photo cleanup");
}

/** One owner's photos, fetched when their directions are actually opened. */
export async function fetchGoalPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId" | "roomKey">,
  ownerId: string,
): Promise<string[]> {
  if (DEMO) return demoGoalPhotos(ownerId);
  const row = await getRow<PhotoRow>(
    cfg,
    await photoRowId(cfg.roomId, ownerId),
    cfg.roomKey,
    "photos",
  );
  return row?.photos ?? [];
}

/**
 * The classroom link's own rows.
 *
 * All of them are sealed with the view key, which the board and classroom
 * links carry. A child's photograph is sealed a second time, inside that,
 * with the passcode the teacher says out loud once (see lockbox.ts), so
 * a view-only link that never asks for the passcode still cannot show a
 * face. Each child gets a row of their own for the same reason goal
 * photos do: the room state is polled all day by the board and by every
 * para phone, and none of them draw a face.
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

export async function pushClassKey(cfg: SyncConfig, row: ClassKeyRow): Promise<void> {
  await putRow(
    cfg,
    await classRowId(cfg.roomId, "key"),
    cfg.viewKey,
    row,
    ownerOf(cfg),
    "Passcode",
  );
}

export async function fetchClassKey(cfg: LinkConfig): Promise<ClassKeyRow | null> {
  if (DEMO) return demoClassKey();
  return getRow<ClassKeyRow>(
    cfg,
    await classRowId(cfg.roomId, "key"),
    cfg.viewKey,
    "classroom",
  );
}

export async function pushClassPhoto(
  cfg: SyncConfig,
  studentId: string,
  blob: string,
): Promise<void> {
  const row: ClassPhotoRow = { kind: "class-photo", blob };
  await putRow(
    cfg,
    await classRowId(cfg.roomId, `face:${studentId}`),
    cfg.viewKey,
    row,
    ownerOf(cfg),
    "Picture upload",
  );
}

export async function fetchClassPhoto(
  cfg: LinkConfig,
  studentId: string,
): Promise<string | null> {
  if (DEMO) return demoClassPhoto(studentId);
  const row = await getRow<ClassPhotoRow>(
    cfg,
    await classRowId(cfg.roomId, `face:${studentId}`),
    cfg.viewKey,
    "class-photo",
  );
  return row?.blob ?? null;
}

/** Take a face back down. Used when a picture is removed and when the
 *  teacher switches the classroom link off altogether. */
export async function deleteClassRow(cfg: SyncConfig, what: string): Promise<void> {
  await delRow(cfg, await classRowId(cfg.roomId, what), ownerOf(cfg), "Removal");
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
  cfg: SyncConfig,
  row: ClassSettingsRow,
): Promise<void> {
  if (DEMO) return;
  await putRow(
    cfg,
    await classRowId(cfg.roomId, "settings"),
    cfg.viewKey,
    row,
    ownerOf(cfg),
    "Classroom settings",
  );
}

export async function fetchClassSettings(
  cfg: LinkConfig,
): Promise<ClassSettingsRow | null> {
  if (DEMO) return null;
  return getRow<ClassSettingsRow>(
    cfg,
    await classRowId(cfg.roomId, "settings"),
    cfg.viewKey,
    "class-settings",
  );
}

/** Attendance is the one row a link writes, so it carries no owner:
 * the screen by the door has to be able to sign a child in. */
export async function pushAttendance(
  cfg: LinkConfig,
  row: AttendanceRow,
): Promise<void> {
  if (DEMO) return demoPutAttendance(row);
  await putRow(
    cfg,
    await classRowId(cfg.roomId, `attendance:${row.date}`),
    cfg.viewKey,
    row,
    null,
    "Attendance",
  );
}

export async function fetchAttendance(
  cfg: LinkConfig,
  date: string,
): Promise<AttendanceRow | null> {
  if (DEMO) return demoGetAttendance(date);
  return getRow<AttendanceRow>(
    cfg,
    await classRowId(cfg.roomId, `attendance:${date}`),
    cfg.viewKey,
    "attendance",
  );
}

/* ---------- links ---------- */

/**
 * Every link is `#/page?c=<base64 JSON>`. The JSON is encoded, not
 * encrypted — what makes it safe is that it sits after the `#`, which a
 * browser never sends to a server, and that each link carries only the
 * key for what its page shows:
 *
 *   para link       room key + view key  (goals, scores, photos, the board)
 *   board/classroom view key only         (first names, today's schedule)
 *   rubric link     that round's key only (the questions in that round)
 *
 * The owner secret and the backup key are in none of them.
 */
function encodeLink(page: string, payload: Record<string, string | undefined>, appUrl: string): string {
  return `${appUrl}#/${page}?c=${btoa(JSON.stringify(payload))}`;
}

/** The classroom screens on a link: the same two screens as on the
 *  laptop, but they ask for the passcode before they show a face. */
export function encodeClassLink(cfg: SyncConfig, appUrl: string): string {
  return encodeLink("room", { u: cfg.url, k: cfg.anonKey, r: cfg.roomId, v: cfg.viewKey }, appUrl);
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
  return encodeLink("room-view", { u: cfg.url, k: cfg.anonKey, r: cfg.roomId, v: cfg.viewKey }, appUrl);
}

/** The para link carries everything except the PIN. */
export function encodeParaLink(cfg: SyncConfig, appUrl: string): string {
  return encodeLink(
    "para-entry",
    { u: cfg.url, k: cfg.anonKey, r: cfg.roomId, x: cfg.roomKey, v: cfg.viewKey },
    appUrl,
  );
}

/** A no-login, view-only link to today's schedule board. It holds the
 * view key only, so it opens the board's copy of the room and nothing
 * else. */
export function encodeBoardLink(cfg: SyncConfig, appUrl: string): string {
  return encodeLink("board", { u: cfg.url, k: cfg.anonKey, r: cfg.roomId, v: cfg.viewKey }, appUrl);
}

export function decodeParaConfig(param: string): LinkConfig | null {
  try {
    const { u, k, r, x, v } = JSON.parse(atob(param));
    if (typeof u !== "string" || typeof k !== "string" || typeof r !== "string")
      return null;
    // A link from before encryption has no key and opens nothing now.
    if (typeof x !== "string" && typeof v !== "string") return null;
    return {
      url: u,
      anonKey: k,
      roomId: r,
      ...(typeof x === "string" ? { roomKey: x } : {}),
      ...(typeof v === "string" ? { viewKey: v } : {}),
    };
  } catch {
    return null;
  }
}

/** A stored para config is only usable if it came from a keyed link. */
export function usableParaConfig(c: unknown): LinkConfig | null {
  const cfg = c as Partial<LinkConfig> | null;
  return cfg && cfg.url && cfg.anonKey && cfg.roomId && cfg.roomKey
    ? (cfg as LinkConfig)
    : null;
}

export function newRoomId(): string {
  // uuid v4 via crypto
  return crypto.randomUUID();
}

/** A fresh set of keys and ids — what turns a plain config into an
 * encrypted one, and what "New para link" re-rolls. */
export function freshKeys(): Pick<
  SyncConfig,
  "roomId" | "roomKey" | "viewKey" | "ownerKey" | "backupId" | "backupKey"
> {
  return {
    roomId: newRoomId(),
    roomKey: newKeyString(),
    viewKey: newKeyString(),
    ownerKey: newKeyString(),
    backupId: newRoomId(),
    backupKey: newKeyString(),
  };
}

/* ---------- the teacher's backup ---------- */

/** Wrapper stored in the backup row so it can't be mistaken for a room. */
export interface TeacherBackup {
  kind: "teacher-backup";
  savedAt: string;
  /** The app's persisted snapshot ({ version, state } from localStorage). */
  payload: unknown;
}

/**
 * Upsert the teacher's full app snapshot under its private backupId,
 * sealed with the backup key. Neither is in any link, so not even a para
 * link can find this row, let alone open it.
 */
export async function pushTeacherBackup(
  cfg: SyncConfig,
  payload: unknown,
): Promise<void> {
  if (!cfg.backupId) throw new Error("set up encrypted sync first");
  const state: TeacherBackup = {
    kind: "teacher-backup",
    savedAt: new Date().toISOString(),
    payload,
  };
  await putRow(cfg, cfg.backupId, cfg.backupKey, state, ownerOf(cfg), "Backup");
}

export async function fetchTeacherBackup(cfg: SyncConfig): Promise<TeacherBackup | null> {
  if (!cfg.backupId) return null;
  return getRow<TeacherBackup>(cfg, cfg.backupId, cfg.backupKey, "teacher-backup");
}

/* ---------- rubrics sent to staff outside the app ---------- */

/**
 * One round, as the people answering it need it.
 *
 * It carries first names and goal labels only — the same rule the room
 * state follows, and it matters more here, because this link goes to
 * colleagues who are not on the caseload team at all. No photographs
 * travel with it: the rubric page never asks for one. It is sealed with
 * the round's own key, which is the only key the rubric link carries, so
 * a colleague holding it can read this round and nothing else in the
 * room.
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
  /** Four digits typed once. It decides which colleague answers under
   * which name; the link's key is what decides who can read it. */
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

/** What a rubric link opens: one round, with that round's key. */
export type RubricLinkConfig = Pick<SyncConfig, "url" | "anonKey" | "roomId"> & {
  roundId: string;
  roundKey: string;
};

export async function pushRubricRound(
  cfg: SyncConfig,
  row: RubricRow,
  roundKey: string,
): Promise<void> {
  if (DEMO) return demoPutRubric(row);
  await putRow(
    cfg,
    await classRowId(cfg.roomId, `rubric:${row.id}`),
    roundKey,
    row,
    ownerOf(cfg),
    "Rubric",
  );
}

export async function fetchRubricRound(cfg: RubricLinkConfig): Promise<RubricRow | null> {
  if (DEMO) return demoGetRubric(cfg.roundId);
  return getRow<RubricRow>(
    cfg,
    await classRowId(cfg.roomId, `rubric:${cfg.roundId}`),
    cfg.roundKey,
    "rubric",
  );
}

/** Take a round down altogether, so its link stops resolving. */
export async function deleteRubricRound(
  cfg: SyncConfig,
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
  cfg: RubricLinkConfig,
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
  if (rows.length === 0) return;
  if (DEMO) return demoInsertEntries(rows);
  await addEntries(cfg, rows, `q:${args.roundId}`, cfg.roundKey);
}

/** The rubric link: the room it answers into, which round, and that
 * round's key — not the room's. */
export function encodeRubricLink(
  cfg: SyncConfig,
  roundId: string,
  roundKey: string,
  appUrl: string,
): string {
  return encodeLink(
    "rubric",
    { u: cfg.url, k: cfg.anonKey, r: cfg.roomId, d: roundId, q: roundKey },
    appUrl,
  );
}

export function decodeRubricConfig(param: string): RubricLinkConfig | null {
  try {
    const { u, k, r, d, q } = JSON.parse(atob(param));
    if ([u, k, r, d, q].some((x) => typeof x !== "string" || !x)) return null;
    return { url: u, anonKey: k, roomId: r, roundId: d, roundKey: q };
  } catch {
    return null;
  }
}
