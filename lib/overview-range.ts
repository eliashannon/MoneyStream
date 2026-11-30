export type OverviewRange = "month" | "previousMonth" | "quarter" | "year";

export const overviewRangeLabels: Record<OverviewRange, string> = {
  month: "This month",
  previousMonth: "Last month",
  quarter: "This quarter",
  year: "Year to date",
};

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateInMonth(year: number, month: number, day: number) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

export function getOverviewRange(preset: OverviewRange, now = new Date()) {
  const end = isoDate(now);
  if (preset === "previousMonth") {
    return {
      start: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      end: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (preset === "quarter") return { start: isoDate(new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)), end };
  if (preset === "year") return { start: `${now.getFullYear()}-01-01`, end };
  return { start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), end };
}

export function getOverviewComparisonRanges(preset: OverviewRange, now = new Date()) {
  const current = getOverviewRange(preset, now);
  let previousStart: Date;
  let previousEnd: Date;

  if (preset === "previousMonth") {
    previousStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    previousEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0);
  } else if (preset === "quarter") {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    previousStart = new Date(now.getFullYear(), quarterStartMonth - 3, 1);
    previousEnd = dateInMonth(now.getFullYear(), now.getMonth() - 3, now.getDate());
  } else if (preset === "year") {
    previousStart = new Date(now.getFullYear() - 1, 0, 1);
    previousEnd = dateInMonth(now.getFullYear() - 1, now.getMonth(), now.getDate());
  } else {
    previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    previousEnd = dateInMonth(now.getFullYear(), now.getMonth() - 1, now.getDate());
  }

  return {
    current,
    previous: { start: isoDate(previousStart), end: isoDate(previousEnd) },
  };
}
