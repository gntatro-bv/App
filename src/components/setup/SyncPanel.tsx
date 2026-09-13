import { useState } from "react";
import { formatStamp } from "../../lib/date";
import { gistUrl } from "../../lib/gist";
import { useClassStore } from "../../state/useClassStore";

export function SyncPanel() {
  const syncToken = useClassStore((s) => s.syncToken);
  const syncGistId = useClassStore((s) => s.syncGistId);
  const syncLogin = useClassStore((s) => s.syncLogin);
  const passphrase = useClassStore((s) => s.syncPassphrase);
  const lastPushedAt = useClassStore((s) => s.lastPushedAt);
  const lastPulledAt = useClassStore((s) => s.lastPulledAt);
  const connectSync = useClassStore((s) => s.connectSync);
  const setPassphrase = useClassStore((s) => s.setPassphrase);
  const disconnectSync = useClassStore((s) => s.disconnectSync);
  const pushToCloud = useClassStore((s) => s.pushToCloud);
  const pullFromCloud = useClassStore((s) => s.pullFromCloud);

  const [tokenInput, setTokenInput] = useState("");
  const [phraseInput, setPhraseInput] = useState(passphrase ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setNote(null);
    try {
      await fn();
      setNote(`${label} finished.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card-surface space-y-5 p-6">
      <div>
        <h2 className="text-board font-semibold">Sync between devices</h2>
        <p className="mt-1 text-slate-600">
          Names, photos, groups and stations are copied to a secret GitHub gist so a
          second device can pick them up. Today&apos;s attendance, feelings and
          answers never leave this device.
        </p>
      </div>

      <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
        <strong className="font-semibold">Read this once.</strong> A secret gist is
        unlisted, not private — anyone holding the link can open it without signing
        in. So everything sent is encrypted here first with your passphrase. Use the
        same passphrase on every device, and keep it somewhere safe: without it the
        data cannot be recovered, by you or by anyone else.
      </div>

      {syncToken ? (
        <div className="space-y-4">
          <p className="text-board">
            Connected as <strong>{syncLogin}</strong>
            {syncGistId && (
              <>
                {" · "}
                <a
                  href={gistUrl(syncGistId, syncLogin)}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  open the gist
                </a>
              </>
            )}
          </p>

          <label className="block">
            <span className="font-medium">Passphrase</span>
            <div className="mt-1 flex flex-wrap gap-3">
              <input
                type="password"
                value={phraseInput}
                onChange={(e) => setPhraseInput(e.target.value)}
                placeholder="Same on every device"
                className="min-w-[16rem] flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-board"
              />
              <button
                onClick={() => {
                  setPassphrase(phraseInput);
                  setNote("Passphrase saved on this device.");
                }}
                className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
              >
                Save passphrase
              </button>
            </div>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              disabled={busy !== null || !passphrase}
              onClick={() => void run("Push", pushToCloud)}
              className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white disabled:opacity-40"
            >
              {busy === "Push" ? "Pushing…" : "Push to cloud"}
            </button>
            <button
              disabled={busy !== null || !passphrase}
              onClick={() => void run("Pull", pullFromCloud)}
              className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium shadow-sm disabled:opacity-40"
            >
              {busy === "Pull" ? "Pulling…" : "Pull from cloud"}
            </button>
            <button
              onClick={disconnectSync}
              className="touch-target rounded-2xl bg-white px-6 py-3 text-board font-medium text-red-700 shadow-sm"
            >
              Disconnect
            </button>
          </div>

          <p className="text-slate-500">
            Last push {formatStamp(lastPushedAt)} · last pull {formatStamp(lastPulledAt)}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-slate-600">
            Paste a GitHub personal access token with the <code>gist</code> scope.
          </p>
          <div className="flex flex-wrap gap-3">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ghp_…"
              className="min-w-[18rem] flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-board"
            />
            <button
              disabled={busy !== null || tokenInput.trim() === ""}
              onClick={() =>
                void run("Connect", async () => {
                  await connectSync(tokenInput.trim());
                  setTokenInput("");
                })
              }
              className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white disabled:opacity-40"
            >
              {busy === "Connect" ? "Connecting…" : "Connect"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">{error}</p>
      )}
      {note && !error && (
        <p className="rounded-2xl bg-green-50 px-4 py-3 text-green-800">{note}</p>
      )}
    </section>
  );
}
