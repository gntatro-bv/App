/*
 * Adapted from the Spanish-Lesson app's gist sync. Two differences: the payload is
 * ciphertext (see lib/crypto.ts), and photos are one file per person so a push only
 * carries what changed and no single file approaches the API's inline-content limit.
 */

export const STATE_FILE = "classroom-state.json";
export const PHOTO_PREFIX = "photo-";
const GIST_DESCRIPTION = "Classroom Board sync (encrypted)";
const API_BASE = "https://api.github.com";

type GistFile = { content?: string; truncated?: boolean; raw_url?: string };
type Gist = { id: string; files?: Record<string, GistFile> };

export function photoFileName(personId: string): string {
  return `${PHOTO_PREFIX}${personId}.json`;
}

function authHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

export async function verifyToken(token: string): Promise<string> {
  const res = await fetch(`${API_BASE}/user`, { headers: authHeaders(token) });
  if (!res.ok) {
    if (res.status === 401)
      throw new Error("Token rejected. Check it has the 'gist' scope.");
    throw new Error(`GitHub error ${res.status}`);
  }
  const data = await res.json();
  return data.login as string;
}

export async function findOrCreateGist(token: string): Promise<string> {
  const list = await fetch(`${API_BASE}/gists?per_page=100`, {
    headers: authHeaders(token),
  });
  if (!list.ok) throw new Error(`Could not list gists (${list.status})`);
  const gists: Gist[] = await list.json();
  const existing = gists.find((g) => g.files && STATE_FILE in g.files);
  if (existing) return existing.id;

  const created = await fetch(`${API_BASE}/gists`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: { [STATE_FILE]: { content: "{}" } },
    }),
  });
  if (!created.ok) throw new Error(`Could not create gist (${created.status})`);
  const data = await created.json();
  return data.id as string;
}

/**
 * `files` maps a file name to its contents, or to null to delete it — which is how
 * a removed student's photo leaves the gist.
 */
export async function pushFiles(
  token: string,
  gistId: string,
  files: Record<string, string | null>,
): Promise<void> {
  if (Object.keys(files).length === 0) return;
  const body: Record<string, { content: string } | null> = {};
  for (const [name, content] of Object.entries(files)) {
    body[name] = content === null ? null : { content };
  }
  const res = await fetch(`${API_BASE}/gists/${gistId}`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ files: body }),
  });
  if (!res.ok) throw new Error(`Push failed (${res.status})`);
}

/** Returns every file in the gist. Truncated files are fetched from their raw URL. */
export async function pullFiles(
  token: string,
  gistId: string,
): Promise<Record<string, string>> {
  const res = await fetch(`${API_BASE}/gists/${gistId}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(`Pull failed (${res.status})`);
  const data: Gist = await res.json();
  const out: Record<string, string> = {};
  for (const [name, file] of Object.entries(data.files ?? {})) {
    if (file.truncated && file.raw_url) {
      const raw = await fetch(file.raw_url, { headers: authHeaders(token) });
      if (!raw.ok) throw new Error(`Could not read ${name} (${raw.status})`);
      out[name] = await raw.text();
    } else if (typeof file.content === "string") {
      out[name] = file.content;
    }
  }
  return out;
}

export function gistUrl(gistId: string, login?: string | null): string {
  return login
    ? `https://gist.github.com/${login}/${gistId}`
    : `https://gist.github.com/${gistId}`;
}
