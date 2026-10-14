/**
 * Where this device's copy of the app belongs.
 *
 * A para adds the link to their Android home screen, and the icon opens
 * the manifest's `start_url` — "./" — not the link they installed from.
 * The `c=` config is in the hash, and the hash is exactly what an
 * installed launch throws away, so they landed on the teacher's app
 * being asked for a link they had already been given.
 *
 * So a device that was opened with a share link remembers it, and a bare
 * launch goes back there. One manifest cannot do this: every link points
 * at the same page, and only the hash says which one.
 */
const KEY = "sped-device-home";

/**
 * Only ever the no-login pages, never a teacher route.
 *
 * "#/rubric?" carries the question mark on purpose: "#/rubrics" is the
 * teacher's own list of rounds, and a bare prefix would have a laptop
 * adopt it as its home page.
 */
const SHARED = [
  "#/para-entry",
  "#/board",
  "#/rubric?",
];

export function rememberDeviceHome(hash: string): void {
  if (!SHARED.some((r) => hash.startsWith(r))) return;
  try {
    localStorage.setItem(KEY, hash);
  } catch {
    /* a locked-down browser just lands on the teacher app, as before */
  }
}

export function deviceHome(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function forgetDeviceHome(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Runs before React, so an installed app never flashes the teacher's
 * home on its way to the para page.
 *
 * A teacher's own laptop is left alone: it has a syncConfig in the
 * store, which no para device ever does, and that is the one reliable
 * way to tell the two apart. A demo link is left alone too — it is meant
 * to be handed round and must not inherit anybody's room.
 */
export function goToDeviceHome(): void {
  if (window.location.search.includes("demo=1")) return;
  const hash = window.location.hash;
  if (hash && hash !== "#" && hash !== "#/") return;
  const home = deviceHome();
  if (!home) return;
  // A home remembered for a page that no longer exists (the classroom
  // screens were removed) is forgotten rather than followed.
  if (!SHARED.some((r) => home.startsWith(r))) {
    forgetDeviceHome();
    return;
  }
  try {
    const raw = localStorage.getItem("lesson-plan-app");
    if (raw && JSON.parse(raw)?.state?.syncConfig) return;
  } catch {
    /* unreadable store — treat it as a para device and go */
  }
  window.location.replace(
    `${window.location.pathname}${window.location.search}${home}`,
  );
}
