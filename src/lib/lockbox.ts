/**
 * The passcode lock on the classroom link.
 *
 * Children's photographs are the one thing in this app that must not be
 * readable by whoever happens to hold a room link. Every row is already
 * sealed with the link's own key (see sync.ts), but the board and
 * view-only links hold that key too — so a face is sealed a second time,
 * here, with a passcode the teacher says out loud once. It never leaves
 * either device.
 *
 * PBKDF2 → AES-GCM, both from WebCrypto, which every browser this app
 * runs on already has. The salt is the room id: it is public and it does
 * not need to be secret, only unique per room, and it is already on both
 * ends without extra plumbing.
 */

const ITERATIONS = 200_000;

export async function deriveKey(
  passcode: string,
  salt: string,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passcode),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(`sped-classroom:${salt}`),
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toB64(bytes: Uint8Array): string {
  let s = "";
  // A photo is ~40KB, which is past the argument limit of a spread call,
  // so this walks it in chunks rather than String.fromCharCode(...bytes).
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Seal text with a fresh nonce, returned as base64 of nonce+ciphertext. */
export async function seal(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(text),
    ),
  );
  const joined = new Uint8Array(iv.length + body.length);
  joined.set(iv);
  joined.set(body, iv.length);
  return toB64(joined);
}

/** Open a sealed blob, or null if the passcode is wrong or it is corrupt. */
export async function unseal(
  key: CryptoKey,
  blob: string,
): Promise<string | null> {
  try {
    const bytes = fromB64(blob);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) },
      key,
      bytes.subarray(12),
    );
    return new TextDecoder().decode(plain);
  } catch {
    // AES-GCM authenticates, so a wrong passcode fails here rather than
    // handing back plausible rubbish. That is what makes the check row
    // below a real test of the passcode.
    return null;
  }
}

/** Known plaintext stored sealed, so a wrong passcode is rejected at the
 *  keypad instead of showing a screen full of broken pictures. */
export const CHECK_PHRASE = "classroom-ok";

export async function makeCheck(key: CryptoKey): Promise<string> {
  return seal(key, CHECK_PHRASE);
}

export async function passesCheck(
  key: CryptoKey,
  check: string,
): Promise<boolean> {
  return (await unseal(key, check)) === CHECK_PHRASE;
}

/**
 * Random keys for the sync rows, as opposed to the passcode above.
 *
 * Everything the app puts in the cloud is sealed with one of these
 * before it leaves the device (see sync.ts). They are 256 random bits,
 * written as base64url so they sit in a link's `#` without escaping —
 * the part of a URL a browser never sends to any server, so the key
 * reaches the phone that opens the link and nowhere else.
 */
export function newKeyString(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const imported = new Map<string, Promise<CryptoKey>>();

/** The CryptoKey for a key string, imported once per page. */
export function keyFromString(key: string): Promise<CryptoKey> {
  let k = imported.get(key);
  if (!k) {
    const b64 = key.replace(/-/g, "+").replace(/_/g, "/");
    const raw = fromB64(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    if (raw.length !== 32) throw new Error("That link's key is damaged.");
    k = crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, [
      "encrypt",
      "decrypt",
    ]);
    imported.set(key, k);
  }
  return k;
}
