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
import { exportCsv } from "../../utils/csv";
import { useWorkforce } from "./context";
import type { WorkforceData } from "./contracts";
import CaseCard from "./CaseCard";
import Selection from "./Selection";

vi.mock("../../utils/csv", () => ({ exportCsv: vi.fn() }));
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
      duties: [{ auditorId: "roman", role: "lead" }],
      objects: [],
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
const csv = () =>
  screen.getByRole("button", { name: "Скачать CSV" }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useWorkforce).mockReturnValue({ data, asOf: snapshot, demo: true });
});
afterEach(cleanup);

it("экспортирует только актуальную подборку и снимает отметки при смене периода", async () => {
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
  await user.click(csv());
  const [file, headers, rows] = vi.mocked(exportCsv).mock.calls[0];
  expect(file).toContain("2026-06-15_2026-06-21");
  expect(rows).toHaveLength(1);
  expect(rows[0][headers.indexOf("Сотрудник")]).toBe("Тестовый Роман");
  const duty = rows[0][headers.indexOf("Пересекающиеся назначения в SAQ")];
  expect(duty).toContain("ЭВГА-09");
  expect(duty).toContain("окончание участия требует уточнения");

  fireEvent.change(screen.getByLabelText("Дата начала"), {
    target: { value: "2026-06-23" },
  });
  expect(screen.getByRole("alert").textContent).toContain("раньше даты начала");
  expect(csv().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Дата окончания"), {
    target: { value: "2026-06-25" },
  });
  expect(checkbox("Тестовый Роман").checked).toBe(false);
  expect(csv().disabled).toBe(true);
});

it("возвращает в подбор со сроками и отмеченным аудитором после проверки пересечения в карточке дела", async () => {
  const user = userEvent.setup();
  mount("?from=2026-07-01&to=2026-07-03&show=all");
  await user.click(checkbox("Тестовый Роман"));
  await user.click(
    within(screen.getByRole("row", { name: /Тестовый Роман/ })).getByRole(
      "link",
      { name: /ЭВГА-09/ },
    ),
  );
  expect(screen.getByRole("heading", { name: "Ремонт школы" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "К подбору на период" }));
  expect((screen.getByLabelText("Дата начала") as HTMLInputElement).value).toBe(
    "2026-07-01",
  );
  expect(checkbox("Тестовый Роман").checked).toBe(true);
  expect(csv().disabled).toBe(false);
});
