import type { CalendarDayAnalysis } from "./calendarScoring";
import {
  calendarDateKey,
  googleCalendarWindow,
} from "./calendarImport";

export interface PersistedCalendarAnalysis {
  email: string;
  analysisDate: string;
  dailyLoadScore: number;
  intrinsicLoad: number;
  extraneousLoad: number;
  germaneLoad: number;
  perBlockTips: CalendarDayAnalysis["perBlockTips"];
  recommendations: string[];
  summary: string;
}

export function calendarAnalysisRange(
  eventDates: string[],
  referenceDate = new Date(),
  source: "google" | "ics" = "ics",
  timeZone = "UTC",
) {
  if (source === "google") {
    return googleCalendarWindow(referenceDate, timeZone).analysisRange;
  }
  if (eventDates.length) {
    const dates = [...eventDates].sort();
    return { startDate: dates[0]!, endDate: dates.at(-1)! };
  }

  const localToday = calendarDateKey(referenceDate, timeZone);
  const start = new Date(`${localToday}T00:00:00Z`);
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 13);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export function toPersistedCalendarAnalyses(
  email: string,
  days: CalendarDayAnalysis[],
): PersistedCalendarAnalysis[] {
  return days.map((day) => ({
    email,
    analysisDate: day.analysisDate,
    dailyLoadScore: day.dailyLoadScore,
    intrinsicLoad: day.intrinsicLoad,
    extraneousLoad: day.extraneousLoad,
    germaneLoad: day.germaneLoad,
    perBlockTips: day.perBlockTips,
    recommendations: day.recommendations,
    summary: day.summary,
  }));
}

export function toCalendarAnalysisPayload(row: {
  analysisDate: string;
  dailyLoadScore: number;
  intrinsicLoad: number;
  extraneousLoad: number;
  germaneLoad: number;
  perBlockTips: unknown;
  recommendations: unknown;
  summary: string | null;
}) {
  const perBlockTips = Array.isArray(row.perBlockTips) ? row.perBlockTips : [];
  const recommendations = Array.isArray(row.recommendations)
    ? row.recommendations.filter((value): value is string => typeof value === "string")
    : [];
  return {
    analysis_date: row.analysisDate,
    daily_load_score: row.dailyLoadScore,
    intrinsic_load: row.intrinsicLoad,
    extraneous_load: row.extraneousLoad,
    germane_load: row.germaneLoad,
    per_block_tips: perBlockTips,
    recommendations,
    summary: row.summary ?? "",
  };
}