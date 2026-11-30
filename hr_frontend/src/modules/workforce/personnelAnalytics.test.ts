import { describe, expect, it } from "vitest";
import type { CaseRecord, Duty, WorkforceData } from "./contracts";
import {
  analyzePersonnel,
  UNKNOWN_FIELD,
  UNKNOWN_REGION,
  type PersonnelFilters,
} from "./personnelAnalytics";

const asOf = "2026-07-15";
const filters: PersonnelFilters = {
  mode: "current",
  range: { from: "2026-07-01", to: asOf },
};
const center = "Центральный аппарат";
const region = "Область Абай";
const finance = "Финансы";
const itField = "Информационные технологии";
function duty(
  auditorId: string,
  role: Duty["role"] = "member",
  patch: Partial<Duty> = {},
): Duty {
  return { auditorId, role, ...patch };
}
function event(
  id: string,
  duties: Duty[],
  patch: Partial<CaseRecord> = {},
): CaseRecord {
  return {
    id,
    number: id,
    title: id,
    module: "evga",
    kind: "Аудит эффективности",
    stage: "Исполнение",
    status: "active",
    start: "2026-06-01",
    end: "2026-07-10",
    objects: [{ id: "obj", name: "Объект в другом регионе" }],
    duties,
    ...patch,
  };
}
function roster(): WorkforceData {
  return {
    // An identical display name and a recognisable unit are not a personnel link.
    auditors: [
      ["a", "Алия"],
      ["b", "Бек"],
      ["c", "Алия"],
      ["d", "Дина"],
      ["e", "Есен"],
    ].map(([id, name]) => ({
      id,
      name,
      unit: "ДВГА по области Абай",
      position: "Аудитор",
    })),
    personnel: {
      asOf: "2026-07-08",
      profiles: [
        {
          auditorId: "a",
          region: center,
          education: [
            { field: finance, level: "Бакалавриат" },
            { field: itField },
            { field: finance, level: "Магистратура" },
          ],
        },
        { auditorId: "b", region, education: [{ field: "Право" }] },
        { auditorId: "d", region: center },
        { auditorId: "e", education: [{ field: finance }] },
      ],
    },
    cases: [
      event("ВГА-2", [
        duty("a", "object", { objectId: "obj" }),
        duty("b"),
        duty("a", "lead"),
        duty("a", "lead"),
        duty("d", "member", { to: "2026-07-14" }),
        duty("e", "lead", { from: "2026-07-16" }),
      ]),
      event(
        "ПК-1",
        [
          duty("a", "member", { from: asOf, to: asOf }),
          duty("c", "object", { objectId: "obj" }),
        ],
        { module: "pc", kind: "Проверка" },
      ),
      event("План", [duty("d")], { status: "planned" }),
      event("Отменено", [duty("d")], { status: "cancelled" }),
      event("Пауза", [duty("e")], { status: "paused" }),
    ],
    approvals: [
      {
        id: "sign",
        caseId: "ПК-1",
        auditorId: "d",
        title: "Согласование",
        status: "pending",
        due: asOf,
      },
    ],
  };
}
const expectedTotal = { staff: 5, engaged: 3, cases: 2, participations: 4 };

