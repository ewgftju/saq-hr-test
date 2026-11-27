// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { exportCsv } from "../../utils/csv";
import type { CaseRecord, WorkforceData } from "./contracts";
import Reports from "./Reports";

vi.mock("./context", () => ({
  useWorkforce: () => ({ data: fixture, asOf: "2026-11-27" }),
}));
vi.mock("../../utils/csv", () => ({ exportCsv: vi.fn() }));

const shared: CaseRecord = {
  id: "shared",
  number: "ЭВГА-17",
  title: "Аудит образования",
  module: "evga",
  kind: "Аудит",
  stage: "Завершено",
  status: "closed",
  start: "2026-01-12",
  end: "2026-07-05",
  closedOn: "2026-04-10",
  objects: [{ id: "school", name: "Школа № 17" }],
  duties: [
    { auditorId: "a", role: "lead" },
    ...["a", "b", "c"].map((auditorId) => ({
      auditorId,
      role: "object" as const,
      objectId: "school",
    })),
  ],
};
const fixture: WorkforceData = {
  auditors: [
    { id: "a", name: "Айгуль", unit: "Управление аудита", position: "Аудитор" },
    { id: "b", name: "Бекзат", unit: "Управление аудита", position: "Аудитор" },
    { id: "c", name: "Дина", unit: "Контроль качества", position: "Аудитор" },
  ],
  cases: [
    shared,
    {
      ...shared,
      id: "pc",
      number: "ПК-21",
      title: "Проверка школы",
      module: "pc",
      duties: [
        { auditorId: "a", role: "member" },
        { auditorId: "b", role: "lead" },
      ],
    },
    {
      ...shared,
      id: "elsewhere",
      number: "СВА-22",
      module: "sva",
      duties: [{ auditorId: "c", role: "lead" }],
    },
    {
      ...shared,
      id: "previous",
      number: "ЭВГА-02",
      end: "2026-04-03",
      closedOn: "2026-03-31",
    },
  ],
  approvals: [],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function openReport() {
  render(
    <MemoryRouter initialEntries={["/workforce/reports"]}>
      <Reports />
    </MemoryRouter>,
  );
}

it("показывает общее дело и объект один раз в итогах и выгружает именно выбранные строки и период", async () => {
  openReport();
  fireEvent.change(screen.getByRole("combobox", { name: "Квартал" }), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Подразделение" }), {
    target: { value: "Управление аудита" },
  });
  const table = screen.getByRole("table");
  expect(within(table).queryByRole("link", { name: "Дина" })).toBeNull();
  const objectTotal = screen.getByRole("button", {
    name: "Объекты ответственности: 1. Расшифровка итога: Управление аудита",
  });
  expect(
    within(table).getAllByRole("button", {
      name: /^Объекты ответственности: 1\./,
    }),
  ).toHaveLength(2);
  fireEvent.click(objectTotal);
  const detail = within(screen.getByRole("dialog"));
  expect(detail.getAllByRole("listitem")).toHaveLength(1);
  expect(
    detail
      .getByRole("link", { name: /ЭВГА-17: Аудит образования/ })
      .getAttribute("href"),
  ).toBe("/workforce/cases/shared");
  expect(detail.getByText("Школа № 17", { exact: false })).toBeTruthy();
  expect(detail.getByText("Айгуль, Бекзат", { exact: false })).toBeTruthy();
  expect(detail.getByText("10.04.2026").getAttribute("datetime")).toBe(
    "2026-04-10",
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(objectTotal));

  fireEvent.click(screen.getByRole("button", { name: "Выгрузить CSV" }));
  const [filename, , rows] = vi.mocked(exportCsv).mock.calls[0];
  expect(filename).toContain("2026-04-01_2026-06-30");
  const common = [
    "II квартал 2026 года",
    "2026-04-01",
    "2026-06-30",
    "Управление аудита",
  ];
  expect(rows).toEqual([
    [...common, "Сотрудник", "Айгуль", "Управление аудита", 1, 1, 1, 1],
    [...common, "Сотрудник", "Бекзат", "Управление аудита", 1, 0, 1, 1],
    [
      ...common,
      expect.stringContaining("без повторов"),
      "",
      "Управление аудита",
      1,
      1,
      1,
      1,
    ],
  ]);
});

it("отличает ошибку периода от корректного пустого отчёта и блокирует экспорт только при ошибке", () => {
  openReport();
  fireEvent.change(screen.getByRole("combobox", { name: "Период" }), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Дата окончания"), {
    target: { value: "2026-09-30" },
  });
  expect(screen.getByRole("alert").textContent).toContain("раньше даты начала");
  expect(screen.queryByRole("table")).toBeNull();
  const download = screen.getByRole("button", {
    name: "Выгрузить CSV",
  }) as HTMLButtonElement;
  expect(download.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Дата окончания"), {
    target: { value: "2026-10-01" },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain(
    "нет завершённых дел",
  );
  expect(within(screen.getByRole("table")).queryByRole("button")).toBeNull();
  expect(download.disabled).toBe(false);
});
