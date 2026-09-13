/**
 * The persisted snapshot, with what must never leave the device removed.
 *
 * Child photographs live in `studentPhotos` and are for the screens
 * running in the room. They are stripped from anything that travels: the
 * export file, and the cloud backup that shares a table with the para
 * links. One function, so there is a single place to check.
 */
export function snapshotForExport(raw: string): unknown | null {
  try {
    const parsed = JSON.parse(raw) as {
      state?: Record<string, unknown>;
    } | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.state) {
      const { studentPhotos: _faces, ...rest } = parsed.state;
      return { ...parsed, state: rest };
    }
    return parsed;
  } catch {
    return null;
  }
}
