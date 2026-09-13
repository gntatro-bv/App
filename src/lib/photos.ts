/*
 * Photos live in IndexedDB rather than localStorage: 25 faces is comfortably past
 * the ~5MB localStorage budget once base64 overhead is counted, and IndexedDB has
 * no such squeeze.
 */

const DB_NAME = "classroom-photos";
const STORE = "photos";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
  return dbPromise;
}

function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("Photo store error"));
      }),
  );
}

export function putPhoto(id: string, dataUrl: string): Promise<unknown> {
  return tx("readwrite", (s) => s.put(dataUrl, id));
}

export async function getPhoto(id: string): Promise<string | null> {
  const value = await tx<string | undefined>("readonly", (s) => s.get(id));
  return value ?? null;
}

export function deletePhoto(id: string): Promise<unknown> {
  return tx("readwrite", (s) => s.delete(id));
}

export async function allPhotos(): Promise<Record<string, string>> {
  const keys = await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys());
  const values = await tx<string[]>("readonly", (s) => s.getAll());
  const out: Record<string, string> = {};
  keys.forEach((key, i) => {
    out[String(key)] = values[i];
  });
  return out;
}

export const PHOTO_SIZE = 256;
export const PHOTO_QUALITY = 0.72;

/**
 * Centre-crops to a square and shrinks to PHOTO_SIZE. A classroom photo comes off
 * an iPad at several megabytes; this lands around 15KB, which is what makes a
 * whole roster fit in one gist.
 */
export function downscale(
  file: File,
  size = PHOTO_SIZE,
  quality = PHOTO_QUALITY,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not process that image."));
        return;
      }
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image file."));
    };
    img.src = url;
  });
}
