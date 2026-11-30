import type {
  Approval,
  Auditor,
  CaseRecord,
  Duty,
  PersonnelEducation,
  PersonnelProfile,
  PersonnelSnapshot,
  WorkforceData,
} from "./contracts";

type Row = Record<string, unknown>;

function invalid(path: string, reason: string): never {
  throw new Error(`Некорректный снимок: ${path} — ${reason}.`);
}

function row(value: unknown, path: string): Row {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid(path, "ожидается объект");
  return value as Row;
}

function rows<T>(
  value: unknown,
  path: string,
  read: (item: Row, at: string) => T,
): T[] {
  if (!Array.isArray(value)) invalid(path, "ожидается массив");
  return Array.from(value, (item, i) => {
    const at = `${path}[${i}]`;
    return read(row(item, at), at);
  });
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim())
    invalid(path, "ожидается непустая строка");
  return value;
}

function choice<T extends string>(
  value: unknown,
  options: readonly T[],
  path: string,
): T {
  return (
    options.find((option) => option === value) ??
    invalid(path, "неподдерживаемое значение")
  );
}

function day(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    invalid(path, "ожидается дата YYYY-MM-DD");
  const time = Date.parse(`${value}T00:00:00Z`);
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== value
  )
    invalid(path, "несуществующая дата");
  return value;
}

function ordered(from: string, to: string, path: string) {
  if (from > to) invalid(path, "конец периода раньше начала");
}

function id(value: unknown, path: string): string {
  const key = string(value, path);
  if (key !== key.trim())
    invalid(path, "у идентификатора есть крайние пробелы");
  return key;
}

function unique(value: unknown, known: Set<string>, path: string) {
  const key = id(value, path);
  if (known.has(key)) invalid(path, "идентификатор повторяется");
  known.add(key);
  return key;
}

function reference(value: unknown, known: Set<string>, path: string) {
  const key = id(value, path);
  if (!known.has(key)) invalid(path, "связанная запись отсутствует");
  return key;
}

function personnelLabel(value: unknown, path: string): string {
  return string(value, path).normalize("NFC").trim().replace(/\s+/gu, " ");
}

/** Retain the source spelling without splitting a group by case or whitespace. */
function groupLabel(
  value: unknown,
  path: string,
  vocabulary: Map<string, string>,
) {
  const label = personnelLabel(value, path);
  const key = label.toLocaleLowerCase("ru");
  const known = vocabulary.get(key);
  if (known !== undefined) return known;
  vocabulary.set(key, label);
  return label;
}

