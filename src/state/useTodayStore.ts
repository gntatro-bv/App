import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Attendance, FeelingKey, WeatherKey } from "../types";
import { todayIso } from "../lib/date";
import { type TimerState, idleTimer } from "../lib/timer";

/*
 * Everything here is today-only and never syncs. Attendance, feelings and answers
 * are about specific children on a specific morning; they stay on the board's own
 * device and are wiped when the date rolls over.
 */

type Daily = {
  date: string;
  present: Record<string, Attendance>;
  feelings: Record<string, FeelingKey>;
  answers: Record<string, string>;
  weather: WeatherKey | null;
  staffOut: Record<string, boolean>;
  roundIndex: number;
  timer: TimerState;
};

type Actions = {
  ensureToday: () => void;
  setAttendance: (studentId: string, value: Attendance | null) => void;
  setFeeling: (studentId: string, value: FeelingKey | null) => void;
  setAnswer: (studentId: string, choiceId: string | null) => void;
  setWeather: (value: WeatherKey | null) => void;
  toggleStaffOut: (adultId: string) => void;
  setRoundIndex: (index: number) => void;
  setTimer: (timer: TimerState) => void;
  clearDay: () => void;
};

export type TodayStore = Daily & Actions;

function freshDay(roundMinutes = 15): Daily {
  return {
    date: todayIso(),
    present: {},
    feelings: {},
    answers: {},
    weather: null,
    staffOut: {},
    roundIndex: 0,
    timer: idleTimer(roundMinutes * 60_000),
  };
}

export const useTodayStore = create<TodayStore>()(
  persist(
    (set, get) => ({
      ...freshDay(),

      ensureToday: () => {
        if (get().date !== todayIso()) set({ ...freshDay() });
      },

      setAttendance: (studentId, value) => {
        const present = { ...get().present };
        if (value === null) delete present[studentId];
        else present[studentId] = value;
        set({ present });
      },

      setFeeling: (studentId, value) => {
        const feelings = { ...get().feelings };
        if (value === null) delete feelings[studentId];
        else feelings[studentId] = value;
        set({ feelings });
      },

      setAnswer: (studentId, choiceId) => {
        const answers = { ...get().answers };
        if (choiceId === null) delete answers[studentId];
        else answers[studentId] = choiceId;
        set({ answers });
      },

      setWeather: (value) => set({ weather: value }),

      toggleStaffOut: (adultId) => {
        const staffOut = { ...get().staffOut };
        if (staffOut[adultId]) delete staffOut[adultId];
        else staffOut[adultId] = true;
        set({ staffOut });
      },

      setRoundIndex: (index) => set({ roundIndex: Math.max(0, index) }),

      setTimer: (timer) => set({ timer }),

      clearDay: () => set({ ...freshDay() }),
    }),
    {
      name: "classroom-today",
      version: 1,
    },
  ),
);
