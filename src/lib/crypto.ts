/*
 * Sync payloads are encrypted here before they ever reach GitHub.
 *
 * A "secret" gist is unlisted, not access-controlled: anyone holding the URL can
 * read it without signing in. Student photographs must not sit there in the clear,
 * so everything pushed is AES-GCM ciphertext keyed from a passphrase that never
 * leaves the device.
 */

const ITERATIONS = 200_000;
const ENVELOPE_VERSION = 1;

export type Envelope = {
  v: number;
  kdf: "PBKDF2-SHA256";
  iter: number;
  salt: string;
  iv: string;
  ct: string;
};

export class DecryptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecryptError";
  }
}

function subtle(): SubtleCrypto {
  const c = globalThis.crypto?.subtle;
  if (!c) {
    throw new Error(
      "Encryption needs a secure context. Open the app over https (or localhost).",
    );
  }
  return c;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  // Backed by a plain ArrayBuffer so it satisfies BufferSource, which excludes
  // SharedArrayBuffer-backed views.
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(length)));
}

async function deriveKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const material = await subtle().importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle().deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts any JSON-serialisable value into a self-describing envelope string. */
export async function encryptJson(
  passphrase: string,
  value: unknown,
): Promise<string> {
  if (!passphrase) throw new Error("A passphrase is required to sync.");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ct = await subtle().encrypt({ name: "AES-GCM", iv }, key, plaintext);
  const envelope: Envelope = {
    v: ENVELOPE_VERSION,
    kdf: "PBKDF2-SHA256",
    iter: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ct)),
  };
  return JSON.stringify(envelope);
}

/** Reverses encryptJson. Throws DecryptError on a wrong passphrase or tampering. */
export async function decryptJson<T>(
  passphrase: string,
  envelopeText: string,
): Promise<T> {
  if (!passphrase) throw new Error("A passphrase is required to sync.");
  let envelope: Envelope;
  try {
    envelope = JSON.parse(envelopeText) as Envelope;
  } catch {
    throw new DecryptError("That file is not readable sync data.");
  }
  if (!envelope || envelope.v !== ENVELOPE_VERSION || !envelope.ct) {
    throw new DecryptError("That file is not readable sync data.");
  }
  const key = await deriveKey(
    passphrase,
    fromBase64(envelope.salt),
    envelope.iter || ITERATIONS,
  );
  let plaintext: ArrayBuffer;
  try {
    plaintext = await subtle().decrypt(
      { name: "AES-GCM", iv: fromBase64(envelope.iv) },
      key,
      fromBase64(envelope.ct),
    );
  } catch {
    throw new DecryptError(
      "Wrong passphrase — this data was encrypted with a different one.",
    );
  }
  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}
