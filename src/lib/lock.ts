/**
 * A passcode on the teacher side.
 *
 * Be clear about what this is: a screen lock, not encryption. The app's
 * data lives in this browser's local storage and stays readable to
 * anyone who opens developer tools, so the passcode stops a person who
 * picks up the laptop — a student, a visitor, a colleague — and nothing
 * more. It is per device, it is never pushed anywhere, and it is not
 * included in exports or cloud backups.
 *
 * The passcode itself is never stored; a random salt and the SHA-256 of
 * salt+passcode are, so reading local storage does not hand it over.
 */

const KEY = "teacher-lock";
/** Unlocked for this tab only — closing the browser re-locks. */
const SESSION = "teacher-unlocked";

interface Lock {
  salt: string;
  hash: string;
}

const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function digest(salt: string, passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${passcode}`);
  return hex(await crypto.subtle.digest("SHA-256", data));
}

export function lockConfig(): Lock | null {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Lock) : null;
    return v && v.salt && v.hash ? v : null;
  } catch {
    return null;
  }
}

export const hasPasscode = () => lockConfig() !== null;

export async function setPasscode(passcode: string): Promise<void> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  localStorage.setItem(
    KEY,
    JSON.stringify({ salt, hash: await digest(salt, passcode) }),
  );
  unlock();
}

export async function verify(passcode: string): Promise<boolean> {
  const cfg = lockConfig();
  if (!cfg) return true;
  return (await digest(cfg.salt, passcode)) === cfg.hash;
}

export function clearPasscode(): void {
  localStorage.removeItem(KEY);
  unlock();
}

export const isUnlocked = () => sessionStorage.getItem(SESSION) === "1";
export const unlock = () => sessionStorage.setItem(SESSION, "1");
export const lockNow = () => sessionStorage.removeItem(SESSION);
