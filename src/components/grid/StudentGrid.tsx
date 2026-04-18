import { useDroppable } from "@dnd-kit/core";
import { useScheduleStore } from "../../state/useScheduleStore";
import {
  slotCount,
  slotToMinutes,
  formatTime12,
  blockDurationMin,
} from "../../domain/timeUtils";
import type { Block, Student, Warning } from "../../domain/types";

interface Props {
  warnings: Warning[];
}

function EmptyCell({
  day,
  slot,
  studentId,
}: {
  day: string;
  slot: number;
  studentId: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `scell:${day}:${slot}:${studentId}`,
  });
  const createBlock = useScheduleStore((s) => s.createBlock);
  const assignStudent = useScheduleStore((s) => s.assignStudent);
  const setSelectedBlock = useScheduleStore((s) => s.setSelectedBlock);
  const settings = useScheduleStore((s) => s.roster.settings);

  function create() {
    // Default to the first gen-ed setting, or the first setting overall.
    const pref = settings.find((s) => s.kind === "gen-ed") ?? settings[0];
    if (!pref) return;
    const id = createBlock({
      day: day as any,
      startSlot: slot,
      endSlot: slot + 1,
      settingId: pref.id,
      studentId,
    });
    assignStudent(id, studentId); // redundant but safe
    setSelectedBlock(id);
  }

  return (
    <div
      ref={setNodeRef}
      onClick={create}
      className={`border border-slate-200 cursor-pointer hover:bg-slate-50 ${
        isOver ? "bg-indigo-100" : ""
      }`}
      style={{ height: "1.5rem" }}
    />
  );
}

function StudentCell({
  block,
  spanSlots,
  blockWarnings,
}: {
  block: Block;
  spanSlots: number;
  blockWarnings: Warning[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `block:${block.id}` });
  const settings = useScheduleStore((s) => s.roster.settings);
  const paras = useScheduleStore((s) => s.roster.paras);
  const setSelectedBlock = useScheduleStore((s) => s.setSelectedBlock);
  const selectedBlockId = useScheduleStore((s) => s.ui.selectedBlockId);

  const setting = settings.find((x) => x.id === block.settingId);
  const blockParas = block.paraIds
    .map((id) => paras.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p);

  // Pick the primary para color (first assigned), fall back to setting-kind tint.
  // Provider blocks (OT/SLP/PT/SW) override with orange.
  const primary = blockParas[0];
  const isProviderBlock = !!block.providerId && ["ot", "speech", "pt", "sw"].includes(setting?.kind ?? "");
  const bg = isProviderBlock ? "#ff9900" : (primary?.color ?? kindBg(setting?.kind));
  const kindLabel = kindShort(setting?.kind);
  const selected = selectedBlockId === block.id;
  const hasError = blockWarnings.some((w) => w.severity === "error");
  const hasWarn = blockWarnings.some((w) => w.severity === "warn");

  // If a block has >1 para, show a little gradient stripe so both colors show.
  const bgStyle: React.CSSProperties =
    isProviderBlock
      ? { backgroundColor: bg }
      : blockParas.length > 1
        ? {
            backgroundImage: `linear-gradient(90deg, ${blockParas
              .map((p, i, arr) => `${p.color} ${(i * 100) / arr.length}%, ${p.color} ${((i + 1) * 100) / arr.length}%`)
              .join(", ")})`,
          }
        : { backgroundColor: bg };

  // Label: explicit block label if set, else setting name + kind tag.
  const label = block.label || setting?.name || "—";

  return (
    <div
      ref={setNodeRef}
      onClick={(e) => {
        e.stopPropagation();
        setSelectedBlock(block.id);
      }}
      className={`relative border border-slate-300 px-1 text-[11px] leading-tight overflow-hidden cursor-pointer flex flex-col justify-center ${
        selected ? "outline outline-2 outline-indigo-600 " : ""
      }${hasError ? "outline outline-2 outline-red-600 " : hasWarn ? "outline outline-2 outline-amber-500 " : ""}${
        isOver ? "ring-2 ring-indigo-400 " : ""
      }`}
      style={{ ...bgStyle, height: `${spanSlots * 1.5}rem` }}
      title={[
        `${setting?.name ?? ""}${block.label ? ` — ${block.label}` : ""}`,
        block.providerId ? `Provider: ${block.providerId}` : null,
        blockParas.length ? `Staff: ${blockParas.map((p) => p.name).join(", ")}` : null,
        ...blockWarnings.map((w) => `⚠ ${w.message}`),
      ]
        .filter(Boolean)
        .join("\n")}
    >
      <div className="font-medium truncate">{label}</div>
      {kindLabel && <div className="text-[10px] text-slate-700 truncate">{kindLabel}</div>}
    </div>
  );
}

