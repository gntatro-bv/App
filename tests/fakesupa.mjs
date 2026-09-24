/**
 * An in-memory stand-in for the one Supabase table this app uses.
 *
 * The sandbox has no outbound network, and more to the point a test that
 * mocks the app's own sync functions would prove nothing about the
 * sealing — this intercepts at the HTTP layer, so the bytes checked are
 * the bytes that would go on the wire.
 */
export function fakeSupabase(ctx, { host = "https://fake.supabase.co" } = {}) {
  const rows = new Map();
  // The entries table is append-only and has no client-supplied id, so
  // it is a list rather than a map — the same shape the real one has,
  // and the reason a re-score is a new row instead of an edit.
  const entries = [];
  let seq = 0;
  ctx.route(`${host}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const eq = url.searchParams.get("id");
    const id = eq?.startsWith("eq.") ? eq.slice(3) : null;
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (method === "POST") {
      if (url.pathname.endsWith("/entries")) {
        for (const r of req.postDataJSON())
          entries.push({
            ...r,
            id: ++seq,
            created_at: new Date(Date.now() + seq).toISOString(),
          });
        return json([], 201);
      }
      for (const r of req.postDataJSON()) rows.set(r.id, r);
      return json([], 201);
    }
    if (method === "GET") {
      if (url.pathname.endsWith("/entries")) {
        const p = url.searchParams;
        const val = (k, pre) => {
          const v = p.get(k);
          return v?.startsWith(pre) ? v.slice(pre.length) : null;
        };
        const room = val("room_id", "eq.");
        const date = val("date", "eq.");
        const after = val("created_at", "gt.");
        const like = val("goal_id", "like.");
        return json(
          entries.filter(
            (e) =>
              (!room || e.room_id === room) &&
              (!date || e.date === date) &&
              (!after || e.created_at > after) &&
              (!like ||
                new RegExp(`^${like.replace(/[*%]/g, ".*")}$`).test(e.goal_id)),
          ),
        );
      }
      const hit = id ? rows.get(id) : null;
      return json(hit ? [{ state: hit.state }] : []);
    }
    if (method === "DELETE") {
      if (id) rows.delete(id);
      return json([]);
    }
    return json([], 405);
  });
  return {
    rows,
    entries,
    all: () => [...rows.values()],
    count: (kind) => [...rows.values()].filter((r) => r.state?.kind === kind).length,
  };
}
