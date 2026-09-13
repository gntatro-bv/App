import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AdultRules,
  Block,
  ColorKey,
  MeetingSectionKey,
  Person,
  Question,
  Schedule,
  SettingKind,
  Settings,
  Station,
  StudentPlan,
  SyncPayload,
  Weekday,
} from "../types";
import { uid } from "../lib/id";
import { nextColor } from "../lib/colors";
import { todayIso } from "../lib/date";
import {
  ALL_WEEKDAYS,
  defaultInRoom,
  emptySchedule,
  parseTime,
  toHHMM,
} from "../lib/schedule";
import { DEFAULT_SECTIONS, withSectionDefaults } from "../lib/meeting";
import { encryptJson, decryptJson } from "../lib/crypto";
import {
  PHOTO_PREFIX,
  STATE_FILE,
  findOrCreateGist,
  photoFileName,
  pullFiles,
  pushFiles,
  verifyToken,
} from "../lib/gist";
import { getPhoto } from "../lib/photos";
import { readSpedScheduler, type Imported } from "../lib/importScheduler";
import { usePhotoCache } from "./usePhotoCache";

const DEFAULT_QUESTION: Question = {
  prompt: "Question of the day",
  choices: [
    { id: "a", label: "Yes", emoji: "👍" },
    { id: "b", label: "No", emoji: "👎" },
  ],
};

const DEFAULT_SETTINGS: Settings = {
  schoolYearStart: todayIso(),
  autoAdvance: false,
  chimeEnabled: true,
  sections: DEFAULT_SECTIONS,
};

type State = {
  students: Person[];
  adults: Person[];
  stations: Station[];
  schedule: Schedule;
  question: Question;
  settings: Settings;

  syncToken: string | null;
  syncGistId: string | null;
  syncLogin: string | null;
  syncPassphrase: string | null;
  lastPushedAt: string | null;
  lastPulledAt: string | null;
  /** photoUpdatedAt of each photo as last pushed, so a push only sends changes. */
  pushedPhotoStamps: Record<string, string>;
};

type Actions = {
  addPerson: (kind: Person["kind"], name: string) => string;
  renamePerson: (id: string, name: string) => void;
  removePerson: (id: string) => void;
  setPersonPhoto: (id: string, dataUrl: string) => Promise<void>;
  clearPersonPhoto: (id: string) => Promise<void>;
  personById: (id: string | null) => Person | null;

  setStudentPlan: (id: string, plan: StudentPlan | undefined) => void;
  setAdultRules: (id: string, rules: AdultRules | undefined) => void;

  addStation: () => string;
  updateStation: (id: string, patch: Partial<Station>) => void;
  removeStation: (id: string) => void;
  setStationPhoto: (id: string, dataUrl: string) => Promise<void>;
  clearStationPhoto: (id: string) => Promise<void>;

  addBlock: () => string;
  toggleBlockStudent: (blockId: string, studentId: string) => void;
  toggleBlockLeader: (blockId: string, adultId: string) => void;
  addProvider: (name: string) => void;
  removeProvider: (name: string) => void;

  updateBlock: (id: string, patch: Partial<Block>) => void;
  removeBlock: (id: string) => void;
  copyDayToAllWeekdays: (weekday: Weekday) => void;


  setQuestion: (patch: Partial<Question>) => void;
  setSettings: (patch: Partial<Settings>) => void;
  toggleSection: (key: MeetingSectionKey) => void;

  connectSync: (token: string) => Promise<void>;
  setPassphrase: (passphrase: string) => void;
  disconnectSync: () => void;
  pushToCloud: () => Promise<void>;
  pullFromCloud: () => Promise<void>;

  /** One-time pull of an existing SpEd Scheduler save out of localStorage. */
  importFromSpedScheduler: () => { students: number; adults: number; blocks: number };
  applyImport: (imported: Imported) => void;
  seedExampleClass: () => void;
  resetAll: () => void;
};

export type ClassStore = State & Actions;

const initialState: State = {
  students: [],
  adults: [],
  stations: [],
  schedule: emptySchedule(),
  question: DEFAULT_QUESTION,
  settings: DEFAULT_SETTINGS,
  syncToken: null,
  syncGistId: null,
  syncLogin: null,
  syncPassphrase: null,
  lastPushedAt: null,
  lastPulledAt: null,
  pushedPhotoStamps: {},
};

