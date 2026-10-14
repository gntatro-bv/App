import { MORSE_SEED } from "./morseSeed";

/** [startMinutes, endMinutes) for a slot, from the printed time labels. */
export function slotRange(slot: number): [number, number] {
  const label = MORSE_SEED.slotTimes[slot] ?? "";
  const parts = label.split("-");
  const parse = (t: string): number => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
    if (!m) return 0;
    const h = Number(m[1]);
    // The school day runs 8:40 to 3:45, so anything before 8 is afternoon.
    return (h < 8 ? h + 12 : h) * 60 + Number(m[2]);
  };
  return [parse(parts[0] ?? ""), parse(parts[1] ?? "")];
}
