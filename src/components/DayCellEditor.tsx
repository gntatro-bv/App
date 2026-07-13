import type { DayCell } from "../types";

interface Props {
  value: DayCell;
  onChange: (patch: Partial<DayCell>) => void;
}

export function DayCellEditor({ value, onChange }: Props) {
  return (
    <div className="relative h-full min-h-[48px]">
      <textarea
        value={value.text}
        onChange={(e) => onChange({ text: e.target.value })}
        className="h-full w-full resize-none bg-transparent p-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
        rows={2}
      />
      {value.completed && (
        <span
          title="Marked done"
          className="absolute bottom-0.5 right-0.5 rounded bg-green-600 px-1 text-[10px] font-bold leading-tight text-white"
        >
          ✓
        </span>
      )}
    </div>
  );
}