function kindBg(k: string | undefined): string {
  switch (k) {
    case "gen-ed":
      return "#d1fae5";
    case "sped":
      return "#e0e7ff";
    case "ot":
      return "#fef3c7";
    case "speech":
      return "#ffe4e6";
    case "pt":
      return "#fce7f3";
    case "lunch":
      return "#e2e8f0";
    case "student-lunch":
      return "#cbd5e1";
    case "specials":
      return "#e0f2fe";
    case "recess":
      return "#ccfbf1";
    default:
      return "#f1f5f9";
  }
}

function kindShort(k: string | undefined): string {
  switch (k) {
    case "gen-ed":
      return "Gen Ed";
    case "sped":
      return "SpEd";
    case "ot":
      return "OT";
    case "speech":
      return "SLP";
    case "pt":
      return "PT";
    case "lunch":
      return "Staff Lunch";
    case "student-lunch":
      return "Lunch";
    case "specials":
      return "Specials";
    case "recess":
      return "Recess";
    default:
      return "";
  }
}

// Render one student's column given all the blocks they're in on this day.
function StudentColumn({
  student,
  warningsByBlock,
}: {
  student: Student;
  warningsByBlock: Record<string, Warning[]>;
}) {
  const selectedDay = useScheduleStore((s) => s.ui.selectedDay);
  const appSettings = useScheduleStore((s) => s.appSettings);
  const blocks = useScheduleStore((s) => s.schedule.blocks);
  const nSlots = slotCount(appSettings.dayStart, appSettings.dayEnd, appSettings.slotMinutes);

  const mine = Object.values(blocks)
    .filter((b) => b.day === selectedDay && b.studentIds.includes(student.id))
    .sort((a, b) => a.startSlot - b.startSlot);

  // Build a map slot -> "block" | "covered" | null.
  // Each block always gets its start slot regardless of overlap.
  type RowEntry =
    | { kind: "empty" }
    | { kind: "block"; blocks: Array<{ block: Block; span: number }> }
    | { kind: "covered" };
  const rows: RowEntry[] = Array.from({ length: nSlots }, () => ({ kind: "empty" } as RowEntry));
  const coveredBy = new Set<number>();

  for (const b of mine) {
    const start = Math.max(0, b.startSlot);
    const end = Math.min(nSlots, b.endSlot);
    if (end <= start) continue;
    const span = end - start;
    const existing = rows[start];
    if (existing.kind === "block") {
      existing.blocks.push({ block: b, span });
    } else {
      rows[start] = { kind: "block", blocks: [{ block: b, span }] };
    }
    for (let i = start + 1; i < end; i++) {
      if (rows[i].kind !== "block") {
        rows[i] = { kind: "covered" };
        coveredBy.add(i);
      }
    }
  }

  return (
    <>
      {rows.map((row, i) => {
        if (row.kind === "empty")
          return <EmptyCell key={i} day={selectedDay} slot={i} studentId={student.id} />;
        if (row.kind === "covered") return null;
        return row.blocks.map((entry) => (
          <StudentCell
            key={entry.block.id}
            block={entry.block}
            spanSlots={entry.span}
            blockWarnings={warningsByBlock[entry.block.id] ?? []}
          />
        ));
      })}
    </>
  );
}

function StaffLunchEmptyCell({ day, slot }: { day: string; slot: number }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `lcell:${day}:${slot}`,
  });
  const createBlock = useScheduleStore((s) => s.createBlock);
  const setSelectedBlock = useScheduleStore((s) => s.setSelectedBlock);
  const settings = useScheduleStore((s) => s.roster.settings);

  function create() {
    const lunch = settings.find((s) => s.kind === "lunch");
    if (!lunch) return;
    const id = createBlock({
      day: day as any,
      startSlot: slot,
      endSlot: slot + 1,
      settingId: lunch.id,
    });
    setSelectedBlock(id);
  }

  return (
    <div
      ref={setNodeRef}
      onClick={create}
      className={`border border-slate-200 cursor-pointer hover:bg-slate-50 ${
        isOver ? "bg-indigo-100" : ""
      }`}
      style={{ height: "1.5rem" }}
    />
  );
}