describe("кадровый срез по фактическим участникам SAQ", () => {
  it("сохраняет одно участие человека в деле при нескольких ролях, а совместное дело считает один раз в общем итоге", () => {
    const result = analyzePersonnel(roster(), asOf, filters);
    expect(result.total).toEqual(expectedTotal);
    expect(result.regions).toEqual(
      expect.arrayContaining([
        { key: center, staff: 2, engaged: 1, cases: 2, participations: 2 },
        { key: region, staff: 1, engaged: 1, cases: 1, participations: 1 },
        {
          key: UNKNOWN_REGION,
          staff: 2,
          engaged: 1,
          cases: 1,
          participations: 1,
        },
      ]),
    );
    expect(
      result.cases.map(({ record, people }) => [
        record.id,
        people.map((p) => [p.auditor.id, p.roles]),
      ]),
    ).toEqual([
      [
        "ВГА-2",
        [
          ["a", ["lead", "object"]],
          ["b", ["member"]],
        ],
      ],
      [
        "ПК-1",
        [
          ["a", ["member"]],
          ["c", ["object"]],
        ],
      ],
    ]);
    expect(result.cases[1].people[1]).toMatchObject({
      region: UNKNOWN_REGION,
      fields: [UNKNOWN_FIELD],
    });
    expect(result.regions.at(-1)?.key).toBe(UNKNOWN_REGION);
  });

  it("показывает человека в каждом его направлении, но не дважды за два диплома в одной области; фильтр сохраняет полный профиль", () => {
    const all = analyzePersonnel(roster(), asOf, filters);
    expect(all.fields.find((x) => x.key === finance)).toEqual({
      key: finance,
      staff: 2,
      engaged: 1,
      cases: 2,
      participations: 2,
    });
    expect(all.fields.find((x) => x.key === itField)).toEqual({
      key: itField,
      staff: 1,
      engaged: 1,
      cases: 2,
      participations: 2,
    });
    expect(all.fields.find((x) => x.key === UNKNOWN_FIELD)).toEqual({
      key: UNKNOWN_FIELD,
      staff: 2,
      engaged: 1,
      cases: 1,
      participations: 1,
    });
    const view = analyzePersonnel(roster(), asOf, {
      ...filters,
      region: center,
      field: finance,
      module: "pc",
      kind: "Проверка",
    });
    expect(view.total).toEqual({
      staff: 1,
      engaged: 1,
      cases: 1,
      participations: 1,
    });
    expect(view.fields).toEqual([{ key: finance, ...view.total }]);
    expect(view.cases[0].people.map((p) => [p.auditor.id, p.fields])).toEqual([
      ["a", [itField, finance]],
    ]);
    expect(view.regionOptions).toEqual(all.regionOptions);
    expect(view.fieldOptions).toEqual(all.fieldOptions);
    const empty = analyzePersonnel(roster(), asOf, {
      ...filters,
      module: "pc",
      kind: "Аудит эффективности",
    });
    expect(empty.total).toEqual({
      staff: 5,
      engaged: 0,
      cases: 0,
      participations: 0,
    });
    expect(empty.cases).toEqual([]);
  });

  it("без кадрового снимка всё ещё показывает подтверждённые назначения; не выводит регион из подразделения и не подбирает диплом по ФИО", () => {
    const data = roster();
    delete data.personnel;
    const result = analyzePersonnel(data, asOf, {
      ...filters,
      region: UNKNOWN_REGION,
      field: UNKNOWN_FIELD,
    });
    expect(result.total).toEqual(expectedTotal);
    expect(result.regionOptions).toEqual([UNKNOWN_REGION]);
    expect(result.fieldOptions).toEqual([UNKNOWN_FIELD]);
    expect(result.fields).toEqual([{ key: UNKNOWN_FIELD, ...expectedTotal }]);
    expect(result.regions).toEqual([{ key: UNKNOWN_REGION, ...expectedTotal }]);
  });

  it("в завершённых учитывает фактическую дату закрытия на обеих границах и только состоявшиеся роли, в том числе закончившиеся раньше дела", () => {
    const data = roster();
    const closed = (
      id: string,
      closedOn?: string,
      duties: Duty[] = [duty("a")],
    ) => event(id, duties, { status: "closed", closedOn });
    data.cases.push(
      closed("Раньше", "2026-06-30"),
      closed("Начало", filters.range.from, [
        duty("b", "member", { to: "2026-06-20" }),
      ]),
      closed("Конец", asOf, [
        duty("a"),
        duty("a", "lead"),
        duty("e", "member", { from: "2026-07-16" }),
      ]),
      closed("Позже", "2026-07-16"),
      closed("Нет даты"),
      closed("Только будущее назначение", asOf, [
        duty("e", "lead", { from: "2026-07-16" }),
      ]),
      event("В работе с датой", [duty("d")], { closedOn: asOf }),
    );
    const completed = { ...filters, mode: "completed" } as const;
    const report = analyzePersonnel(data, asOf, completed);
    expect(report.total).toEqual({
      staff: 5,
      engaged: 2,
      cases: 2,
      participations: 2,
    });
    expect(
      report.cases.map(({ record, people }) => [
        record.id,
        people.map((p) => p.auditor.id),
      ]),
    ).toEqual([
      ["Конец", ["a"]],
      ["Начало", ["b"]],
    ]);
    const laterRange = analyzePersonnel(data, asOf, {
      ...completed,
      range: { from: asOf, to: "2026-07-31" },
    });
    expect(laterRange.cases.map((c) => c.record.id)).toEqual(["Конец"]);
    expect(
      analyzePersonnel(data, asOf, {
        ...completed,
        range: { from: asOf, to: "2026-07-10" },
      }).cases,
    ).toEqual([]);
  });
});
