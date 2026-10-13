/**
 * The persisted snapshot, with what must never leave the device removed.
 *
 * Photographs of children and of staff (`studentPhotos`, `staffPhotos`)
 * are for the screens running in the room. They are stripped from anything that travels: the
 * export file, and the cloud backup that shares a table with the para
 * links. One function, so there is a single place to check.
 *
 * `classLink` goes with them. It holds the passcode the classroom faces
 * were sealed with, and a backup sits in the same table as the sealed
 * rows — putting the key next to the lock would undo the point of it.
 *
 * The sync keys come out of `syncConfig` for the same reason. A file
 * saved to a USB stick or emailed home should not also be a way into
 * next month's scores. Restoring a copy without them keeps the keys this
 * device already has (see `restoreBackup`).
 */
export function snapshotForExport(raw: string): unknown | null {
  try {
    const parsed = JSON.parse(raw) as {
      state?: Record<string, unknown>;
    } | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.state) {
      const {
        studentPhotos: _faces,
        staffPhotos: _adults,
        classLink: _key,
        ...rest
      } = parsed.state;
      const cfg = rest.syncConfig as Record<string, unknown> | null | undefined;
      if (cfg && typeof cfg === "object") {
        const {
          roomKey: _r,
          viewKey: _v,
          ownerKey: _o,
          backupKey: _b,
          ...plain
        } = cfg;
        rest.syncConfig = plain;
      }
      return { ...parsed, state: rest };
    }
    return parsed;
  } catch {
    return null;
  }
}