function StaffLunchCell({
  block,
  spanSlots,
  blockWarnings,
}: {
  block: Block;
  spanSlots: number;
  blockWarnings: Warning[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `block:${block.id}` });
  const settings = useScheduleStore((s) => s.roster.settings);
  const paras = useScheduleStore((s) => s.roster.paras);
  const setSelectedBlock = useScheduleStore((s) => s.setSelectedBlock);
  const selectedBlockId = useScheduleStore((s) => s.ui.selectedBlockId);

  const setting = settings.find((x) => x.id === block.settingId);
  const blockParas = block.paraIds
    .map((id) => paras.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p);

  const primary = blockParas[0];
  const bg = primary?.color ?? kindBg(setting?.kind);
  const selected = selectedBlockId === block.id;
  const hasError = blockWarnings.some((w) => w.severity === "error");
  const hasWarn = blockWarnings.some((w) => w.severity === "warn");

  const bgStyle: React.CSSProperties =
    blockParas.length > 1
      ? {
          backgroundImage: `linear-gradient(90deg, ${blockParas
            .map((p, i, arr) => `${p.color} ${(i * 100) / arr.length}%, ${p.color} ${((i + 1) * 100) / arr.length}%`)
            .join(", ")})`,
        }
      : { backgroundColor: bg };

  const label = blockParas.length
    ? blockParas.map((p) => p.name).join(", ")
    : "Lunch (drop staff)";

  return (
    <div
      ref={setNodeRef}
      onClick={(e) => {
        e.stopPropagation();
        setSelectedBlock(block.id);
      }}
      className={`relative border border-slate-300 px-1 text-[11px] leading-tight overflow-hidden cursor-pointer flex flex-col justify-center ${
        selected ? "outline outline-2 outline-indigo-600 " : ""
      }${hasError ? "outline outline-2 outline-red-600 " : hasWarn ? "outline outline-2 outline-amber-500 " : ""}${
        isOver ? "ring-2 ring-indigo-400 " : ""
      }`}
      style={{ ...bgStyle, height: `${spanSlots * 1.5}rem` }}
      title={[
        `${setting?.name ?? "Lunch"}${block.label ? ` — ${block.label}` : ""}`,
        blockParas.length ? `Staff: ${blockParas.map((p) => p.name).join(", ")}` : "No staff assigned",
        ...blockWarnings.map((w) => `⚠ ${w.message}`),
      ]
        .filter(Boolean)
        .join("\n")}
    >
      <div className="font-medium truncate">{label}</div>
    </div>
  );
}

function StaffLunchColumn({
  warningsByBlock,
}: {
  warningsByBlock: Record<string, Warning[]>;
}) {
  const selectedDay = useScheduleStore((s) => s.ui.selectedDay);
  const appSettings = useScheduleStore((s) => s.appSettings);
  const blocks = useScheduleStore((s) => s.schedule.blocks);
  const settings = useScheduleStore((s) => s.roster.settings);
  const nSlots = slotCount(appSettings.dayStart, appSettings.dayEnd, appSettings.slotMinutes);

  // Lunch blocks are kind="lunch" and not assigned to any student.
  const mine = Object.values(blocks)
    .filter((b) => {
      if (b.day !== selectedDay) return false;
      if (b.studentIds.length > 0) return false;
      const s = settings.find((x) => x.id === b.settingId);
      return s?.kind === "lunch";
    })
    .sort((a, b) => a.startSlot - b.startSlot);

  const rows: Array<
    { kind: "empty" } | { kind: "block"; block: Block; span: number } | { kind: "covered" }
  > = Array(nSlots).fill(null as any);
  for (let i = 0; i < nSlots; i++) rows[i] = { kind: "empty" };
  for (const b of mine) {
    const start = Math.max(0, b.startSlot);
    const end = Math.min(nSlots, b.endSlot);
    if (end <= start) continue;
    rows[start] = { kind: "block", block: b, span: end - start };
    for (let i = start + 1; i < end; i++) rows[i] = { kind: "covered" };
  }

  return (
    <>
      {rows.map((row, i) => {
        if (row.kind === "empty")
          return <StaffLunchEmptyCell key={i} day={selectedDay} slot={i} />;
        if (row.kind === "covered") return null;
        return (
          <StaffLunchCell
            key={i}
            block={row.block}
            spanSlots={row.span}
            blockWarnings={warningsByBlock[row.block.id] ?? []}
          />
        );
      })}
    </>
  );
}

