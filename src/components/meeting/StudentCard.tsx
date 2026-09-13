import type { Attendance, FeelingKey, Person } from "../../types";
import { PersonAvatar } from "../PersonAvatar";
import { feeling as feelingOf } from "../../lib/catalog";

type Props = {
  student: Person;
  attendance: Attendance | undefined;
  feeling: FeelingKey | undefined;
  showFeeling: boolean;
  onOpen: () => void;
};

export function StudentCard({
  student,
  attendance,
  feeling,
  showFeeling,
  onOpen,
}: Props) {
  const here = attendance === "here";
  const absent = attendance === "absent";
  const mood = showFeeling ? feelingOf(feeling) : null;

  const tone = here
    ? "bg-white border-green-500"
    : absent
      ? "bg-slate-200 border-slate-300"
      : "bg-white border-slate-200 border-dashed";

  return (
    <button
      onClick={onOpen}
      aria-label={`${student.name}${here ? ", here" : absent ? ", absent" : ", not marked"}`}
      className={`${tone} touch-target relative flex flex-col items-center justify-center gap-3 rounded-3xl border-4 p-4 shadow-sm transition active:scale-[0.97]`}
    >
      <PersonAvatar person={student} size="lg" muted={!here} />
      <span
        className={`text-center text-board font-bold leading-tight ${
          absent ? "text-slate-400" : "text-slate-900"
        }`}
      >
        {student.name}
      </span>

      {here && (
        <span
          className="absolute -right-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-green-600 text-3xl text-white shadow"
          aria-hidden
        >
          ✓
        </span>
      )}
      {absent && (
        <span
          className="absolute -right-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-slate-500 text-3xl text-white shadow"
          aria-hidden
        >
          –
        </span>
      )}
      {here && mood && (
        <span
          className="absolute -left-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-3xl shadow"
          title={mood.label}
        >
          {mood.emoji}
        </span>
      )}
    </button>
  );
}
