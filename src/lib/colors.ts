import type { ColorKey } from "../types";

export type ColorSet = {
  /** Solid fill for headers and chips. */
  solid: string;
  /** Soft fill for large panels. */
  soft: string;
  /** Border that reads against the soft fill. */
  border: string;
  /** Text colour on a soft fill. */
  ink: string;
  /** Swatch used in pickers. */
  dot: string;
};

/*
 * Class names are written out in full so Tailwind's scanner finds them.
 * Do not build these strings dynamically.
 */
export const COLORS: Record<ColorKey, ColorSet> = {
  red: {
    solid: "bg-red-600 text-white",
    soft: "bg-red-50",
    border: "border-red-300",
    ink: "text-red-900",
    dot: "bg-red-600",
  },
  orange: {
    solid: "bg-orange-600 text-white",
    soft: "bg-orange-50",
    border: "border-orange-300",
    ink: "text-orange-900",
    dot: "bg-orange-600",
  },
  amber: {
    solid: "bg-amber-500 text-white",
    soft: "bg-amber-50",
    border: "border-amber-300",
    ink: "text-amber-900",
    dot: "bg-amber-500",
  },
  green: {
    solid: "bg-green-600 text-white",
    soft: "bg-green-50",
    border: "border-green-300",
    ink: "text-green-900",
    dot: "bg-green-600",
  },
  teal: {
    solid: "bg-teal-600 text-white",
    soft: "bg-teal-50",
    border: "border-teal-300",
    ink: "text-teal-900",
    dot: "bg-teal-600",
  },
  sky: {
    solid: "bg-sky-600 text-white",
    soft: "bg-sky-50",
    border: "border-sky-300",
    ink: "text-sky-900",
    dot: "bg-sky-600",
  },
  blue: {
    solid: "bg-blue-600 text-white",
    soft: "bg-blue-50",
    border: "border-blue-300",
    ink: "text-blue-900",
    dot: "bg-blue-600",
  },
  purple: {
    solid: "bg-purple-600 text-white",
    soft: "bg-purple-50",
    border: "border-purple-300",
    ink: "text-purple-900",
    dot: "bg-purple-600",
  },
  pink: {
    solid: "bg-pink-600 text-white",
    soft: "bg-pink-50",
    border: "border-pink-300",
    ink: "text-pink-900",
    dot: "bg-pink-600",
  },
  slate: {
    solid: "bg-slate-700 text-white",
    soft: "bg-slate-100",
    border: "border-slate-300",
    ink: "text-slate-900",
    dot: "bg-slate-700",
  },
};

export const COLOR_KEYS: ColorKey[] = [
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "sky",
  "blue",
  "purple",
  "pink",
  "slate",
];

export function colorSet(key: ColorKey | undefined): ColorSet {
  return COLORS[key ?? "slate"];
}

/** Cycles through the palette so a new group or station never repeats too soon. */
export function nextColor(usedCount: number): ColorKey {
  return COLOR_KEYS[usedCount % COLOR_KEYS.length];
}
