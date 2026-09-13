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
  ctx.route(`${host}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const eq = url.searchParams.get("id");
    const id = eq?.startsWith("eq.") ? eq.slice(3) : null;
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (method === "POST") {
      for (const r of req.postDataJSON()) rows.set(r.id, r);
      return json([], 201);
    }
    if (method === "GET") {
      if (url.pathname.endsWith("/entries")) return json([]);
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
    all: () => [...rows.values()],
    count: (kind) => [...rows.values()].filter((r) => r.state?.kind === kind).length,
  };
}
