// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import type { CaseRecord, WorkforceData } from "./contracts";
import {
  analyzePersonnel,
  UNKNOWN_FIELD,
  UNKNOWN_REGION,
  type PersonnelFilters,
} from "./personnelAnalytics";
import ExperiencePeople from "./ExperiencePeople";
import { employeeExperience, employeeEvidence } from "./employeeExperienceModel";

const asOf = "2026-04-30";
const range = { from: "2026-04-01", to: asOf };
const selection: PersonnelFilters = {
  range,
  mode: "completed",
  region: "Центр",
  field: "Экономика",
};
const staff = [
  ["a", "Данияр Сеитов"],
  ["b", "Алия Тестова"],
  ["c", "Марат Абдиев"],
].map(([id, name]) => ({ id, name, unit: "Управление", position: "Аудитор" }));
const shared: CaseRecord = {
  id: "one",
  number: "А-01",
  title: "Отчётность учреждений",
  module: "evga",
  kind: "Аудит соответствия",
  stage: "Завершение",
  status: "closed",
  closedOn: "2026-04-20",
  start: "2026-03-01",
  end: "2026-03-31",
  objects: [{ id: "o", name: "Учреждение" }],
  duties: [
    { auditorId: "a", role: "lead", to: "2026-03-18" },
    { auditorId: "a", role: "object", objectId: "o" },
    { auditorId: "b", role: "member", from: "2026-04-23" },
    { auditorId: "c", role: "member" },
  ],
};
const data: WorkforceData = {
  auditors: staff,
  approvals: [],
  personnel: {
    asOf: "2026-04-01",
    profiles: [
      {
        auditorId: "a",
        region: "Центр",
        education: [
          { field: "Экономика" },
          { field: "Экономика", specialty: "Учёт" },
          { field: "Право" },
        ],
      },
      { auditorId: "b", region: "Центр", education: [{ field: "Экономика" }] },
    ],
  },
  cases: [
    shared,
    {
      ...shared,
      id: "two",
      number: "Б-02",
      title: "Аудит филиалов",
      module: "sva",
      duties: [{ auditorId: "a", role: "member" }],
    },
    {
      ...shared,
      id: "three",
      number: "Б-03",
      title: "Завершено в марте",
      closedOn: "2026-03-31",
    },
    {
      ...shared,
      id: "four",
      number: "Б-04",
      title: "Дело в работе",
      status: "active",
      closedOn: undefined,
    },
  ],
};
const result = analyzePersonnel(data, asOf, selection);

afterEach(cleanup);

it("считает дела, руководство и виды на отфильтрованных фактах, включая нулевой опыт и одинаковые даты закрытия", () => {
  const rows = employeeExperience(data, selection, result);
  expect(rows.map((r) => r.auditor.id)).toEqual(["b", "a"]);
  const lead = rows[1];
  expect(lead).toMatchObject({
    fields: ["Право", "Экономика"],
    led: 1,
    kinds: 2,
    lastClosedOn: "2026-04-20",
  });
  expect(lead.cases).toHaveLength(2);
  expect(employeeEvidence(lead, "latest")).toHaveLength(2);
  expect(employeeEvidence(lead, "led")).toMatchObject([
    { record: { id: "one" }, roles: ["lead", "object"] },
  ]);
  expect(rows[0]).toMatchObject({ cases: [], led: 0, kinds: 0 });
  expect(rows[0].lastClosedOn).toBeUndefined();
  const incomplete = {
    mode: "completed" as const,
    range,
    region: UNKNOWN_REGION,
    field: UNKNOWN_FIELD,
  };
  expect(
    employeeExperience(
      data,
      incomplete,
      analyzePersonnel(data, asOf, incomplete),
    ),
  ).toMatchObject([
    {
      auditor: { id: "c" },
      fields: [UNKNOWN_FIELD],
      region: UNKNOWN_REGION,
      cases: [{ record: { id: "one" } }],
    },
  ]);
});

it("раскрывает дела руководителя и сохраняет поиск и раскрытое число при возврате из дела", async () => {
  function Workspace() {
    const location = useLocation();
    return (
      <ExperiencePeople
        data={data}
        result={result}
        filters={selection}
        returnTo={location.pathname + location.search}
      />
    );
  }
  function CaseStub() {
    const location = useLocation();
    return <Link to={location.state.from}>{location.state.fromLabel}</Link>;
  }
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/workforce/analytics?view=experience"]}>
      <Routes>
        <Route path="/workforce/analytics" element={<Workspace />} />
        <Route path="/workforce/cases/:id" element={<CaseStub />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.type(
    screen.getByRole("searchbox", { name: "Поиск по ФИО" }),
    "сеи",
  );
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Опыт за период" }),
    "led",
  );
  await user.click(
    screen.getByRole("button", {
      name: "Мероприятия под руководством сотрудника: Данияр Сеитов, 1",
    }),
  );
  const panel = () =>
    screen.getByRole("region", {
      name: "Мероприятия под руководством сотрудника: Данияр Сеитов",
    });
  expect(within(panel()).queryByText(/Аудит филиалов/)).toBeNull();
  await user.click(
    within(panel()).getByRole("link", { name: "А-01 · Отчётность учреждений" }),
  );
  await user.click(screen.getByRole("link", { name: "Кадровая аналитика" }));
  expect(
    (
      screen.getByRole("searchbox", {
        name: "Поиск по ФИО",
      }) as HTMLInputElement
    ).value,
  ).toBe("сеи");
  expect(
    within(panel()).getByText("Руководитель группы; Ответственный за объект"),
  ).toBeTruthy();
  await user.clear(screen.getByRole("searchbox", { name: "Поиск по ФИО" }));
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Опыт за период" }),
    "none",
  );
  const roster = within(
    screen.getByRole("table", { name: "Опыт аудиторов за период" }),
  );
  expect(roster.getByRole("link", { name: "Алия Тестова" })).toBeTruthy();
  expect(roster.queryByRole("link", { name: "Данияр Сеитов" })).toBeNull();
});
