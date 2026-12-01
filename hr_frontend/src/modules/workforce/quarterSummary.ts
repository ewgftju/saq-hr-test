import type { DateRange } from "./contracts";
import type { CaseTeam } from "./personnelAnalytics";

const starts = ["01-01", "04-01", "07-01", "10-01"];
const ends = ["03-31", "06-30", "09-30", "12-31"];
const names = ["I", "II", "III", "IV"];

export function quartersInRange(
  teams: CaseTeam[],
  range: DateRange,
  year: number,
) {
  const yearText = String(year).padStart(4, "0");
  const quarters = starts.map((start, index) => {
    const first = yearText + "-" + start;
    const last = yearText + "-" + ends[index];
    const from = range.from > first ? range.from : first;
    const to = range.to < last ? range.to : last;
    return {
      label: names[index] + " квартал",
      from,
      to,
      partial: from !== first || to !== last,
      events: 0,
      people: new Set<string>(),
      participations: 0,
    };
  });
  // CaseTeam has one entry per visible event and one person per unique assignment pair.
  for (const { record, people } of teams) {
    const day = record.closedOn;
    if (
      !day ||
      day.slice(0, 4) !== yearText ||
      day < range.from ||
      day > range.to
    )
      continue;
    const bucket = quarters[Math.floor((Number(day.slice(5, 7)) - 1) / 3)];
    if (!bucket || !people.length) continue;
    bucket.events++;
    for (const { auditor } of people) bucket.people.add(auditor.id);
    bucket.participations += people.length;
  }
  return quarters
    .filter((q) => q.from <= q.to)
    .map(({ people, ...q }) => ({ ...q, people: people.size }));
}
