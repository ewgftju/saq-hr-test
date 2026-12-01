import { describe, expect, it } from "vitest";
import type { CaseRecord, Duty, ModuleId, WorkforceData } from "./contracts";
import { buildExperienceMatrix } from "./educationMatrixModel";
import { analyzePersonnel, UNKNOWN_FIELD } from "./personnelAnalytics";

const kind = "Аудит эффективности";
const field = "Финансы";
const asOf = "2026-07-31";
const range = { from: "2026-07-01", to: asOf };
const member = (auditorId: string): Duty => ({ auditorId, role: "member" });
function closed(id: string, module: ModuleId, duties: Duty[]): CaseRecord {
  return {
    id,
    number: id,
    title: id,
    module,
    kind,
    duties,
    status: "closed",
    stage: "Завершено",
    start: "2026-06-20",
    end: "2026-07-06",
    closedOn: "2026-07-02",
    objects: [],
  };
}
const data: WorkforceData = {
  auditors: ["a", "b", "c", "d"].map((id) => ({
    id,
    name: "Однофамилец",
    unit: "Управление",
    position: "Аудитор",
  })),
  approvals: [],
  personnel: {
    asOf,
    profiles: [
      {
        auditorId: "a",
        education: [
          { field },
          { field, level: "Магистратура" },
          { field: "Право" },
        ],
      },
      { auditorId: "b", education: [{ field }] },
      { auditorId: "d", education: [{ field: "Инженерное дело" }] },
    ],
  },
  cases: [
    closed("Первое", "evga", [
      member("a"),
      { auditorId: "a", role: "lead" },
      member("b"),
    ]),
    closed("Второе", "evga", [member("a")]),
    closed("Третье", "evga", [member("a")]),
    closed("На стороне СВА", "sva", [member("a"), member("c")]),
    {
      ...closed("За пределами периода", "sva", [member("b")]),
      closedOn: "2026-06-29",
    },
  ],
};
const analyze = (chosen?: string) =>
  buildExperienceMatrix(
    analyzePersonnel(data, asOf, { mode: "completed", range, field: chosen }),
  );

describe("образование и виды завершённых мероприятий", () => {
  it("разделяет совпадающие виды из двух модулей и считает уникальных аудиторов, сколько бы ролей и дел ни было", () => {
    const { columns, rows } = analyze();
    expect(columns.map((c) => [c.module, c.kind])).toEqual([
      ["evga", kind],
      ["sva", kind],
    ]);
    expect(rows.find((r) => r.field === field)?.cells).toEqual([
      { cases: 3, auditors: 2 },
      { cases: 1, auditors: 1 },
    ]);
    expect(rows.find((r) => r.field === "Право")?.cells).toEqual([
      { cases: 3, auditors: 1 },
      { cases: 1, auditors: 1 },
    ]);
  });

  it("в выборке по одному направлению не выводит другие дипломы того же аудитора", () => {
    const filtered = analyze(field);
    expect(filtered.rows.map((row) => row.field)).toEqual([field]);
    expect(filtered.rows[0].cells[0]).toEqual({ cases: 3, auditors: 2 });
  });

  it("сохраняет нули для неучаствовавших сотрудников и отделяет неизвестное образование от любой подтверждённой области", () => {
    const { rows } = analyze();
    expect(rows.find((r) => r.field === "Инженерное дело")?.cells).toEqual([
      { cases: 0, auditors: 0 },
      { cases: 0, auditors: 0 },
    ]);
    expect(rows.find((r) => r.field === UNKNOWN_FIELD)?.cells).toEqual([
      { cases: 0, auditors: 0 },
      { cases: 1, auditors: 1 },
    ]);
    expect(analyze("Инженерное дело")).toEqual({
      columns: [],
      rows: [{ field: "Инженерное дело", cells: [] }],
    });
  });
});
