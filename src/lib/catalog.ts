import type { FeelingKey, WeatherKey } from "../types";

export const FEELINGS: { key: FeelingKey; label: string; emoji: string }[] = [
  { key: "happy", label: "Happy", emoji: "😀" },
  { key: "calm", label: "Calm", emoji: "😌" },
  { key: "silly", label: "Silly", emoji: "🤪" },
  { key: "tired", label: "Tired", emoji: "🥱" },
  { key: "sad", label: "Sad", emoji: "😢" },
  { key: "mad", label: "Mad", emoji: "😠" },
  { key: "worried", label: "Worried", emoji: "😟" },
];

export const WEATHER: { key: WeatherKey; label: string; emoji: string }[] = [
  { key: "sunny", label: "Sunny", emoji: "☀️" },
  { key: "cloudy", label: "Cloudy", emoji: "☁️" },
  { key: "rainy", label: "Rainy", emoji: "🌧️" },
  { key: "stormy", label: "Stormy", emoji: "⛈️" },
  { key: "snowy", label: "Snowy", emoji: "❄️" },
  { key: "windy", label: "Windy", emoji: "💨" },
];

export function feeling(key: FeelingKey | undefined | null) {
  return FEELINGS.find((f) => f.key === key) ?? null;
}

export function weather(key: WeatherKey | undefined | null) {
  return WEATHER.find((w) => w.key === key) ?? null;
}

/** Emoji offered when building a station. */
export const STATION_EMOJI = [
  "📚", "✏️", "🔢", "🧩", "🎨", "🔬", "🖥️", "🎧",
  "🧱", "🗣️", "✂️", "🌱", "🎲", "🧠", "🖍️", "📝",
];
