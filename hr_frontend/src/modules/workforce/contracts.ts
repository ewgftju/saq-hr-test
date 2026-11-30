/** Shared read model. Dates are civil ISO dates in Kazakhstan (inclusive). */
export type ModuleId = "evga" | "sva" | "pc";
export type DutyRole = "lead" | "member" | "object";
export type CaseState =
  | "active"
  | "planned"
  | "paused"
  | "closed"
  | "cancelled";
export type Metric = "audits" | "led" | "objects" | "checks";
export interface Auditor {
  id: string;
  name: string;
  unit: string;
  position: string;
}
/** Only educational attributes needed for the workforce analysis. */
export interface PersonnelEducation {
  field: string;
  specialty?: string;
  level?: string;
}
export interface PersonnelProfile {
  auditorId: string;
  /** Territory of the employee's service, including the central office. */
  region?: string;
  education?: PersonnelEducation[];
}
export interface PersonnelSnapshot {
  asOf: string;
  profiles: PersonnelProfile[];
}
export interface Duty {
  auditorId: string;
  role: DutyRole;
  objectId?: string;
  from?: string;
  to?: string;
}
export interface CaseRecord {
  id: string;
  number: string;
  title: string;
  module: ModuleId;
  kind: string;
  stage: string;
  status: CaseState;
  start: string;
  end: string;
  closedOn?: string;
  objects: { id: string; name: string }[];
  duties: Duty[];
}
export interface Approval {
  id: string;
  caseId: string;
  auditorId: string;
  title: string;
  due: string;
  status: "pending" | "done";
}
export interface WorkforceData {
  auditors: Auditor[];
  cases: CaseRecord[];
  approvals: Approval[];
  personnel?: PersonnelSnapshot;
}
export interface DateRange {
  from: string;
  to: string;
}
export interface DutyRow {
  record: CaseRecord;
  duty: Duty;
}
export interface Evidence {
  record: CaseRecord;
  objectId?: string;
}
export const moduleLabels: Record<ModuleId, string> = {
  evga: "ЭВГА",
  sva: "СВА",
  pc: "Профконтроль",
};
export const roleLabels: Record<DutyRole, string> = {
  lead: "Руководитель группы",
  member: "Член группы",
  object: "Ответственный за объект",
};
export const stateLabels: Record<CaseState, string> = {
  active: "В работе",
  planned: "Запланировано",
  paused: "Приостановлено",
  closed: "Завершено",
  cancelled: "Отменено",
};
export const metricLabels: Record<Metric, string> = {
  audits: "Завершённые аудиты",
  led: "Из них руководил",
  objects: "Объекты ответственности",
  checks: "Проверки профконтроля",
};
