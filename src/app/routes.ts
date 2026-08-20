// Routing for the app.
//
// Shareable per-person schedule links use query parameters (`?para=<id>`)
// rather than a #fragment. Android's "add to home screen" / bookmark flow and
// several messaging apps drop the fragment when they round-trip a URL, so a
// bookmarked `#/print/para/p1` came back as bare `/` and opened the full
// teacher app instead of the para's schedule. Query strings survive that.
//
// The old hash forms are still parsed so links already sent out keep working.

export type Route =
  | { name: "schedule" }
  | { name: "roster" }
  | { name: "print-student"; id: string }
  | { name: "print-para"; id: string };

export function parseRoute(loc: Pick<Location, "search" | "hash"> = window.location): Route {
  const q = new URLSearchParams(loc.search);

  const para = q.get("para");
  if (para) return { name: "print-para", id: para };
  const student = q.get("student");
  if (student) return { name: "print-student", id: student };

  const h = loc.hash.replace(/^#/, "");
  if (h.startsWith("/roster")) return { name: "roster" };
  const ps = h.match(/^\/print\/student\/(.+)$/);
  if (ps) return { name: "print-student", id: decodeURIComponent(ps[1]) };
  const pp = h.match(/^\/print\/para\/(.+)$/);
  if (pp) return { name: "print-para", id: decodeURIComponent(pp[1]) };

  return { name: "schedule" };
}

/** Link to hand out to a para — safe to bookmark. */
export function paraPrintHref(id: string): string {
  return `${window.location.pathname}?para=${encodeURIComponent(id)}`;
}

/** Link to hand out for a student's schedule — safe to bookmark. */
export function studentPrintHref(id: string): string {
  return `${window.location.pathname}?student=${encodeURIComponent(id)}`;
}

/**
 * Back to the schedule. This drops the query string, so it has to be a real
 * navigation — appending `#/` to a `?para=…` URL would leave the param in
 * place and bounce straight back to the para view.
 */
export function scheduleHref(): string {
  return window.location.pathname;
}
