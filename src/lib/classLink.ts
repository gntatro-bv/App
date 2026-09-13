import { deriveKey, makeCheck, seal } from "./lockbox";
import { deleteClassRow, pushClassKey, pushClassPhoto } from "./sync";
import type { SyncConfig } from "./sync";

/**
 * Sending the classroom faces up, and taking them down again.
 *
 * It lives here rather than in the panel because the room id is the salt
 * the faces are sealed with, so moving to a new room means re-sealing
 * every one of them. "New para link" has to do exactly what the Send
 * button does — that is how the goal photos were orphaned the first time
 * round, and one function is the only way to be sure it stays true.
 */
export async function sendClassPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey" | "roomId">,
  passcode: string,
  photos: Record<string, string>,
  studentIds: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const ids = studentIds.filter((id) => photos[id]);
  const key = await deriveKey(passcode, cfg.roomId);
  let n = 0;
  for (const id of ids) {
    onProgress?.(++n, ids.length);
    await pushClassPhoto(cfg, id, await seal(key, photos[id]));
  }
  // The check row goes up last, so a half-finished upload cannot be
  // opened and shown as a room with faces mysteriously missing.
  await pushClassKey(cfg, {
    kind: "classroom",
    check: await makeCheck(key),
    count: ids.length,
    sentAt: new Date().toISOString(),
  });
  return ids.length;
}

export async function dropClassPhotos(
  cfg: Pick<SyncConfig, "url" | "anonKey">,
  roomId: string,
  studentIds: string[],
): Promise<void> {
  const at = { ...cfg, roomId };
  for (const id of studentIds) await deleteClassRow(at, `face:${id}`);
  await deleteClassRow(at, "key");
}
