import type { ModuleId } from "./contracts";
import type { PersonnelAnalysis } from "./personnelAnalytics";

interface MatrixColumn {
  key: string;
  module: ModuleId;
  kind: string;
}
interface Count {
  cases: number;
  auditors: number;
}

const moduleOrder: Record<ModuleId, number> = { evga: 0, sva: 1, pc: 2 };
const names = new Intl.Collator("ru", { numeric: true });

/** Cross-tab of the same selected teams that the case drill-down will open. */
export function buildExperienceMatrix({
  cases,
  fields,
}: Pick<PersonnelAnalysis, "cases" | "fields">) {
  type Accumulator = { cases: Set<string>; auditors: Set<string> };
  const byField = new Map(
    fields.map(({ key }) => [key, new Map<string, Accumulator>()]),
  );
  const kinds = new Map<string, MatrixColumn>();

  for (const { record, people } of cases) {
    if (record.status !== "closed" || !record.closedOn) continue;
    const { module, kind } = record;
    const key = module + ":" + kind;
    for (const person of people) {
      for (const field of person.fields) {
        // A person retains all diploma fields even when only one was selected.
        const row = byField.get(field);
        if (!row) continue;
        if (!kinds.has(key)) kinds.set(key, { key, module, kind });
        let cell = row.get(key);
        if (!cell) {
          cell = { cases: new Set(), auditors: new Set() };
          row.set(key, cell);
        }
        cell.cases.add(record.id);
        cell.auditors.add(person.auditor.id);
      }
    }
  }

  const columns = [...kinds.values()].sort(
    (a, b) =>
      moduleOrder[a.module] - moduleOrder[b.module] ||
      names.compare(a.kind, b.kind),
  );
  const rows = [...byField].map(([field, cells]) => ({
    field,
    cells: columns.map(({ key }): Count => {
      const cell = cells.get(key);
      return {
        cases: cell?.cases.size ?? 0,
        auditors: cell?.auditors.size ?? 0,
      };
    }),
  }));
  return { columns, rows };
}
