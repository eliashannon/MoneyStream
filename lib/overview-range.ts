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
