import type { GoalDef, PtItem } from "../types";
import {
  DEMO,
  demoEntriesForDate,
  demoInsertEntries,
  demoRoomState,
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
 * teacher's device and never appears in para links.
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
 * was assessed, so the page can order least-recently-scored goals first. */
export type PushedGoal = GoalDef & { lastAssessed?: string };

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
    pt?: PtItem[];
    ot?: PtItem[];
    slp?: PtItem[];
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
  /** Student ids marked absent on the day this state was pushed. The
   * para page only honors this when pushedAt is from today. */
  absentToday?: string[];
  /** Today's program schedule for paras (honors per-date overrides), with
   * names already resolved. Tagged with the date it was built for so a
   * stale push isn't shown as "today". staffColors tints the board's
   * cells by covering staff. */
  schedule?: {
    date: string;
    blocks: RoomScheduleBlock[];
    staffColors?: Record<string, string>;
  };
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

/** Every entry logged for one date, by anyone (teacher included). */
export async function fetchEntriesForDate(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  date: string,
): Promise<ParaEntry[]> {
  if (DEMO) return demoEntriesForDate(date);
  const res = await fetch(
    rest(
      cfg,
      `entries?room_id=eq.${cfg.roomId}&date=eq.${date}&order=created_at.asc&select=*`,
    ),
    { headers: headers(cfg) },
  );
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
