import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * An in-memory stand-in for the Supabase project this app uses.
 *
 * It speaks the same five functions SETUP_SQL creates (sp_get, sp_put,
 * sp_del, sp_add_entries, sp_entries) and nothing else — there is no
 * table to browse, exactly as on the real server. It intercepts at the
 * HTTP layer, because a test that mocked the app's own sync functions
 * would prove nothing about the sealing: the bytes checked here are the
 * bytes that would go on the wire.
 *
 * What it stores is ciphertext. The suites hand it the test keys so it
 * can open rows for their assertions (`state`, `all`, `count`,
 * `entries`), and `raw` / `rawEntries` are what the server actually
 * holds — which a suite can search for anything that should never be
 * readable there.
 */

/** Fixed keys for the suites' seeded configs. 32 random-looking bytes
 * each, base64url, the shape `newKeyString` makes. */
const k = (seed) => createHash("sha256").update(seed).digest("base64url");
export const TEST_KEYS = {
  roomKey: k("test-room-key"),
  viewKey: k("test-view-key"),
  ownerKey: k("test-owner-key"),
  backupKey: k("test-backup-key"),
  backupId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

/** The `c=` param of a link, as the app builds it. */
export function linkParam({ url, anonKey, roomId }, kind = "para") {
  const base = { u: url, k: anonKey, r: roomId, v: TEST_KEYS.viewKey };
  return btoa(JSON.stringify(kind === "para" ? { ...base, x: TEST_KEYS.roomKey } : base));
}

function keyBytes(key) {
  return Buffer.from(key, "base64url");
}

export function sealWith(key, text) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyBytes(key), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final(), c.getAuthTag()]);
  return Buffer.concat([iv, body]).toString("base64");
}

export function openWith(key, blob) {
  try {
    const b = Buffer.from(blob, "base64");
    const d = createDecipheriv("aes-256-gcm", keyBytes(key), b.subarray(0, 12));
    d.setAuthTag(b.subarray(b.length - 16));
    return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

const hash = (s) => createHash("sha256").update(s, "utf8").digest("hex");

export function fakeSupabase(ctx, { host = "https://fake.supabase.co" } = {}) {
  /** id → { data, owner } — exactly what sealed_rows holds. */
  const raw = new Map();
  /** what sealed_entries holds. */
  const rawEntries = [];
  const keys = new Set([TEST_KEYS.roomKey, TEST_KEYS.viewKey, TEST_KEYS.backupKey]);
  let seq = 0;

  const open = (blob) => {
    for (const key of keys) {
      const text = openWith(key, blob);
      if (text !== null) return JSON.parse(text);
    }
    return undefined;
  };

  ctx.route(`${host}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const fn = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    // Only the functions are reachable; a table path is what the real
    // server now refuses.
    if (!fn || req.method() !== "POST") return json({ message: "permission denied" }, 401);
    const a = req.postDataJSON() ?? {};
    switch (fn) {
      case "sp_get":
        return json(raw.get(a.p_id)?.data ?? null);
      case "sp_put": {
        const h = a.p_owner ? hash(a.p_owner) : null;
        const cur = raw.get(a.p_id);
        if (cur && cur.owner && cur.owner !== h)
          return json({ message: "not yours to change" }, 403);
        raw.set(a.p_id, { data: a.p_data, owner: cur?.owner ?? h });
        return json(true);
      }
      case "sp_del": {
        const cur = raw.get(a.p_id);
        if (!cur?.owner || cur.owner !== hash(a.p_owner ?? "")) return json(false);
        raw.delete(a.p_id);
        return json(true);
      }
      case "sp_add_entries":
        for (const r of a.p_rows) {
          seq += 1;
          rawEntries.push({
            id: seq,
            room_id: a.p_room,
            date: r.date,
            data: r.data,
            created_at: new Date(Date.now() + seq).toISOString(),
          });
        }
        return json(a.p_rows.length);
      case "sp_entries":
        return json(
          rawEntries
            .filter(
              (e) =>
                e.room_id === a.p_room &&
                (!a.p_date || e.date === a.p_date) &&
                (!a.p_since || e.created_at > a.p_since),
            )
            .map(({ date, data, created_at }) => ({ date, data, created_at })),
        );
    }
    return json({ message: "no such function" }, 404);
  });

  const all = () =>
    [...raw.entries()].map(([id, r]) => ({ id, state: open(r.data) }));
  return {
    raw,
    rawEntries,
    /** Let the fake open rows sealed with a key the browser made, such
     * as a rubric round's. */
    addKey: (key) => keys.add(key),
    /** id → { state } with the state opened, for the suites' reads. */
    rows: { get: (id) => (raw.has(id) ? { state: open(raw.get(id).data) } : undefined) },
    all,
    count: (kind) => all().filter((r) => r.state?.kind === kind).length,
    /** The entries, opened — what the teacher's laptop would see. */
    get entries() {
      return rawEntries.map((e) => {
        const bar = e.data.indexOf("|");
        const body = open(e.data.slice(bar + 1)) ?? {};
        return { ...body, room_id: e.room_id, date: e.date, created_at: e.created_at, id: e.id };
      });
    },
    /** Put an entry on the server the way a para phone would. */
    seedEntry(e, createdAt) {
      const { id: _i, room_id, date, created_at: _c, ...body } = e;
      seq += 1;
      rawEntries.push({
        id: seq,
        room_id,
        date,
        data: `r|${sealWith(TEST_KEYS.roomKey, JSON.stringify(body))}`,
        created_at: createdAt ?? new Date(Date.now() + seq).toISOString(),
      });
    },
  };
}
