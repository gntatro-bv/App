import { useEffect, useState } from "react";
import { PlanList } from "./components/PlanList";
import { WeeklyGrid } from "./components/WeeklyGrid";
import { DailyView } from "./components/DailyView";
import { ParaView } from "./components/ParaView";
import { PrintView } from "./components/PrintView";
import { PrepList } from "./components/PrepList";
import { ScheduleView } from "./components/ScheduleView";
import { ScheduleCheck } from "./components/ScheduleCheck";
import { ClassroomPage, RotationsPage } from "./components/ClassroomScreens";
import { SharedClassroom } from "./components/SharedClassroom";
import { LiteracyView } from "./components/LiteracyView";
import { AssessmentReport } from "./components/AssessmentReport";
import { RubricsView } from "./components/RubricsView";
import { RubricForm } from "./components/RubricForm";
import { StudentsView } from "./components/StudentsView";
import { SubPrint } from "./components/SubPrint";
import { YearHub } from "./components/YearHub";
import { CalendarSetup } from "./components/CalendarSetup";
import { CourseView } from "./components/CourseView";
import { LessonEditor } from "./components/LessonEditor";
import { TemplatesView } from "./components/TemplatesView";
import { SearchView } from "./components/SearchView";
import { YearExport } from "./components/YearExport";
import { MonthView } from "./components/MonthView";
import { DataDashboard } from "./components/DataDashboard";
import { ParaEntry } from "./components/ParaEntry";
import { ScheduleBoard } from "./components/ScheduleBoard";
import { TeacherGate } from "./components/TeacherLock";
import { BreakLog } from "./components/BreakLog";
import { AllReports, ParentReport } from "./components/ParentReport";
import { DistrictReport } from "./components/DistrictReport";
import { SchedulePrint } from "./components/SchedulePrint";
import { DayPrint } from "./components/DayPrint";
import { SettingsView } from "./components/SettingsView";
import { useAutoSync } from "./lib/useAutoSync";
import { useAppTheme } from "./lib/useAppTheme";

import { StudentWeek } from "./components/StudentWeek";
import { DEMO, resetDemo } from "./lib/demo";

