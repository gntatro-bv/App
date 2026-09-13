import { WEATHER } from "../../lib/catalog";
import { dayName, dayOfMonth, monthName, todayIso, weekdaysBetween } from "../../lib/date";
import { useClassStore } from "../../state/useClassStore";
import { useTodayStore } from "../../state/useTodayStore";

export function CalendarWeather() {
  const schoolYearStart = useClassStore((s) => s.settings.schoolYearStart);
  const showWeather = useClassStore((s) => s.settings.sections.weather);
  const toggleSection = useClassStore((s) => s.toggleSection);
  const weather = useTodayStore((s) => s.weather);
  const setWeather = useTodayStore((s) => s.setWeather);

  const today = todayIso();
  const schoolDay = weekdaysBetween(schoolYearStart, today);

  return (
    <section className="card-surface flex flex-wrap items-center gap-6 p-6">
      <div className="min-w-[16rem]">
        <div className="text-board-lg font-bold">{dayName(today)}</div>
        <div className="text-board text-slate-600">
          {monthName(today)} {dayOfMonth(today)}
          {schoolDay > 0 && <> · school day {schoolDay}</>}
        </div>
      </div>

      <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
        {!showWeather && (
          <button
            onClick={() => toggleSection("weather")}
            className="rounded-2xl px-4 py-2 font-medium text-slate-400 underline"
          >
            Add weather
          </button>
        )}
        {showWeather &&
          WEATHER.map((w) => (
          <button
            key={w.key}
            onClick={() => setWeather(weather === w.key ? null : w.key)}
            aria-pressed={weather === w.key}
            className={`touch-target flex flex-col items-center justify-center gap-1 rounded-2xl px-5 py-3 transition active:scale-[0.97] ${
              weather === w.key
                ? "bg-sky-100 ring-4 ring-sky-500"
                : "bg-slate-100"
            }`}
          >
            <span className="text-4xl" aria-hidden>
              {w.emoji}
            </span>
            <span className="text-sm font-medium text-slate-700">{w.label}</span>
            </button>
          ))}
      </div>
    </section>
  );
}
