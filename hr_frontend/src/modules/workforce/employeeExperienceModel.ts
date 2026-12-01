import type { Auditor, CaseRecord, DutyRole, WorkforceData } from "./contracts";
import {
  personnelAttributes,
  type PersonnelAnalysis,
  type PersonnelFilters,
} from "./personnelAnalytics";

export type EmployeeGroup = "all" | "led" | "none";
export type EmployeeMetric = "all" | "led" | "kinds" | "latest";
export interface EmployeeCase {
  record: CaseRecord;
  closedOn: string;
  roles: DutyRole[];
}
export interface EmployeeExperience {
  auditor: Auditor;
  region: string;
  fields: string[];
  cases: EmployeeCase[];
  led: number;
  kinds: number;
  lastClosedOn?: string;
}

const collator = new Intl.Collator("ru", { numeric: true });
const kindKey = (record: CaseRecord) =>
  JSON.stringify([record.module, record.kind]);

/** Start with the selected roster: an auditor can match the personnel filters but have no qualifying cases. */
export function employeeExperience(
  data: WorkforceData,
  filters: PersonnelFilters,
  result: PersonnelAnalysis,
): EmployeeExperience[] {
  const profiles = new Map(
    data.personnel?.profiles.map((profile) => [profile.auditorId, profile]),
  );
  const roster = new Map<string, EmployeeExperience>();
  for (const auditor of data.auditors) {
    const attributes = personnelAttributes(profiles.get(auditor.id));
    if (filters.region && attributes.region !== filters.region) continue;
    if (filters.field && !attributes.fields.includes(filters.field)) continue;
    roster.set(auditor.id, {
      auditor,
      ...attributes,
      cases: [],
      led: 0,
      kinds: 0,
    });
  }
  // The personnel analysis resolves the eligible roles to one person/case pair, ordered by actual closure.
  for (const { record, people } of result.cases) {
    if (record.status !== "closed" || !record.closedOn) continue;
    for (const { auditor, roles } of people) {
      const employee = roster.get(auditor.id);
      if (!employee) continue;
      employee.cases.push({ record, roles, closedOn: record.closedOn });
      if (roles.includes("lead")) employee.led++;
    }
  }
  for (const employee of roster.values()) {
    employee.kinds = new Set(employee.cases.map((c) => kindKey(c.record))).size;
    employee.lastClosedOn = employee.cases[0]?.closedOn;
  }
  return [...roster.values()].sort(
    (a, b) =>
      collator.compare(a.auditor.name, b.auditor.name) ||
      collator.compare(a.auditor.id, b.auditor.id),
  );
}

const plain = (value: string) =>
  value.toLocaleLowerCase("ru").replace(/ё/g, "е");
export function filterExperiencePeople(
  rows: EmployeeExperience[],
  q: string,
  group: EmployeeGroup,
) {
  const words = plain(q).trim().split(/\s+/).filter(Boolean);
  return rows.filter(
    (row) =>
      (group !== "led" || row.led > 0) &&
      (group !== "none" || row.cases.length === 0) &&
      words.every((word) => plain(row.auditor.name).includes(word)),
  );
}

export function employeeEvidence(
  row: EmployeeExperience,
  metric: EmployeeMetric,
): EmployeeCase[] {
  if (metric === "led")
    return row.cases.filter((c) => c.roles.includes("lead"));
  if (metric === "latest")
    return row.cases.filter((c) => c.closedOn === row.lastClosedOn);
  return row.cases;
}

export function evidenceByKind(cases: EmployeeCase[]) {
  const groups = new Map<string, EmployeeCase[]>();
  for (const entry of cases) {
    const key = kindKey(entry.record);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return [...groups.entries()].sort(
    ([, a], [, b]) =>
      collator.compare(a[0].record.kind, b[0].record.kind) ||
      collator.compare(a[0].record.module, b[0].record.module),
  );
}
