// Generated from Morse_INTR_Schedule (2026-27) and SPED_IEP_Data_Tracker (Q1 2026).
// Do not edit by hand — regenerate from the source spreadsheets if they change.
import type { DayKey, MasterSchedule, ScheduleCell, Student } from "../types";

interface MorseSeed {
  slotTimes: string[];
  students: Omit<Student, "data">[];
  schedule: Record<DayKey, Record<string, (ScheduleCell | null)[]>>;
  scheduleNotes: Record<DayKey, Record<string, string>>;
  classInfo: string;
}

export const MORSE_SEED: MorseSeed = {
  "slotTimes": [
    "8:40-9:00",
    "9:00-9:15",
    "9:15-9:30",
    "9:30-9:45",
    "9:45-10:00",
    "10:00-10:15",
    "10:15-10:30",
    "10:30-10:45",
    "10:45-11:00",
    "11:00-11:15",
    "11:15-11:30",
    "11:30-11:45",
    "11:45-12:00",
    "12:00-12:15",
    "12:15-12:30",
    "12:30-12:45",
    "12:45-1:00",
    "1:00-1:15",
    "1:15-1:30",
    "1:30-1:45",
    "1:45-2:00",
    "2:00-2:15",
    "2:15-2:30",
    "2:30-2:45",
    "2:45-3:00",
    "3:00-3:15",
    "3:15-3:30",
    "3:30-3:45"
  ],
  "students": [
    {
      "id": "ahmed",
      "name": "Ahmed",
      "fullName": "Ahmed Ali",
      "targets": {
        "sped": 0,
        "genEd": 0,
        "speech": 0,
        "ot": 0,
        "pt": 0,
        "extra": 0
      },
      "goals": []
    },
    {
      "id": "aarush",
      "name": "Aarush",
      "fullName": "Aarush Ramabhotla",
      "targets": {
        "sped": 675,
        "genEd": 1330,
        "speech": 60,
        "ot": 60,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "aarush-g1",
          "label": "Rhyme Production",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aarush-g2",
          "label": "Onset Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aarush-g3",
          "label": "Final Phoneme Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aarush-g4",
          "label": "Executive Functioning",
          "type": "numeric",
          "max": 25
        }
      ]
    },
    {
      "id": "aiden",
      "name": "Aiden",
      "fullName": "Aiden Hoffman",
      "targets": {
        "sped": 910,
        "genEd": 1095,
        "speech": 60,
        "ot": 60,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "aiden-g1",
          "label": "Rhyme Identification",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aiden-g2",
          "label": "Onset Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aiden-g3",
          "label": "Compound Word Blending",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aiden-g4",
          "label": "Final Phoneme Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aiden-g5",
          "label": "CVC Word Spelling",
          "type": "percent",
          "max": 100
        },
        {
          "id": "aiden-g6",
          "label": "Subitizing",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "dylan",
      "name": "Dylan",
      "fullName": "Dylan Sharpe",
      "targets": {
        "sped": 700,
        "genEd": 705,
        "speech": 60,
        "ot": 60,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "dylan-g1",
          "label": "Executive Functioning",
          "type": "numeric",
          "max": 20
        },
        {
          "id": "dylan-g2",
          "label": "CVC Word Reading",
          "type": "percent",
          "max": 100
        },
        {
          "id": "dylan-g3",
          "label": "Rhyme Production",
          "type": "percent",
          "max": 100
        },
        {
          "id": "dylan-g4",
          "label": "Final Phoneme Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "dylan-g5",
          "label": "Onset-Rime Blending",
          "type": "percent",
          "max": 100
        },
        {
          "id": "dylan-g6",
          "label": "Syllable Substitution",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "maggie",
      "name": "Maggie",
      "fullName": "Maggie Flanagan",
      "targets": {
        "sped": 805,
        "genEd": 1200,
        "speech": 60,
        "ot": 60,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "maggie-g1",
          "label": "Final Phoneme Isolation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "maggie-g2",
          "label": "Onset-Rime Blending",
          "type": "percent",
          "max": 100
        },
        {
          "id": "maggie-g3",
          "label": "Onset-Rime Segmentation",
          "type": "percent",
          "max": 100
        },
        {
          "id": "maggie-g4",
          "label": "Word/Syllable Addition",
          "type": "percent",
          "max": 100
        },
        {
          "id": "maggie-g5",
          "label": "CVC Word Reading",
          "type": "percent",
          "max": 100
        },
        {
          "id": "maggie-g6",
          "label": "Number ID to 20",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "jabali",
      "name": "Jabali",
      "fullName": "Jabali Ouma",
      "targets": {
        "sped": 1230,
        "genEd": 825,
        "speech": 40,
        "ot": 30,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "jabali-g1",
          "label": "Read Aloud Main Idea",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "wyatt",
      "name": "Wyatt",
      "fullName": "Wyatt Ragsdale",
      "targets": {
        "sped": 1240,
        "genEd": 825,
        "speech": 30,
        "ot": 30,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "wyatt-g1",
          "label": "Recognize New Object",
          "type": "percent",
          "max": 100
        },
        {
          "id": "wyatt-g2",
          "label": "Recognize Different Object",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "will",
      "name": "Will",
      "fullName": "William Ragsdale",
      "targets": {
        "sped": 1240,
        "genEd": 825,
        "speech": 30,
        "ot": 30,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "will-g1",
          "label": "Recognize Familiar",
          "type": "percent",
          "max": 100
        },
        {
          "id": "will-g2",
          "label": "Recognize Separate or Whole",
          "type": "percent",
          "max": 100
        }
      ]
    },
    {
      "id": "muhammad",
      "name": "Muhammad",
      "fullName": "Muhammad Ali",
      "targets": {
        "sped": 995,
        "genEd": 950,
        "speech": 30,
        "ot": 0,
        "pt": 0,
        "extra": 0
      },
      "goals": [
        {
          "id": "muhammad-g1",
          "label": "Final Phoneme Deletion",
          "type": "percent",
          "max": 100
        },
        {
          "id": "muhammad-g2",
          "label": "Medial Phoneme Substitution",
          "type": "percent",
          "max": 100
        },
        {
          "id": "muhammad-g3",
          "label": "2nd Phoneme Deletion",
          "type": "percent",
          "max": 100
        },
        {
          "id": "muhammad-g4",
          "label": "2nd Phoneme Substitution",
          "type": "percent",
          "max": 100
        },
        {
          "id": "muhammad-g5",
          "label": "Compare 2 Digit Numbers",
          "type": "percent",
          "max": 100
        },
        {
          "id": "muhammad-g6",
          "label": "2 Digit Add. w/ Regrouping",
          "type": "percent",
          "max": 100
        }
      ]
    }
  ],
  "schedule": {
    "mon": {
      "ahmed": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Heggerty",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aarush": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Break",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aiden": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "dylan": [
        {
          "activity": "Arrival",
          "service": ""
        },
        {
          "activity": "Morning Meeting",
          "service": ""
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": ""
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "maggie": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "jabali": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Activity Chair",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "wyatt": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "will": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Gait Train./Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "muhammad": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ]
    },
    "tue": {
      "ahmed": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Heggerty",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aarush": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Break",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aiden": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "dylan": [
        {
          "activity": "Arrival",
          "service": ""
        },
        {
          "activity": "Morning Meeting",
          "service": ""
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": ""
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "maggie": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "jabali": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Activity Chair",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "wyatt": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "will": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Gait Train./Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "muhammad": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ]
    },
    "wed": {
      "ahmed": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Heggerty",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aarush": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Break",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aiden": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "dylan": [
        {
          "activity": "Arrival",
          "service": ""
        },
        {
          "activity": "Morning Meeting",
          "service": ""
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": ""
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "maggie": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "jabali": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Activity Chair",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "wyatt": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "will": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Gait Train./Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "muhammad": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ]
    },
    "thu": {
      "ahmed": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Heggerty",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aarush": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Break",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aiden": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "dylan": [
        {
          "activity": "Arrival",
          "service": ""
        },
        {
          "activity": "Morning Meeting",
          "service": ""
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": ""
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "maggie": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "jabali": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Activity Chair",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "wyatt": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "will": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Gait Train./Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "muhammad": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ]
    },
    "fri": {
      "ahmed": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "WIN",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Heggerty",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Centers",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aarush": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "95%",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Break",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Math Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "aiden": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Social Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "IEP Bins",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "dylan": [
        {
          "activity": "Arrival",
          "service": ""
        },
        {
          "activity": "Morning Meeting",
          "service": ""
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Science/SS (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "Specials",
          "service": ""
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "95% (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "ELA (Resource)",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": ""
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "maggie": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "iReady/Lexia",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "jabali": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Activity Chair",
          "service": "sped"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "wyatt": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "Stander",
          "service": "sped"
        },
        {
          "activity": "RR/Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "will": [
        {
          "activity": "Arrival/RR/Act. Chair",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "RR/Gait Train./Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "Shared Reading",
          "service": "sped"
        },
        {
          "activity": "RR/IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Lunch",
          "service": "genEd"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Writing Group",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Gait Trainer/Floor",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ],
      "muhammad": [
        {
          "activity": "Arrival",
          "service": "genEd"
        },
        {
          "activity": "Morning Meeting",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Specials",
          "service": "genEd"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Math",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Reading",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "ELA",
          "service": "genEd"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "IEP Work",
          "service": "sped"
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Lunch",
          "service": ""
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Reading Comp",
          "service": "sped"
        },
        {
          "activity": "Recess",
          "service": ""
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "Science/SS",
          "service": "genEd"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "5th Grade Jobs",
          "service": "sped"
        },
        {
          "activity": "Closure",
          "service": "genEd"
        },
        {
          "activity": "Dismissal",
          "service": ""
        }
      ]
    }
  },
  "scheduleNotes": {
    "mon": {
      "11": "Part Time Para's Switch - No One Here",
      "14": "Lunch / Lunch",
      "16": "Lunch"
    },
    "tue": {
      "11": "Part Time Para's Switch - No One Here",
      "14": "Lunch / Lunch",
      "16": "Lunch"
    },
    "wed": {
      "11": "Part Time Para's Switch - No One Here",
      "14": "Lunch / Lunch",
      "16": "Lunch"
    },
    "thu": {
      "11": "Part Time Para's Switch - No One Here",
      "14": "Lunch / Lunch",
      "16": "Lunch"
    },
    "fri": {
      "11": "Part Time Para's Switch - No One Here",
      "14": "Lunch / Lunch",
      "16": "Lunch"
    }
  },
  "classInfo": "STAFF: Tatro, Carol, Airi, Dany, Ellie (8:15-11:15), Stephanie (11:45 - 4:00), RSPs\n\nBus 312: Dylan\nBus 318: JJ\nBus 222: Aarush (AM)\nBus 341: Will, Wyatt\nBus 342: Maggie, Aiden, Aarush (PM)\nBlue Stem Walker: Muhammad\nJJ's Water/Food: Am - 120 mL Water, 12:00 - 240 mL Food, PM - 120 mL Water\nOpen Gym Times: A Day\n8:55-9:55; 12:30-1:00; 3:00-3:30, B Day\n10:55-11:55; PE 1:30-2:00; , C Day\n1:00-1:30; 2:30-3:00, D Day\n9:55-10:55; 2:00-2:30; "
};

export function seedMasterSchedule(): MasterSchedule {
  const raw = JSON.parse(
    JSON.stringify(MORSE_SEED.schedule),
  ) as MasterSchedule;
  // The seed grids predate the 8:40–3:45 day (30 slots from 8:30–4:00);
  // drop the 8:30 and 3:45 rows to fit the 28-slot student day.
  for (const day of Object.values(raw)) {
    for (const id of Object.keys(day)) {
      if (day[id].length > 28) day[id] = day[id].slice(1, 29);
    }
  }
  return raw;
}

export function seedStudents(): Student[] {
  const students = JSON.parse(JSON.stringify(MORSE_SEED.students)) as Omit<
    Student,
    "data"
  >[];
  return students.map((s) => ({ ...s, data: {} }));
}