function makePerson(kind: Person["kind"], name: string): Person {
  return { id: uid(), name, kind, photoId: null, photoUpdatedAt: null };
}

function buildPayload(s: State): SyncPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    students: s.students,
    adults: s.adults,
    stations: s.stations,
    schedule: s.schedule,
    question: s.question,
    settings: s.settings,
  };
}

export const useClassStore = create<ClassStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      addPerson: (kind, name) => {
        const person = makePerson(kind, name.trim() || "New name");
        if (kind === "student") {
          set({ students: [...get().students, person] });
        } else {
          set({ adults: [...get().adults, person] });
        }
        return person.id;
      },

      renamePerson: (id, name) => {
        const map = (list: Person[]) =>
          list.map((p) => (p.id === id ? { ...p, name } : p));
        set({ students: map(get().students), adults: map(get().adults) });
      },

      removePerson: (id) => {
        const { students, adults, stations, schedule } = get();
        void usePhotoCache.getState().remove(id);
        set({
          students: students.filter((p) => p.id !== id),
          adults: adults.filter((p) => p.id !== id),
          stations: stations.map((st) =>
            st.defaultLeaderId === id ? { ...st, defaultLeaderId: null } : st,
          ),
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) => ({
              ...b,
              studentIds: b.studentIds.filter((s) => s !== id),
              leaderIds: b.leaderIds.filter((l) => l !== id),
            })),
          },
        });
      },

      setPersonPhoto: async (id, dataUrl) => {
        await usePhotoCache.getState().save(id, dataUrl);
        const stamp = new Date().toISOString();
        const map = (list: Person[]) =>
          list.map((p) =>
            p.id === id ? { ...p, photoId: id, photoUpdatedAt: stamp } : p,
          );
        set({ students: map(get().students), adults: map(get().adults) });
      },

      clearPersonPhoto: async (id) => {
        await usePhotoCache.getState().remove(id);
        const map = (list: Person[]) =>
          list.map((p) =>
            p.id === id ? { ...p, photoId: null, photoUpdatedAt: null } : p,
          );
        set({ students: map(get().students), adults: map(get().adults) });
      },

      personById: (id) => {
        if (!id) return null;
        const { students, adults } = get();
        return (
          students.find((p) => p.id === id) ??
          adults.find((p) => p.id === id) ??
          null
        );
      },

      setStudentPlan: (id, plan) =>
        set({
          students: get().students.map((p) =>
            p.id === id ? { ...p, plan } : p,
          ),
        }),

      setAdultRules: (id, rules) =>
        set({
          adults: get().adults.map((p) => (p.id === id ? { ...p, rules } : p)),
        }),

      addStation: () => {
        const stations = get().stations;
        const station: Station = {
          id: uid(),
          name: `Station ${stations.length + 1}`,
          emoji: "📚",
          activity: "",
          colorKey: nextColor(stations.length),
          kind: "sped",
          inRoom: defaultInRoom("sped"),
          defaultLeaderId: null,
          photoId: null,
          photoUpdatedAt: null,
        };
        set({ stations: [...stations, station] });
        return station.id;
      },

      updateStation: (id, patch) =>
        set({
          stations: get().stations.map((s) => {
            if (s.id !== id) return s;
            const next = { ...s, ...patch };
            // Changing the kind moves the default side of the board with it,
            // unless the caller is setting inRoom in the same breath.
            if (patch.kind !== undefined && patch.inRoom === undefined) {
              next.inRoom = defaultInRoom(patch.kind as SettingKind);
            }
            return next;
          }),
        }),

      removeStation: (id) => {
        const { stations, schedule } = get();
        void usePhotoCache.getState().remove(id);
        set({
          stations: stations.filter((s) => s.id !== id),
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) =>
              b.stationId === id ? { ...b, stationId: null } : b,
            ),
          },
        });
      },

      setStationPhoto: async (id, dataUrl) => {
        await usePhotoCache.getState().save(id, dataUrl);
        set({
          stations: get().stations.map((s) =>
            s.id === id
              ? { ...s, photoId: id, photoUpdatedAt: new Date().toISOString() }
              : s,
          ),
        });
      },

      clearStationPhoto: async (id) => {
        await usePhotoCache.getState().remove(id);
        set({
          stations: get().stations.map((s) =>
            s.id === id ? { ...s, photoId: null, photoUpdatedAt: null } : s,
          ),
        });
      },

      /*
       * A new block lands right after the last one on the board, so building a
       * morning is "add, add, add" rather than typing times twice.
       */
      addBlock: () => {
        const { schedule, stations } = get();
        const ends = schedule.blocks
          .map((b) => parseTime(b.end))
          .filter((n) => !Number.isNaN(n));
        const start = ends.length > 0 ? Math.max(...ends) : parseTime("09:00");
        const station = stations[0] ?? null;

        const block: Block = {
          id: uid(),
          studentIds: [],
          stationId: station?.id ?? null,
          leaderIds: station?.defaultLeaderId ? [station.defaultLeaderId] : [],
          providerId: null,
          label: "",
          start: toHHMM(start),
          end: toHHMM(start + 30),
          weekdays: [...ALL_WEEKDAYS],
        };
        set({ schedule: { ...schedule, blocks: [...schedule.blocks, block] } });
        return block.id;
      },

      toggleBlockStudent: (blockId, studentId) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) => {
              if (b.id !== blockId) return b;
              const has = b.studentIds.includes(studentId);
              return {
                ...b,
                studentIds: has
                  ? b.studentIds.filter((id) => id !== studentId)
                  : [...b.studentIds, studentId],
              };
            }),
          },
        });
      },

      toggleBlockLeader: (blockId, adultId) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) => {
              if (b.id !== blockId) return b;
              const has = b.leaderIds.includes(adultId);
              return {
                ...b,
                leaderIds: has
                  ? b.leaderIds.filter((id) => id !== adultId)
                  : [...b.leaderIds, adultId],
              };
            }),
          },
        });
      },

      addProvider: (name) => {
        const schedule = get().schedule;
        const trimmed = name.trim();
        if (!trimmed || schedule.providers.includes(trimmed)) return;
        set({ schedule: { ...schedule, providers: [...schedule.providers, trimmed] } });
      },

      removeProvider: (name) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            providers: schedule.providers.filter((p) => p !== name),
            blocks: schedule.blocks.map((b) =>
              b.providerId === name ? { ...b, providerId: null } : b,
            ),
          },
        });
      },

      updateBlock: (id, patch) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) => {
              if (b.id !== id) return b;
              const next = { ...b, ...patch };
              // Following a place change, pick up its usual leader unless the
              // caller is setting leaders in the same breath.
              if (patch.stationId !== undefined && patch.leaderIds === undefined) {
                const station = get().stations.find((s) => s.id === patch.stationId);
                next.leaderIds = station?.defaultLeaderId
                  ? [station.defaultLeaderId]
                  : [];
              }
              return next;
            }),
          },
        });
      },

      removeBlock: (id) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            blocks: schedule.blocks.filter((b) => b.id !== id),
          },
        });
      },

      /** "Every day looks like Monday" in one tap. */
      copyDayToAllWeekdays: (weekday) => {
        const schedule = get().schedule;
        set({
          schedule: {
            ...schedule,
            blocks: schedule.blocks.map((b) =>
              b.weekdays.includes(weekday) ? { ...b, weekdays: [...ALL_WEEKDAYS] } : b,
            ),
          },
        });
      },

      setQuestion: (patch) => set({ question: { ...get().question, ...patch } }),

      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

      toggleSection: (key) => {
        const settings = get().settings;
        const sections = withSectionDefaults(settings.sections);
        set({
          settings: { ...settings, sections: { ...sections, [key]: !sections[key] } },
        });
      },

      connectSync: async (token) => {
        const login = await verifyToken(token);
        const gistId = await findOrCreateGist(token);
        set({ syncToken: token, syncGistId: gistId, syncLogin: login });
      },

      setPassphrase: (passphrase) => set({ syncPassphrase: passphrase }),

      disconnectSync: () =>
        set({
          syncToken: null,
          syncGistId: null,
          syncLogin: null,
          syncPassphrase: null,
          pushedPhotoStamps: {},
        }),

      pushToCloud: async () => {
        const s = get();
        if (!s.syncToken || !s.syncGistId)
          throw new Error("Connect a GitHub token first.");
        if (!s.syncPassphrase)
          throw new Error("Set a passphrase first — photos are never sent in the clear.");

        const files: Record<string, string | null> = {
          [STATE_FILE]: await encryptJson(s.syncPassphrase, buildPayload(s)),
        };

        const people = [...s.students, ...s.adults];
        const stamps: Record<string, string> = {};
        const cache = usePhotoCache.getState().photos;

        for (const person of people) {
          if (!person.photoId || !person.photoUpdatedAt) continue;
          stamps[person.id] = person.photoUpdatedAt;
          if (s.pushedPhotoStamps[person.id] === person.photoUpdatedAt) continue;
          const dataUrl = cache[person.photoId] ?? (await getPhoto(person.photoId));
          if (!dataUrl) continue;
          files[photoFileName(person.id)] = await encryptJson(
            s.syncPassphrase,
            dataUrl,
          );
        }

        // Anyone off the roster, or whose photo was cleared, loses their file.
        for (const id of Object.keys(s.pushedPhotoStamps)) {
          if (!stamps[id]) files[photoFileName(id)] = null;
        }

        await pushFiles(s.syncToken, s.syncGistId, files);
        set({ lastPushedAt: new Date().toISOString(), pushedPhotoStamps: stamps });
      },

      pullFromCloud: async () => {
        const s = get();
        if (!s.syncToken || !s.syncGistId)
          throw new Error("Connect a GitHub token first.");
        if (!s.syncPassphrase) throw new Error("Set your passphrase first.");

        const files = await pullFiles(s.syncToken, s.syncGistId);
        const stateText = files[STATE_FILE];
        if (!stateText || stateText.trim() === "{}")
          throw new Error("Nothing has been pushed to this gist yet.");

        const payload = await decryptJson<SyncPayload>(s.syncPassphrase, stateText);

        const cache = usePhotoCache.getState();
        const stamps: Record<string, string> = {};
        for (const [name, text] of Object.entries(files)) {
          if (!name.startsWith(PHOTO_PREFIX)) continue;
          const personId = name.slice(PHOTO_PREFIX.length, -".json".length);
          const dataUrl = await decryptJson<string>(s.syncPassphrase, text);
          await cache.save(personId, dataUrl);
        }
        for (const person of [...payload.students, ...payload.adults]) {
          if (person.photoUpdatedAt) stamps[person.id] = person.photoUpdatedAt;
        }

        set({
          students: payload.students ?? [],
          adults: payload.adults ?? [],
          stations: payload.stations ?? [],
          schedule: payload.schedule ?? emptySchedule(),
          question: payload.question ?? DEFAULT_QUESTION,
          settings: {
            ...DEFAULT_SETTINGS,
            ...(payload.settings ?? {}),
            sections: withSectionDefaults(payload.settings?.sections),
          },
          lastPulledAt: new Date().toISOString(),
          pushedPhotoStamps: stamps,
        });
      },

      applyImport: (imported) =>
        set({
          students: imported.students,
          adults: imported.adults,
          stations: imported.stations,
          schedule: imported.schedule,
        }),

      importFromSpedScheduler: () => {
        const imported = readSpedScheduler();
        if (!imported) throw new Error("No SpEd Scheduler data found in this browser.");
        set({
          students: imported.students,
          adults: imported.adults,
          stations: imported.stations,
          schedule: imported.schedule,
        });
        return {
          students: imported.students.length,
          adults: imported.adults.length,
          blocks: imported.schedule.blocks.length,
        };
      },

      seedExampleClass: () => {
        const firstNames = [
          "Ava", "Mateo", "Zoe", "Liam", "Nora", "Kai", "Iris", "Diego",
          "Maya", "Owen", "Ruby", "Amir", "Luna", "Ezra", "Sofia", "Jonah",
          "Cleo", "Theo", "Nina", "Rafa", "Wren", "Emmet",
        ];
        const students = firstNames.map((n) => {
          const person = makePerson("student", n);
          return {
            ...person,
            plan: {
              grade: "1",
              supportLevel: "small-group" as const,
              transitionThreshold: 4,
              iep: {
                genEdMinutesWeek: 600,
                spedMinutesWeek: 300,
                otMinutesWeek: 0,
                speechMinutesWeek: 0,
              },
            },
          };
        });
        const adults = ["Ms. Rivera", "Mr. Okafor", "Ms. Chen"].map((n) => ({
          ...makePerson("adult", n),
          rules: {
            shiftStart: "08:00",
            shiftEnd: "15:30",
            lunchLengthMin: 30,
            lunchWindowStart: "11:00",
            lunchWindowEnd: "13:30",
            maxConsecutiveMin: 180,
            maxDailyMin: 420,
            transitionThreshold: 6,
          },
        }));

        const station = (
          name: string,
          emoji: string,
          activity: string,
          colorKey: ColorKey,
          kind: SettingKind,
          defaultLeaderId: string | null,
        ): Station => ({
          id: uid(),
          name,
          emoji,
          activity,
          colorKey,
          kind,
          inRoom: defaultInRoom(kind),
          defaultLeaderId,
          photoId: null,
          photoUpdatedAt: null,
        });

        const stations: Station[] = [
          station("Small group", "📚", "Guided reading, level C", "sky", "sped", adults[0].id),
          station("Word work", "✏️", "Short-a picture sort", "amber", "sped", adults[1].id),
          station("Math bins", "🔢", "Counting to 20 with bears", "green", "sped", adults[2].id),
          station("Gen-Ed", "🏫", "Back in the classroom", "slate", "gen-ed", null),
          station("Lunch", "🍎", "Cafeteria", "orange", "lunch", null),
          station("Music", "🎵", "Specials, Room 4", "pink", "specials", null),
          station("Speech", "🗣️", "With the SLP", "purple", "speech", null),
          station("OT", "🤸", "OT room", "teal", "ot", null),
        ];
        const byName = (n: string) => stations.find((s) => s.name === n)!;

        const ids = students.map((s) => s.id);
        const block = (
          stationName: string,
          studentIds: string[],
          startMin: number,
          length: number,
          weekdays = [...ALL_WEEKDAYS],
          providerId: string | null = null,
        ): Block => {
          const st = byName(stationName);
          return {
            id: uid(),
            studentIds,
            stationId: st.id,
            leaderIds: st.defaultLeaderId ? [st.defaultLeaderId] : [],
            providerId,
            label: "",
            start: toHHMM(startMin),
            end: toHHMM(startMin + length),
            weekdays,
          };
        };

        /*
         * A morning where the groups genuinely diverge: two with me while one is
         * at lunch and another is at music, plus two children out at services.
         */
        const nine = parseTime("09:00");
        /*
         * A child at speech is not also in their INT-R block — being pulled out
         * means leaving, and having them in both places at once is exactly what
         * the double-booking check exists to catch.
         */
        const atSpeech = ids[4];
        const atOt = ids[9];
        const without = (group: string[], ...away: string[]) =>
          group.filter((id) => !away.includes(id));

        const blocks: Block[] = [
          // Tuesday and Thursday one child is at speech, so that group is a head short.
          block("Small group", without(ids.slice(0, 6), atSpeech), nine, 30, [2, 4]),
          block("Small group", ids.slice(0, 6), nine, 30, [1, 3, 5]),
          block("Word work", without(ids.slice(6, 12), atOt), nine, 30),
          block("Lunch", ids.slice(12, 17), nine, 40),
          block("Music", ids.slice(17, 22), nine, 45),
          block("Math bins", ids.slice(0, 6), nine + 30, 30),
          block("Gen-Ed", ids.slice(6, 12), nine + 30, 30),
          block("Small group", ids.slice(12, 17), nine + 40, 30),
          block("Word work", ids.slice(17, 22), nine + 45, 30),
          block("Speech", [atSpeech], nine, 30, [2, 4], "Mrs. Patel"),
          block("OT", [atOt], nine, 30, [...ALL_WEEKDAYS], "Mr. Diaz"),
        ];

        set({
          students,
          adults,
          stations,
          schedule: { blocks, providers: ["Mrs. Patel", "Mr. Diaz"] },
          question: {
            prompt: "Which snack should we have on Friday?",
            choices: [
              { id: "a", label: "Apples", emoji: "🍎" },
              { id: "b", label: "Pretzels", emoji: "🥨" },
              { id: "c", label: "Popcorn", emoji: "🍿" },
            ],
          },
        });
      },

      resetAll: () =>
        set({
          ...initialState,
          settings: { ...DEFAULT_SETTINGS, schoolYearStart: todayIso() },
        }),
    }),
    {
      name: "classroom-app",
      version: 1,
    },
  ),
);
