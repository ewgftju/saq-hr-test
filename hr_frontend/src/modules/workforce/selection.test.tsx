// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useWorkforce } from "./context";
import type { WorkforceData } from "./contracts";
import CaseCard from "./CaseCard";
import Selection from "./Selection";

vi.mock("./context", () => ({ useWorkforce: vi.fn() }));
const snapshot = "2026-06-15";
const data: WorkforceData = {
  auditors: [
    {
      id: "anna",
      name: "Тестовая Анна",
      unit: "Группа А",
      position: "Аудитор",
    },
    {
      id: "roman",
      name: "Тестовый Роман",
      unit: "Группа Б",
      position: "Аудитор",
    },
  ],
  cases: [
    {
      id: "due",
      number: "ЭВГА-09",
      title: "Ремонт школы",
      kind: "Аудит соответствия",
      module: "evga",
      status: "active",
      stage: "Согласование отчёта",
      start: "2026-06-01",
      end: "2026-06-10",
      duties: [
        { auditorId: "roman", role: "lead" },
        { auditorId: "roman", role: "object", objectId: "school" },
      ],
      objects: [{ id: "school", name: "Школа" }],
    },
    {
      id: "joint",
      number: "СВА-03",
      title: "Совместный аудит",
      kind: "Аудит эффективности",
      module: "sva",
      status: "closed",
      stage: "Завершено",
      start: "2026-03-01",
      end: "2026-05-30",
      closedOn: "2026-06-02",
      objects: [{ id: "school", name: "Школа" }],
      duties: [
        { auditorId: "anna", role: "member" },
        { auditorId: "roman", role: "lead" },
        { auditorId: "roman", role: "object", objectId: "school" },
      ],
    },
  ],
  approvals: [],
};

function mount(query = "?show=all") {
  render(
    <MemoryRouter initialEntries={[`/workforce/selection${query}`]}>
      <Routes>
        <Route path="/workforce/selection" element={<Selection />} />
        <Route path="/workforce/cases/:id" element={<CaseCard />} />
      </Routes>
    </MemoryRouter>,
  );
}
const checkbox = (name: string) =>
  screen.getByRole("checkbox", {
    name: `В подборку: ${name}`,
  }) as HTMLInputElement;
const comparison = () =>
  within(screen.getByRole("table", { name: "Сравнение выбранных аудиторов" }));
const cells = (name: string) =>
  within(comparison().getByRole("row", { name: new RegExp(name) }))
    .getAllByRole("cell")
    .slice(0, 3)
    .map((cell) => cell.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useWorkforce).mockReturnValue({ data, asOf: snapshot, demo: true });
});
afterEach(cleanup);

it("сравнивает подтверждённый опыт и пересечения, считая совместное дело и две роли без повторов", async () => {
  const user = userEvent.setup();
  mount();
  expect(
    screen.getByRole("link", { name: "Анализ опыта" }).getAttribute("href"),
  ).toBe("/workforce/analytics?view=experience");
  await user.click(
    screen.getByRole("checkbox", {
      name: "Выбрать всех показанных кандидатов",
    }),
  );
  expect(cells("Тестовая Анна")).toEqual(["1", "0", "0"]);
  expect(cells("Тестовый Роман")).toEqual(["1", "1", "1"]);
  expect(
    screen.getByText("Завершённых аудитов без повторов").nextElementSibling
      ?.textContent,
  ).toBe("1");
  expect(
    screen.getByText("Аудиторов с опытом руководства").nextElementSibling
      ?.textContent,
  ).toBe("1");
  expect(
    screen.getByText("Аудиторов с пересечениями в периоде").nextElementSibling
      ?.textContent,
  ).toBe("1");
  await user.click(
    comparison().getByRole("button", { name: "Дела: Тестовый Роман" }),
  );
  const proof = within(
    screen.getByRole("region", { name: "Дела сотрудника: Тестовый Роман" }),
  );
  expect(proof.getAllByRole("link", { name: /СВА-03/ })).toHaveLength(1);
  expect(proof.getAllByRole("link", { name: /ЭВГА-09/ })).toHaveLength(1);
  expect(proof.getByText(/Плановый срок истёк/)).toBeTruthy();
  expect(proof.getByText(/Ответственный за объект: Школа/)).toBeTruthy();
  await user.click(
    comparison().getByRole("button", {
      name: /Исключить из подборки: Тестовый Роман/,
    }),
  );
  expect(checkbox("Тестовый Роман").checked).toBe(false);
  expect(screen.queryByRole("region", { name: /Дела сотрудника/ })).toBeNull();
  expect(
    comparison().queryByRole("row", { name: /Тестовый Роман/ }),
  ).toBeNull();
  await user.click(screen.getByRole("button", { name: "Снять все отметки" }));
  expect(
    screen.queryByRole("table", { name: "Сравнение выбранных аудиторов" }),
  ).toBeNull();
});

it("исключает неподходящих по фильтрам и снимает отметки при смене периода", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(
    screen.getByRole("checkbox", {
      name: "Выбрать всех показанных кандидатов",
    }),
  );
  await user.selectOptions(screen.getByLabelText("Подразделение"), "Группа Б");
  await user.selectOptions(screen.getByLabelText("Подразделение"), "");
  expect(checkbox("Тестовая Анна").checked).toBe(false);
  expect(checkbox("Тестовый Роман").checked).toBe(true);
  expect(comparison().getAllByRole("rowheader")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Дата начала"), {
    target: { value: "2026-06-23" },
  });
  expect(screen.getByRole("alert").textContent).toContain("раньше даты начала");
  expect(
    screen.queryByRole("table", { name: "Сравнение выбранных аудиторов" }),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Дата окончания"), {
    target: { value: "2026-06-25" },
  });
  expect(checkbox("Тестовый Роман").checked).toBe(false);
  expect(
    screen.queryByRole("table", { name: "Сравнение выбранных аудиторов" }),
  ).toBeNull();
});

it("возвращается из дела к той же раскрытой строке сравнения, отметкам и датам", async () => {
  const user = userEvent.setup();
  mount("?from=2026-07-01&to=2026-07-03&show=all");
  await user.click(checkbox("Тестовый Роман"));
  await user.click(
    comparison().getByRole("button", { name: "Дела: Тестовый Роман" }),
  );
  const proof = () =>
    within(
      screen.getByRole("region", { name: "Дела сотрудника: Тестовый Роман" }),
    );
  await user.click(proof().getByRole("link", { name: /ЭВГА-09/ }));
  expect(screen.getByRole("heading", { name: "Ремонт школы" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "К подбору на период" }));
  expect((screen.getByLabelText("Дата начала") as HTMLInputElement).value).toBe(
    "2026-07-01",
  );
  expect(checkbox("Тестовый Роман").checked).toBe(true);
  expect(
    comparison()
      .getByRole("button", { name: "Дела: Тестовый Роман" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
  expect(proof().getByRole("link", { name: /ЭВГА-09/ })).toBeTruthy();
});
