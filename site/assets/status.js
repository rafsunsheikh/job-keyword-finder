// What kind of data the page is showing, and the plain-language notice for it.
// Kept free of DOM code so the tests can run it in Node.

export const STALE_AFTER_DAYS = 2;

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" }) : "";

// index: the parsed data/index.json (or null). now: a Date.
// Returns { kind: "empty" | "sample" | "stale" | "fresh", date, notice }.
export function dataStatus(index, now = new Date()) {
  if (!index || !Array.isArray(index.keywords) || index.keywords.length === 0) {
    return { kind: "empty", date: "", notice: "" };
  }
  const date = fmtDate(index.generatedAt);
  if (index.mock) {
    return {
      kind: "sample",
      date,
      notice: `Sample data, built ${date}. These are made-up example job ads that show how the page works. Real figures from Adzuna appear after the first daily refresh.`,
    };
  }
  const ageDays = (now - Date.parse(index.generatedAt)) / 86_400_000;
  if (ageDays > STALE_AFTER_DAYS) {
    return {
      kind: "stale",
      date,
      notice: `Snapshot from ${date}. The daily refresh has not updated it since then, so the figures may be out of date.`,
    };
  }
  return { kind: "fresh", date, notice: "" };
}
