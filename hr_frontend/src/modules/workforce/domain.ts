import type {
  CaseRecord,
  DateRange,
  Duty,
  DutyRow,
  Evidence,
  Metric,
  WorkforceData,
} from "./contracts";

const almaty = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Almaty",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** A civil date, independent of the browser's timezone. */
export function today(): string {
  const parts = Object.fromEntries(
    almaty.formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function isDay(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === iso
  );
}

export function offsetDay(iso: string, n: number): string {
  if (!isDay(iso) || !Number.isInteger(n))
    throw new RangeError("Некорректная дата или смещение");
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

export function formatDay(iso: string): string {
  return isDay(iso)
    ? `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
    : "—";
}

export function validRange(range: DateRange): boolean {
  return isDay(range.from) && isDay(range.to) && range.from <= range.to;
}

/** Planned dates for display. A recorded personal end is authoritative for that assignment. */
export function assignmentSpan(record: CaseRecord, duty: Duty): DateRange {
  return {
    from: duty.from && duty.from > record.start ? duty.from : record.start,
    to: duty.to ?? record.end,
  };
}

/** The case is still open after its plan, and no separate end of this duty was recorded. */
export function overdueOpen(
  record: CaseRecord,
  duty: Duty,
  asOf: string,
): boolean {
  return (
    record.status === "active" && record.end < asOf && duty.to === undefined
  );
}

function personRows(data: WorkforceData, id: string): DutyRow[] {
  const seen = new Set<string>();
  const rows: DutyRow[] = [];
  for (const record of data.cases) {
    for (const duty of record.duties) {
      if (duty.auditorId !== id) continue;
      const key = JSON.stringify([
        record.module,
        record.id,
        duty.role,
        duty.objectId,
        duty.from,
        duty.to,
      ]);
      if (!seen.has(key)) {
        seen.add(key);
        rows.push({ record, duty });
      }
    }
  }
  return rows;
}

function byStart(a: DutyRow, b: DutyRow): number {
  return (
    assignmentSpan(a.record, a.duty).from.localeCompare(
      assignmentSpan(b.record, b.duty).from,
    ) || a.record.number.localeCompare(b.record.number)
  );
}

/** The caller supplies a validated snapshot date. A missed case deadline does not close an open assignment. */
export function isCurrentDuty(
  { record, duty }: DutyRow,
  asOf: string,
): boolean {
  const { from } = assignmentSpan(record, duty);
  return (
    record.status === "active" && from <= asOf && (!duty.to || duty.to >= asOf)
  );
}

export function currentDuties(
  data: WorkforceData,
  id: string,
  asOf: string,
): DutyRow[] {
  if (!isDay(asOf)) return [];
  return personRows(data, id)
    .filter((row) => isCurrentDuty(row, asOf))
    .sort(byStart);
}

export function upcomingDuties(
  data: WorkforceData,
  id: string,
  asOf: string,
): DutyRow[] {
  if (!isDay(asOf)) return [];
  return personRows(data, id)
    .filter(({ record, duty }) => {
      const { from, to } = assignmentSpan(record, duty);
      return (
        (record.status === "planned" && from <= to && asOf <= to) ||
        (record.status === "active" &&
          asOf < from &&
          (from <= to || overdueOpen(record, duty, asOf)))
      );
    })
    .sort(byStart);
}

export function actuallyParticipated({ record, duty }: DutyRow): boolean {
  if (record.status !== "closed" || !record.closedOn || !isDay(record.closedOn))
    return false;
  const { from } = assignmentSpan(record, duty);
  // A previously completed personal duty still counts; an assignment starting after closure never began.
  return from <= record.closedOn && (!duty.to || from <= duty.to);
}

export function historyDuties(
  data: WorkforceData,
  id: string,
  asOf: string,
): DutyRow[] {
  if (!isDay(asOf)) return [];
  return personRows(data, id)
    .filter((row) => actuallyParticipated(row) && row.record.closedOn! <= asOf)
    .sort(
      (a, b) =>
        b.record.closedOn!.localeCompare(a.record.closedOn!) || byStart(a, b),
    );
}

/**
 * Intersect civil dates inclusively. An active case with a missed deadline has an unknown
 * end from the perspective of the snapshot, unless this person's assignment has its own end.
 * A still-future case deadline is the current plan, so dates beyond it are not flagged.
 */
export function overlaps(
  data: WorkforceData,
  id: string,
  range: DateRange,
  asOf: string = today(),
): DutyRow[] {
  if (!validRange(range) || !isDay(asOf)) return [];
  return personRows(data, id)
    .filter(({ record, duty }) => {
      if (record.status !== "active" && record.status !== "planned")
        return false;
      const { from, to } = assignmentSpan(record, duty);
      return (
        from <= range.to &&
        (overdueOpen(record, duty, asOf) || (from <= to && range.from <= to))
      );
    })
    .sort(byStart);
}

/** Each evidence row is one unit of the metric, so counts and their drill-down cannot diverge. */
export function reportEvidence(
  data: WorkforceData,
  id: string,
  metric: Metric,
  range: DateRange,
): Evidence[] {
  if (!validRange(range)) return [];
  const evidence = new Map<string, Evidence>();
  for (const row of personRows(data, id)) {
    const { record, duty } = row;
    if (
      !actuallyParticipated(row) ||
      record.closedOn! < range.from ||
      range.to < record.closedOn!
    )
      continue;
    if (
      metric === "checks"
        ? record.module !== "pc"
        : record.module !== "evga" && record.module !== "sva"
    )
      continue;
    if (metric === "led" && duty.role !== "lead") continue;
    if (metric === "objects") {
      if (
        duty.role !== "object" ||
        !duty.objectId ||
        !record.objects.some((o) => o.id === duty.objectId)
      )
        continue;
      evidence.set(JSON.stringify([record.module, record.id, duty.objectId]), {
        record,
        objectId: duty.objectId,
      });
    } else {
      evidence.set(JSON.stringify([record.module, record.id]), { record });
    }
  }
  return [...evidence.values()].sort(
    (a, b) =>
      b.record.closedOn!.localeCompare(a.record.closedOn!) ||
      a.record.number.localeCompare(b.record.number) ||
      (a.objectId ?? "").localeCompare(b.objectId ?? ""),
  );
}