function getRoute(): string {
  return window.location.hash.replace(/^#/, "") || "/";
}

/**
 * Standing reminder that nothing on screen is real, plus one-tap hops
 * between the two demo surfaces. Never rendered outside demo mode.
 */
function DemoBanner() {
  const onPara = window.location.hash.startsWith("#/para-entry");
  const go = (hash: string) => {
    window.location.href = `${window.location.pathname}?demo=1${hash}`;
    window.location.reload();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 bg-amber-400 px-3 py-1.5 text-xs font-medium text-amber-950 no-print">
      <span className="font-bold">DEMO</span>
      <span>Invented students and staff — no real data here.</span>
      <div className="ml-auto flex gap-1.5">
        <button
          onClick={() => go(onPara ? "#/" : "#/para-entry")}
          className="rounded bg-white/70 px-2 py-0.5 hover:bg-white"
        >
          {onPara ? "Teacher view" : "Para view"}
        </button>
        <button
          onClick={() => {
            resetDemo();
            window.location.reload();
          }}
          title="Put the demo classroom back the way it started"
          className="rounded bg-white/70 px-2 py-0.5 hover:bg-white"
        >
          ↺ Reset demo
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(getRoute());

  // Pull para scores automatically while the app is open (teacher device).
  useAutoSync();
  // Apply the chosen background color/photo to the whole app.
  useAppTheme();

  useEffect(() => {
    const onChange = () => setRoute(getRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const planMatch = route.match(/^\/plan\/([^/]+)$/);
  const dayMatch = route.match(/^\/day\/([^/]+)$/);
  const paraMatch = route.match(/^\/para\/([^/]+)$/);
  const printMatch = route.match(/^\/print\/([^/]+)$/);
  const prepMatch = route.match(/^\/prep\/([^/]+)$/);
  const subMatch = route.match(/^\/sub\/([^/]+)$/);
  const courseMatch = route.match(/^\/course\/([^/]+)$/);
  const lessonMatch = route.match(/^\/lesson\/([^/]+)\/([^/]+)$/);

  const screen = renderRoute();
  // The para page and the schedule board open from a link on someone
  // else's phone, and the demo is meant to be handed round — none of
  // those sit behind the teacher's passcode.
  const shared =
    DEMO ||
    route.startsWith("/para-entry") ||
    route.startsWith("/board") ||
    // A rubric goes to a colleague who is not in this app at all. The
    // round's own code is its gate — "/rubrics" (the teacher's list of
    // them) is NOT this route and stays behind the passcode.
    route.startsWith("/rubric?") ||
    route === "/rubric" ||
    // The classroom screen has a passcode of its own, which is a
    // stronger gate than the teacher's — it also decrypts the faces.
    route.startsWith("/room");
  return DEMO ? (
    <>
      <DemoBanner />
      {screen}
    </>
  ) : shared ? (
    screen
  ) : (
    <TeacherGate>{screen}</TeacherGate>
  );

  function renderRoute() {
  if (planMatch) return <WeeklyGrid planId={planMatch[1]} />;
  if (dayMatch) return <DailyView planId={dayMatch[1]} />;
  if (paraMatch) return <ParaView planId={paraMatch[1]} />;
  if (printMatch) return <PrintView planId={printMatch[1]} />;
  if (prepMatch) return <PrepList planId={prepMatch[1]} />;
  if (subMatch) return <SubPrint planId={subMatch[1]} />;
  if (courseMatch) return <CourseView courseId={courseMatch[1]} />;
  if (lessonMatch)
    return <LessonEditor courseId={lessonMatch[1]} lessonId={lessonMatch[2]} />;
  if (route === "/schedule") return <ScheduleView />;
  if (route === "/schedule/check") return <ScheduleCheck />;
  if (route.startsWith("/literacy")) return <LiteracyView />;
  if (route === "/classroom") return <ClassroomPage />;
  if (route === "/rotations") return <RotationsPage />;
  if (route === "/students") return <StudentsView />;
  const weekMatch = route.match(/^\/student-week(?:\/([^/]+))?$/);
  if (weekMatch) return <StudentWeek studentId={weekMatch[1]} />;
  if (route === "/year") return <YearHub />;
  if (route === "/year/month") return <MonthView />;
  if (route === "/year/calendar") return <CalendarSetup />;
  if (route === "/year/export") return <YearExport />;
  if (route === "/templates") return <TemplatesView />;
  if (route === "/search") return <SearchView />;
  if (route === "/data") return <DataDashboard />;
  if (route === "/district-report") return <DistrictReport />;
  if (route === "/assessed") return <AssessmentReport />;
  if (route === "/rubrics") return <RubricsView />;
  if (route === "/settings") return <SettingsView />;
  if (route.startsWith("/rubric")) return <RubricForm />;
  if (route.startsWith("/para-entry")) return <ParaEntry />;
  if (route.startsWith("/board")) return <ScheduleBoard />;
  if (route.startsWith("/room-view"))
    return <SharedClassroom viewOnly />;
  if (route.startsWith("/room")) return <SharedClassroom />;
  if (route === "/breaks") return <BreakLog />;
  if (route === "/reports") return <AllReports />;
  const reportMatch = route.match(/^\/report\/([^/]+)$/);
  if (reportMatch) return <ParentReport studentId={reportMatch[1]} />;
  const schedPrintMatch = route.match(/^\/schedule\/print(?:\/(\d{4}-\d{2}-\d{2}))?$/);
  if (schedPrintMatch) return <SchedulePrint date={schedPrintMatch[1]} />;
  const dayPrintMatch = route.match(/^\/day-print\/([^/]+)\/(mon|tue|wed|thu|fri)$/);
  if (dayPrintMatch)
    return <DayPrint planId={dayPrintMatch[1]} day={dayPrintMatch[2] as never} />;
  return <PlanList />;
  }
}
