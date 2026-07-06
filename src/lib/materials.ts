import type { MaterialItem } from "../types";
import { uid } from "./defaults";

export function materialsToText(items: MaterialItem[]): string {
  return items.map((m) => m.text).join("\n");
}

/**
 * Convert textarea lines back into a checklist, preserving id/checked for
 * lines that still match a previous item. Empty lines are kept so the
 * textarea stays editable mid-typing; checklist UIs should filter them.
 */
export function textToMaterials(
  text: string,
  prev: MaterialItem[],
): MaterialItem[] {
  const pool = [...prev];
  return text.split("\n").map((line) => {
    const i = pool.findIndex((m) => m.text === line);
    if (i >= 0) return pool.splice(i, 1)[0];
    return { id: uid(), text: line, checked: false };
  });
}

export function materialItems(...texts: string[]): MaterialItem[] {
  return texts
    .filter((t) => t.trim() !== "")
    .map((t) => ({ id: uid(), text: t, checked: false }));
}
