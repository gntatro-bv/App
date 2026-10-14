/**
 * Encryption for everything the app sends to the cloud (see sync.ts).
 *
 * AES-GCM from WebCrypto, which every browser this app runs on already
 * has. Keys are 256 random bits made on the teacher's laptop and carried
 * in the share links; nothing here ever sends one anywhere.
 */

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

/** Open a sealed blob, or null if the key is wrong or it is corrupt. */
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
    // AES-GCM authenticates, so a wrong key fails here rather than
    // handing back plausible rubbish.
    return null;
  }
}

/**
 * Random keys for the sync rows.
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