function NotesColumn() {
  const selectedDay = useScheduleStore((s) => s.ui.selectedDay);
  const note = useScheduleStore((s) => s.schedule.notes?.[selectedDay] ?? "");
  const setDayNote = useScheduleStore((s) => s.setDayNote);

  return (
    <div className="w-56 border-r">
      <textarea
        className="w-full h-full min-h-[200px] p-2 text-xs resize-none border-0 focus:outline-none"
        placeholder="Notes for the day…"
        value={note}
        onChange={(e) => setDayNote(selectedDay, e.target.value)}
      />
    </div>
  );
}

export default function StudentGrid({ warnings }: Props) {
  const appSettings = useScheduleStore((s) => s.appSettings);
  const students = useScheduleStore((s) => s.roster.students);
  const selectedDay = useScheduleStore((s) => s.ui.selectedDay);
  const paras = useScheduleStore((s) => s.roster.paras);

  const nSlots = slotCount(appSettings.dayStart, appSettings.dayEnd, appSettings.slotMinutes);

  const warningsByBlock: Record<string, Warning[]> = {};
  for (const w of warnings) {
    if (!w.blockIds) continue;
    for (const id of w.blockIds) (warningsByBlock[id] ||= []).push(w);
  }

  return (
    <main className="flex-1 overflow-auto bg-white">
      {/* Para legend */}
      <div className="no-print sticky top-0 z-20 flex gap-2 items-center px-2 py-1 bg-slate-50 border-b text-xs">
        <span className="font-semibold text-slate-500">Staff:</span>
        {paras.length === 0 && <span className="text-slate-400">Add staff in Roster</span>}
        {paras.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1">
            <span
              className="inline-block w-3 h-3 rounded border border-slate-400"
              style={{ backgroundColor: p.color }}
            />
            {p.name}
          </span>
        ))}
      </div>

      <div className="flex min-w-max">
        {/* Time column (sticky) */}
        <div className="sticky left-0 bg-white z-10 border-r">
          <div className="h-12 border-b bg-slate-900 text-white text-xs flex items-center justify-center font-semibold w-24">
            {selectedDay}
          </div>
          {Array.from({ length: nSlots }, (_, i) => {
            const start = slotToMinutes(i, appSettings.dayStart, appSettings.slotMinutes);
            const end = slotToMinutes(i + 1, appSettings.dayStart, appSettings.slotMinutes, appSettings.dayEnd);
            return (
              <div
                key={i}
                className="h-6 w-24 text-[10px] text-right pr-1 text-slate-600 border-b border-slate-100 flex items-center justify-end"
              >
                {formatTime12(start)}–{formatTime12(end).replace(/\s?[AP]M/, "")}
              </div>
            );
          })}
        </div>

        {/* Student columns */}
        {students.length === 0 ? (
          <div className="p-4 text-slate-500 text-sm">
            Add students in the Roster tab to start scheduling.
          </div>
        ) : (
          students.map((s) => (
            <div key={s.id} className="w-32 border-r">
              <div className="h-12 border-b bg-slate-800 text-white text-xs flex items-center justify-center font-semibold sticky top-0 z-10">
                {s.name}
              </div>
              <StudentColumn student={s} warningsByBlock={warningsByBlock} />
            </div>
          ))
        )}

        {/* Notes column */}
        {students.length > 0 && (
          <div>
            <div className="h-12 border-b bg-slate-800 text-white text-xs flex items-center justify-center font-semibold sticky top-0 z-10 w-56">
              Notes
            </div>
            <NotesColumn />
          </div>
        )}

        {/* Staff Lunch column (far right) */}
        {students.length > 0 && (
          <div className="w-32 border-r border-l">
            <div className="h-12 border-b bg-amber-700 text-white text-xs flex items-center justify-center font-semibold sticky top-0 z-10">
              Staff Lunch
            </div>
            <StaffLunchColumn warningsByBlock={warningsByBlock} />
          </div>
        )}
      </div>
    </main>
  );
}

// Keep this export so it's available if other code calls it; used elsewhere.
export { blockDurationMin };
