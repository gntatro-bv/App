/**
 * The persisted snapshot, with what must never leave the device removed.
 *
 * Face photos and the classroom passcode (`studentPhotos`,
 * `staffPhotos`, `classLink`) belonged to classroom screens that have
 * been removed; the v25 migration drops them, and they are still
 * stripped here in case a store read before that migration ever passes
 * through. They must not travel.
 *
 * The sync keys come out of `syncConfig`. A file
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
