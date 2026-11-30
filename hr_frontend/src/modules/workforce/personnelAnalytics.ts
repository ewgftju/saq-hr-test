import type {
  Auditor,
  CaseRecord,
  DateRange,
  DutyRow,
  DutyRole,
  ModuleId,
  PersonnelProfile,
  WorkforceData,
} from "./contracts";
import { actuallyParticipated, isCurrentDuty, validRange } from "./domain";

export const UNKNOWN_REGION = "Регион не указан";
export const UNKNOWN_FIELD = "Направление не указано";

export interface PersonnelFilters {
  mode: "current" | "completed";
  range: DateRange;
  region?: string;
  field?: string;
  module?: ModuleId;
  kind?: string;
}
export interface PersonnelTotals {
  staff: number;
  engaged: number;
  cases: number;
  participations: number;
}
export interface Bucket extends PersonnelTotals {
  key: string;
}
export interface PersonnelParticipant {
  auditor: Auditor;
  region: string;
  fields: string[];
  roles: DutyRole[];
}
export interface CaseTeam {
  record: CaseRecord;
  people: PersonnelParticipant[];
}
export interface PersonnelAnalysis {
  total: PersonnelTotals;
  regions: Bucket[];
  fields: Bucket[];
  cases: CaseTeam[];
  regionOptions: string[];
  fieldOptions: string[];
}

const collator = new Intl.Collator("ru", { numeric: true });
const compare = (a: string, b: string) =>
  collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
const orderWithUnknownLast = (unknown: string) => (a: string, b: string) =>
  Number(a === unknown) - Number(b === unknown) || compare(a, b);
const byRegion = orderWithUnknownLast(UNKNOWN_REGION);
const byField = orderWithUnknownLast(UNKNOWN_FIELD);
const orderedRoles: DutyRole[] = ["lead", "member", "object"];

/** Service territory and education come only from the linked personnel record. */
export function personnelAttributes(profile?: PersonnelProfile): {
  region: string;
  fields: string[];
} {
  const fields = [
    ...new Set(profile?.education?.map((e) => e.field.trim()).filter(Boolean)),
  ];
  return {
    region: profile?.region?.trim() || UNKNOWN_REGION,
    fields: fields.length ? fields.sort(byField) : [UNKNOWN_FIELD],
  };
}

const zero = (): PersonnelTotals => ({
  staff: 0,
  engaged: 0,
  cases: 0,
  participations: 0,
});
function bucket(map: Map<string, Bucket>, key: string) {
  let value = map.get(key);
  if (!value) {
    value = { key, ...zero() };
    map.set(key, value);
  }
  return value;
}
interface RosterPerson {
  auditor: Auditor;
  region: string;
  fields: string[];
  groups: PersonnelTotals[];
}

function includesCase(
  record: CaseRecord,
  asOf: string,
  filters: PersonnelFilters,
) {
  if (filters.module && filters.module !== record.module) return false;
  if (filters.kind && filters.kind !== record.kind) return false;
  if (filters.mode === "current") return record.status === "active";
  const day = record.closedOn;
  return (
    record.status === "closed" &&
    day !== undefined &&
    filters.range.from <= day &&
    day <= filters.range.to &&
    day <= asOf
  );
}

/** One roster pass and one assignment pass. Group totals and drill-down share the same qualifying pairs. */
export function analyzePersonnel(
  data: WorkforceData,
  asOf: string,
  filters: PersonnelFilters,
): PersonnelAnalysis {
  const profiles = new Map(
    data.personnel?.profiles.map((p) => [p.auditorId, p]),
  );
  const regionOptions = new Set<string>();
  const fieldOptions = new Set<string>();
  const total = zero();
  const regions = new Map<string, Bucket>();
  const fields = new Map<string, Bucket>();
  const roster = new Map<string, RosterPerson>();

  for (const auditor of data.auditors) {
    const attr = personnelAttributes(profiles.get(auditor.id));
    regionOptions.add(attr.region);
    attr.fields.forEach((field) => fieldOptions.add(field));
    if (filters.region && filters.region !== attr.region) continue;
    if (filters.field && !attr.fields.includes(filters.field)) continue;

    const groups = [
      total,
      bucket(regions, attr.region),
      ...(filters.field ? [filters.field] : attr.fields).map((field) =>
        bucket(fields, field),
      ),
    ];
    for (const group of groups) group.staff++;
    roster.set(auditor.id, { auditor, ...attr, groups });
  }

  const cases: CaseTeam[] = [];
  const everEngaged = new Set<string>();
  const validDates =
    validRange({ from: asOf, to: asOf }) &&
    (filters.mode === "current" || validRange(filters.range));
  const eligibleDuty =
    filters.mode === "current"
      ? (row: DutyRow) => isCurrentDuty(row, asOf)
      : actuallyParticipated;
  for (const record of validDates ? data.cases : []) {
    if (!includesCase(record, asOf, filters)) continue;

    // Multiple roles or objects in the same event still constitute one participation.
    const rolesByPerson = new Map<RosterPerson, Set<DutyRole>>();
    for (const duty of record.duties) {
      const person = roster.get(duty.auditorId);
      if (!person) continue;
      if (!eligibleDuty({ record, duty })) continue;
      const roles = rolesByPerson.get(person);
      if (roles) roles.add(duty.role);
      else rolesByPerson.set(person, new Set([duty.role]));
    }
    if (!rolesByPerson.size) continue;

    const people: PersonnelParticipant[] = [];
    // A shared event counts once nationally and once in each participating group.
    const represented = new Set<PersonnelTotals>();
    for (const [{ auditor, region, fields, groups }, roles] of rolesByPerson) {
      const firstParticipation = !everEngaged.has(auditor.id);
      for (const group of groups) {
        represented.add(group);
        group.participations++;
        if (firstParticipation) group.engaged++;
      }
      everEngaged.add(auditor.id);
      people.push({
        auditor,
        region,
        fields,
        roles: orderedRoles.filter((role) => roles.has(role)),
      });
    }
    for (const group of represented) group.cases++;
    people.sort(
      (a, b) =>
        compare(a.auditor.name, b.auditor.name) ||
        compare(a.auditor.id, b.auditor.id),
    );
    cases.push({ record, people });
  }

  cases.sort(
    ({ record: a }, { record: b }) =>
      (filters.mode === "completed" ? compare(b.closedOn!, a.closedOn!) : 0) ||
      compare(a.number, b.number) ||
      compare(a.module, b.module) ||
      compare(a.id, b.id),
  );
  return {
    total,
    regions: [...regions.values()].sort((a, b) => byRegion(a.key, b.key)),
    fields: [...fields.values()].sort((a, b) => byField(a.key, b.key)),
    cases,
    regionOptions: [...regionOptions].sort(byRegion),
    fieldOptions: [...fieldOptions].sort(byField),
  };
}
