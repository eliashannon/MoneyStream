export type OverviewRange = "week" | "month" | "last3Months" | "last6Months" | "year" | "ytd" | "allTime";
export type OverviewRangeBounds = { start: string; end: string };

export const overviewRangeLabels: Record<OverviewRange, string> = {
  week: "This Week",
  month: "This Month",
  last3Months: "Last 3 Months",
  last6Months: "Last 6 Months",
  year: "This Year",
  ytd: "YTD",
  allTime: "All Time Report",
};

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseIsoDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date: Date, count: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}

function dateInMonth(year: number, month: number, day: number) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

export function getOverviewRange(preset: OverviewRange, now = new Date(), historyBounds?: OverviewRangeBounds) {
  const today = isoDate(now);
  if (preset === "week") {
    const daysSinceMonday = (now.getDay() + 6) % 7;
    return { start: isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday)), end: today };
  }
  if (preset === "month") return { start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), end: today };
  if (preset === "last3Months") return { start: isoDate(dateInMonth(now.getFullYear(), now.getMonth() - 3, now.getDate())), end: today };
  if (preset === "last6Months") return { start: isoDate(dateInMonth(now.getFullYear(), now.getMonth() - 6, now.getDate())), end: today };
  if (preset === "year") return { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` };
  if (preset === "ytd") return { start: `${now.getFullYear()}-01-01`, end: today };
  return { start: historyBounds?.start ?? today, end: historyBounds?.end ?? today };
}

export function getOverviewComparisonRanges(preset: OverviewRange, now = new Date(), historyBounds?: OverviewRangeBounds) {
  const current = getOverviewRange(preset, now, historyBounds);
  let previousStart: Date;
  let previousEnd: Date;

  if (preset === "week") {
    previousStart = addDays(parseIsoDate(current.start), -7);
    previousEnd = addDays(parseIsoDate(current.end), -7);
  } else if (preset === "month") {
    previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    previousEnd = dateInMonth(now.getFullYear(), now.getMonth() - 1, now.getDate());
  } else if (preset === "last3Months" || preset === "last6Months") {
    const currentStart = parseIsoDate(current.start);
    previousEnd = addDays(currentStart, -1);
    const duration = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate())) / 86_400_000) + 1;
    previousStart = addDays(previousEnd, 1 - duration);
  } else if (preset === "year") {
    previousStart = new Date(now.getFullYear() - 1, 0, 1);
    previousEnd = new Date(now.getFullYear() - 1, 11, 31);
  } else if (preset === "ytd") {
    previousStart = new Date(now.getFullYear() - 1, 0, 1);
    previousEnd = dateInMonth(now.getFullYear() - 1, now.getMonth(), now.getDate());
  } else {
    const dayBeforeHistory = addDays(parseIsoDate(current.start), -1);
    previousStart = dayBeforeHistory;
    previousEnd = dayBeforeHistory;
  }

  return {
    current,
    previous: { start: isoDate(previousStart), end: isoDate(previousEnd) },
  };
}
