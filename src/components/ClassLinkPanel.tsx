import { useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { dropClassPhotos, sendClassPhotos } from "../lib/classLink";
import {
  encodeClassLink,
  encodeClassViewLink,
  type SyncConfig,
} from "../lib/sync";

/**
 * Turning the classroom link on, which is the one thing in this app that
 * puts a child's photograph on a server.
 *
 * That is why it is a separate switch with a passcode rather than part
 * of Push: the faces are sealed with a key derived from the passcode
 * before they are uploaded, so the row is ciphertext to anyone holding
 * the room link, and the passcode itself never leaves this laptop and
 * the classroom screen. Nothing goes up until the teacher presses the
 * button, and "Take the pictures down" removes every row again.
 */
export function ClassLinkPanel({ cfg }: { cfg: SyncConfig }) {
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const studentPhotos = usePlanStore((s) => s.studentPhotos);
  const staffPhotos = usePlanStore((s) => s.staffPhotos);
  const photos = { ...studentPhotos, ...staffPhotos };
  const classLink = usePlanStore((s) => s.classLink);
  const setClassLink = usePlanStore((s) => s.setClassLink);

  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");

  // Everyone whose face could be on the screen: the children, and the
  // adults running their groups.
  const roster = [
    ...students.filter((s) => !s.archived).map((s) => s.id),
    ...staff.map((s) => s.id),
  ];
  const withFaces = roster.filter((id) => photos[id]);
  const base = window.location.href.split("#")[0];
  const link = encodeClassLink(cfg, base);
  const viewLink = encodeClassViewLink(cfg, base);

  const send = async () => {
    const code = (classLink?.passcode || pass).trim();
    if (code.length < 4) {
      setStatus("Pick a passcode of at least 4 characters first.");
      return;
    }
    setBusy("Sealing…");
    try {
      const count = await sendClassPhotos(
        cfg,
        code,
        photos,
        roster,
        (done, total) => setBusy(`Sending ${done} of ${total}…`),
      );
      setClassLink({
        passcode: code,
        sentAt: new Date().toISOString(),
        count,
      });
      setPass("");
      setStatus(
        `${count} picture${count === 1 ? "" : "s"} sent, locked with the passcode.`,
      );
    } catch (err) {
      setStatus(
        `Couldn't send: ${err instanceof Error ? err.message : "error"}`,
      );
    } finally {
      setBusy("");
    }
  };

  const takeDown = async () => {
    if (
      !confirm(
        "Take the pictures down?\n\nEvery face is deleted from the server and the classroom screen falls back to initials. The pictures on this laptop are untouched.",
      )
    )
      return;
    setBusy("Removing…");
    try {
      await dropClassPhotos(cfg, cfg.roomId, roster);
      setClassLink(null);
      setStatus("Pictures removed. The classroom link now shows initials.");
    } catch (err) {
      setStatus(
        `Couldn't remove: ${err instanceof Error ? err.message : "error"}`,
      );
    } finally {
      setBusy("");
    }
  };

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setStatus(`${what} copied.`);
  };

  const stale =
    classLink && classLink.count !== withFaces.length
      ? `${withFaces.length} on this laptop, ${classLink.count} sent — send again to catch up.`
      : "";

  return (
    <div
      data-class-link
      className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
    >
      <h4 className="text-sm font-bold text-slate-800">
        📺 Classroom screen link
      </h4>
      <p className="mt-1 text-xs leading-snug text-slate-600">
        The morning meeting and the rotation board, on the iPad by the door
        or the TV on the wall — children can sign themselves in and it
        comes back here. This is the only link that carries their
        pictures, so it has a passcode: the faces are locked with it
        before they leave this laptop, and the passcode is never sent
        anywhere.
      </p>

      {!classLink ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            data-class-pass
            type="text"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="Choose a passcode"
            className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
          <button
            data-class-send
            onClick={send}
            disabled={!!busy}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy || `🔒 Send ${withFaces.length} pictures`}
          </button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            data-class-copy
            onClick={() => copy(link, "Classroom link")}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            🔗 Copy classroom link
          </button>
          <button
            data-class-send
            onClick={send}
            disabled={!!busy}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
          >
            {busy || "↻ Send pictures again"}
          </button>
          <button
            onClick={takeDown}
            disabled={!!busy}
            className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            🗑 Take the pictures down
          </button>
          <span
            data-class-state
            className="rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700"
          >
            🔒 {classLink.count} picture{classLink.count === 1 ? "" : "s"} up
          </span>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
        <button
          data-class-view-copy
          onClick={() => copy(viewLink, "View-only classroom link")}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
        >
          👁 Copy view-only link
        </button>
        <span className="text-xs text-slate-600">
          No passcode and no pictures — hand it to the office, an RSP or a
          sub. Children can still tap themselves in on it; signing someone
          out stays on your screen.
        </span>
      </div>

      {stale && (
        <p className="mt-2 text-xs font-medium text-amber-700">{stale}</p>
      )}
      {withFaces.length === 0 && (
        <p className="mt-2 text-xs text-slate-500">
          No pictures on this laptop yet — add them on each child's page.
          The screen works without them; it shows initials instead.
        </p>
      )}
      {classLink && (
        <p className="mt-2 text-xs text-slate-500">
          Say the passcode to whoever sets the screen up; it is remembered
          on that device. It is not in the link, and it is left out of
          every backup and export.
        </p>
      )}
      {status && (
        <p data-class-status className="mt-2 text-xs text-slate-700">
          {status}
        </p>
      )}
    </div>
  );
}
