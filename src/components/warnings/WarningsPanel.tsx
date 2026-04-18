import { useState } from "react";
import { useScheduleStore } from "../../state/useScheduleStore";
import type { Warning } from "../../domain/types";

interface Props {
  warnings: Warning[];
}

function getStudentId(w: Warning): string | null {
  if ("studentId" in w) return w.studentId;
  return null;
}

export default function WarningsPanel({ warnings }: Props) {
  const setSelectedBlock = useScheduleStore((s) => s.setSelectedBlock);
  const students = useScheduleStore((s) => s.roster.students);
  const [filterStudentId, setFilterStudentId] = useState<string | "all" | "staff">("all");

  const studentMap = new Map(students.map((s) => [s.id, s.name]));

  const filtered = filterStudentId === "all"
    ? warnings
    : filterStudentId === "staff"
      ? warnings.filter((w) => !getStudentId(w))
      : warnings.filter((w) => getStudentId(w) === filterStudentId);

  const studentWarnings: Record<string, Warning[]> = {};
  const staffWarnings: Warning[] = [];

  for (const w of filtered) {
    const sid = getStudentId(w);
    if (sid) {
      (studentWarnings[sid] ||= []).push(w);
    } else {
      staffWarnings.push(w);
    }
  }

  const sortedStudentIds = Object.keys(studentWarnings).sort((a, b) =>
    (studentMap.get(a) ?? "").localeCompare(studentMap.get(b) ?? "")
  );

  const severityClass = (s: Warning["severity"]) =>
    s === "error" ? "border-err bg-red-50" : s === "warn" ? "border-warn bg-amber-50" : "border-slate-300 bg-slate-50";

  const studentsWithWarnings = students.filter((s) =>
    warnings.some((w) => getStudentId(w) === s.id)
  );

  return (
    <aside className="no-print w-80 border-l bg-white overflow-y-auto p-3 text-sm">
      <h2 className="text-xs font-semibold uppercase text-slate-500 mb-2">
        Warnings ({warnings.length})
      </h2>

      {warnings.length > 0 && (
        <select
          className="w-full border rounded px-2 py-1 text-xs mb-2"
          value={filterStudentId}
          onChange={(e) => setFilterStudentId(e.target.value)}
        >
          <option value="all">All warnings</option>
          <option value="staff">Staff / provider only</option>
          {studentsWithWarnings.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({warnings.filter((w) => getStudentId(w) === s.id).length})
            </option>
          ))}
        </select>
      )}

      {filtered.length === 0 && <p className="text-xs text-ok">All clear. No warnings.</p>}

      {sortedStudentIds.map((sid) => (
        <section key={sid} className="mb-3">
          <h3 className="text-xs font-semibold text-slate-600 mb-1">
            {studentMap.get(sid) ?? sid}
          </h3>
          <ul className="flex flex-col gap-1">
            {studentWarnings[sid].map((w) => (
              <WarningItem key={w.id} w={w} severityClass={severityClass} setSelectedBlock={setSelectedBlock} />
            ))}
          </ul>
        </section>
      ))}

      {staffWarnings.length > 0 && (
        <section className="mb-3">
          <h3 className="text-xs font-semibold text-slate-600 mb-1">Staff / Provider</h3>
          <ul className="flex flex-col gap-1">
            {staffWarnings.map((w) => (
              <WarningItem key={w.id} w={w} severityClass={severityClass} setSelectedBlock={setSelectedBlock} />
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

function WarningItem({
  w,
  severityClass,
  setSelectedBlock,
}: {
  w: Warning;
  severityClass: (s: Warning["severity"]) => string;
  setSelectedBlock: (id: string | null) => void;
}) {
  return (
    <li className={`border-l-4 px-2 py-1 rounded-sm ${severityClass(w.severity)}`}>
      <div>{w.message}</div>
      {w.blockIds && w.blockIds.length > 0 && (
        <div className="flex gap-2 mt-0.5">
          {w.blockIds.map((bid, i) => (
            <button
              key={bid}
              className="text-xs text-indigo-700 hover:underline"
              onClick={() => setSelectedBlock(bid)}
            >
              {w.blockIds!.length > 1 ? `Block ${i + 1}` : "Jump to block"}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
