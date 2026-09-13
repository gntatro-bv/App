/**
 * The passcode lock on the classroom link.
 *
 * Children's photographs are the one thing in this app that must not be
 * readable by whoever happens to hold a room link, and the row-level
 * policy on `rooms` is deliberately permissive so a para phone with only
 * the anon key can work. So the photos are sealed here before they are
 * uploaded and opened again on the classroom device: the passcode never
 * leaves either device, and a row read straight out of the database is
 * ciphertext.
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
