import { useEffect, useState } from "react";
import { PlanList } from "./components/PlanList";
import { WeeklyGrid } from "./components/WeeklyGrid";
import { DailyView } from "./components/DailyView";
import { ParaView } from "./components/ParaView";
import { PrintView } from "./components/PrintView";
import { PrepList } from "./components/PrepList";
import { ScheduleView } from "./components/ScheduleView";
import { StudentsView } from "./components/StudentsView";
import { SubPrint } from "./components/SubPrint";

function getRoute(): string {
  return window.location.hash.replace(/^#/, "") || "/";
}

export default function App() {
  const [route, setRoute] = useState(getRoute());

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

  if (planMatch) return <WeeklyGrid planId={planMatch[1]} />;
  if (dayMatch) return <DailyView planId={dayMatch[1]} />;
  if (paraMatch) return <ParaView planId={paraMatch[1]} />;
  if (printMatch) return <PrintView planId={printMatch[1]} />;
  if (prepMatch) return <PrepList planId={prepMatch[1]} />;
  if (subMatch) return <SubPrint planId={subMatch[1]} />;
  if (route === "/schedule") return <ScheduleView />;
  if (route === "/students") return <StudentsView />;
  return <PlanList />;
}