function readEducation(
  value: unknown,
  path: string,
  fields: Map<string, string>,
) {
  const seen = new Set<string>();
  const education = rows(
    value,
    path,
    (item, at): PersonnelEducation => ({
      field: groupLabel(item.field, `${at}.field`, fields),
      ...(item.specialty !== undefined && {
        specialty: personnelLabel(item.specialty, `${at}.specialty`),
      }),
      ...(item.level !== undefined && {
        level: personnelLabel(item.level, `${at}.level`),
      }),
    }),
  );
  // Identical projections convey the same fact; different degrees remain distinct.
  return education.filter(({ field, specialty, level }) => {
    const key = JSON.stringify([field, specialty, level]).toLocaleLowerCase(
      "ru",
    );
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function readPersonnel(
  value: unknown,
  snapshotDay: string,
  auditorIds: Set<string>,
): PersonnelSnapshot {
  const path = "data.personnel";
  const block = row(value, path);
  const asOf = day(block.asOf, `${path}.asOf`);
  if (asOf > snapshotDay)
    invalid(`${path}.asOf`, "кадровые сведения датированы позже снимка SAQ");
  const profiled = new Set<string>();
  const regions = new Map<string, string>();
  const fields = new Map<string, string>();
  const profiles = rows(
    block.profiles,
    `${path}.profiles`,
    (v, p): PersonnelProfile => {
      const auditorId = reference(v.auditorId, auditorIds, `${p}.auditorId`);
      unique(auditorId, profiled, `${p}.auditorId`);
      return {
        auditorId,
        ...(v.region !== undefined && {
          region: groupLabel(v.region, `${p}.region`, regions),
        }),
        ...(v.education !== undefined && {
          education: readEducation(v.education, `${p}.education`, fields),
        }),
      };
    },
  );
  return { asOf, profiles };
}

/** Reads only the v1 projection fields. A broken link invalidates the whole snapshot. */
export function parseSnapshot(raw: unknown): {
  asOf: string;
  data: WorkforceData;
} {
  const root = row(raw, "snapshot");
  if (root.version !== 1) invalid("version", "ожидается версия 1");
  const asOf = day(root.asOf, "asOf");
  const data = row(root.data, "data");
  const auditorIds = new Set<string>();
  const caseIds = new Set<string>();
  const approvalIds = new Set<string>();

  const auditors = rows(
    data.auditors,
    "data.auditors",
    (v, p): Auditor => ({
      id: unique(v.id, auditorIds, `${p}.id`),
      name: string(v.name, `${p}.name`),
      unit: string(v.unit, `${p}.unit`),
      position: string(v.position, `${p}.position`),
    }),
  );

  const cases = rows(data.cases, "data.cases", (v, p): CaseRecord => {
    const caseId = unique(v.id, caseIds, `${p}.id`);
    const start = day(v.start, `${p}.start`);
    const end = day(v.end, `${p}.end`);
    ordered(start, end, `${p}.end`);
    const status = choice(
      v.status,
      ["active", "planned", "paused", "closed", "cancelled"],
      `${p}.status`,
    );
    const closedOn =
      v.closedOn === undefined ? undefined : day(v.closedOn, `${p}.closedOn`);
    if (closedOn && (status !== "closed" || closedOn > asOf)) {
      invalid(
        `${p}.closedOn`,
        "факт завершения возможен только у завершённого дела и не позже даты снимка",
      );
    }
    const objectIds = new Set<string>();
    const objects = rows(v.objects, `${p}.objects`, (o, at) => ({
      id: unique(o.id, objectIds, `${at}.id`),
      name: string(o.name, `${at}.name`),
    }));
    const duties = rows(v.duties, `${p}.duties`, (d, at): Duty => {
      const auditorId = reference(d.auditorId, auditorIds, `${at}.auditorId`);
      const role = choice(d.role, ["lead", "member", "object"], `${at}.role`);
      const objectId =
        d.objectId === undefined
          ? undefined
          : reference(d.objectId, objectIds, `${at}.objectId`);
      if (role === "object" && !objectId)
        invalid(
          `${at}.objectId`,
          "для ответственного требуется объект этого дела",
        );
      const from = d.from === undefined ? undefined : day(d.from, `${at}.from`);
      const to = d.to === undefined ? undefined : day(d.to, `${at}.to`);
      ordered(from ?? start, to ?? end, at);
      return {
        auditorId,
        role,
        ...(objectId && { objectId }),
        ...(from && { from }),
        ...(to && { to }),
      };
    });
    return {
      id: caseId,
      number: string(v.number, `${p}.number`),
      title: string(v.title, `${p}.title`),
      module: choice(v.module, ["evga", "sva", "pc"], `${p}.module`),
      kind: string(v.kind, `${p}.kind`),
      stage: string(v.stage, `${p}.stage`),
      status,
      start,
      end,
      ...(closedOn && { closedOn }),
      objects,
      duties,
    };
  });

  const approvals = rows(
    data.approvals,
    "data.approvals",
    (v, p): Approval => ({
      id: unique(v.id, approvalIds, `${p}.id`),
      caseId: reference(v.caseId, caseIds, `${p}.caseId`),
      auditorId: reference(v.auditorId, auditorIds, `${p}.auditorId`),
      title: string(v.title, `${p}.title`),
      due: day(v.due, `${p}.due`),
      status: choice(v.status, ["pending", "done"], `${p}.status`),
    }),
  );
  const personnel =
    data.personnel === undefined
      ? undefined
      : readPersonnel(data.personnel, asOf, auditorIds);
  return {
    asOf,
    data: { auditors, cases, approvals, ...(personnel && { personnel }) },
  };
}
