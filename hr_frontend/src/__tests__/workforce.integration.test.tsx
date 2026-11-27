// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { createSeedState } from "../data/seed";
import type {
  CaseRecord,
  Duty,
  WorkforceData,
} from "../modules/workforce/contracts";

vi.hoisted(() => {
  vi.stubEnv("VITE_ENABLE_LEARNING", "false");
  vi.stubEnv("VITE_WORKFORCE_SNAPSHOT_PATH", "");
});
// Only the source is replaced; the router, provider, calculations and pages are real.
vi.mock("../modules/workforce/data", () => ({
  createDemo: () => structuredClone(roster),
}));

const alia = {
  id: "alia",
  name: "Тестовая Алия",
  unit: "Отдел аудита",
  position: "Аудитор",
};
const dan = {
  id: "dan",
  name: "Тестовый Данияр",
  unit: "Региональный отдел",
  position: "Аудитор",
};
const vera = {
  id: "vera",
  name: "Тестовая Вера",
  unit: dan.unit,
  position: "Аудитор",
};
const kind = "Аудит эффективности";
const inProgress: CaseRecord = {
  id: "bridge",
  number: "ЭВГА-05",
  title: "Проверка ремонта мостов",
  module: "evga",
  kind,
  stage: "Сбор материалов",
  status: "active",
  start: "2026-05-10",
  end: "2026-05-20",
  objects: [{ id: "roads", name: "Управление дорог" }],
  duties: [{ auditorId: alia.id, role: "object", objectId: "roads" }],
};
function closed(
  id: string,
  number: string,
  title: string,
  closedOn: string,
  duties: Duty[],
  extra: Partial<CaseRecord> = {},
): CaseRecord {
  return {
    id,
    number,
    title,
    closedOn,
    duties,
    kind,
    status: "closed",
    module: "evga",
    stage: "Архив",
    start: "2026-03-01",
    end: closedOn,
    objects: [],
    ...extra,
  };
}
const first = closed("water", "ЭВГА-01", "Аудит водоснабжения", "2026-04-01", [
  { auditorId: alia.id, role: "lead" },
  { auditorId: dan.id, role: "member" },
]);
const last = closed(
  "library",
  "СВА-02",
  "Аудит библиотек",
  "2026-04-30",
  [{ auditorId: alia.id, role: "member" }],
  { module: "sva" },
);
const roster: WorkforceData = {
  auditors: [alia, dan, vera],
  approvals: [],
  cases: [
    inProgress,
    first,
    last,
    closed(
      "outside",
      "ЭВГА-00",
      "Аудит закупок",
      "2026-03-31",
      [
        { auditorId: alia.id, role: "member" },
        { auditorId: dan.id, role: "lead" },
      ],
      { kind: "Финансовый аудит" },
    ),
    closed(
      "quality",
      "ПК-01",
      "Проверка качества",
      "2026-04-17",
      [{ auditorId: alia.id, role: "member" }],
      { module: "pc", kind: "Проверка" },
    ),
  ],
};

function open(path: string) {
  window.history.replaceState(null, "", path);
  return render(<App />);
}
function date(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-05-15T08:00:00Z"));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Кадровая служба SAQ", () => {
  it("сохраняет выбор оформления и ширины меню при следующем посещении", async () => {
    const user = userEvent.setup();
    const firstVisit = open("/workforce");
    await user.click(screen.getByRole("button", { name: "Развернуть меню" }));
    const profile = screen.getByLabelText("Меню профиля кадровой службы");
    await user.click(profile);
    await user.click(screen.getByRole("button", { name: "Тёмная" }));
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(profile);
    expect(profile.closest("details")?.open).toBe(false);
    firstVisit.unmount();

    open("/workforce/reports");
    await screen.findByRole("heading", { name: "Отчёт об участии" });
    expect(
      screen
        .getByRole("button", { name: "Свернуть меню" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    await user.click(screen.getByLabelText("Меню профиля кадровой службы"));
    expect(
      screen
        .getByRole("button", { name: "Тёмная" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await user.click(screen.getByRole("button", { name: "Светлая" }));
    expect(
      screen
        .getByRole("button", { name: "Светлая" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("открывает реестр по старым закладкам и оставляет прежний сеанс, обучение и резервную копию без изменений", async () => {
    const lms = createSeedState();
    lms.courses[0].title = "Сохранённый ранее курс";
    const saved = new Map([
      ["saq-hr:v1", JSON.stringify(lms, null, 2)],
      [
        "saq-hr-ui:v1",
        JSON.stringify(
          { role: "employee", employeeId: lms.employees[0].id },
          null,
          2,
        ),
      ],
      ["saq-hr:recovery", "ранее сохранённая резервная копия"],
    ]);
    saved.forEach((value, key) => localStorage.setItem(key, value));
    const writes = vi.spyOn(Storage.prototype, "setItem");
    for (const path of [
      "/",
      "/dashboard",
      `/courses/${lms.courses[0].id}`,
      "/tests/new",
      "/learning",
      "/learning/tests/archived/take",
    ]) {
      const page = open(path);
      await screen.findByRole("heading", { name: "Реестр аудиторов" });
      expect(window.location.pathname, path).toBe("/workforce");
      expect(
        screen.queryByRole("link", { name: /обучение|курсы|тесты/i }),
      ).toBeNull();
      page.unmount();
    }
    expect(writes.mock.calls.filter(([key]) => saved.has(key))).toEqual([]);
    saved.forEach((value, key) =>
      expect(localStorage.getItem(key)).toBe(value),
    );
  });

  it("из реестра открывает аудитора и дело, подтверждающее его текущее назначение на объект", async () => {
    const user = userEvent.setup();
    open("/workforce");
    await user.click(await screen.findByRole("link", { name: alia.name }));
    await screen.findByRole("heading", { name: alia.name });
    expect(window.location.pathname).toBe(`/workforce/auditors/${alia.id}`);
    const assignment = screen.getByRole("row", {
      name: new RegExp(inProgress.number),
    });
    expect(
      within(assignment).getByText("Ответственный за объект"),
    ).toBeTruthy();
    expect(within(assignment).getByText("Управление дорог")).toBeTruthy();
    await user.click(
      within(assignment).getByRole("link", {
        name: new RegExp(inProgress.number),
      }),
    );
    await screen.findByRole("heading", { name: inProgress.title });
    expect(window.location.pathname).toBe(`/workforce/cases/${inProgress.id}`);
    expect(screen.getByRole("link", { name: alia.name })).toBeTruthy();
  });

  it("в подборе учитывает последний день назначения и подтверждённое руководство именно выбранным видом аудита", async () => {
    const user = userEvent.setup();
    open("/workforce/selection");
    await screen.findByRole("heading", { name: "Подбор на период" });
    date("Дата начала", "2026-05-20");
    date("Дата окончания", "2026-05-20");
    expect(screen.queryByRole("link", { name: alia.name })).toBeNull();
    expect(screen.getByRole("link", { name: dan.name })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Показать всех" }));
    const conflict = screen.getByRole("row", { name: new RegExp(alia.name) });
    expect(
      within(conflict).getByRole("link", {
        name: new RegExp(inProgress.number),
      }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Без пересечений" }));
    date("Дата окончания", "2026-05-21");
    date("Дата начала", "2026-05-21");
    expect(screen.getByRole("link", { name: alia.name })).toBeTruthy();
    expect(screen.getByRole("link", { name: vera.name })).toBeTruthy();
    await user.selectOptions(
      screen.getByLabelText("Опыт по виду аудита"),
      kind,
    );
    expect(screen.queryByRole("link", { name: vera.name })).toBeNull();
    expect(screen.getByRole("link", { name: dan.name })).toBeTruthy();
    await user.click(screen.getByLabelText("Только с опытом руководства"));
    expect(screen.queryByRole("link", { name: dan.name })).toBeNull();
    expect(screen.getByRole("link", { name: alia.name })).toBeTruthy();
  });

  it("раскрывает число в отчёте до двух завершённых аудитов и возвращается из дела с теми же фильтрами", async () => {
    const user = userEvent.setup();
    open("/workforce/reports");
    await screen.findByRole("heading", { name: "Отчёт об участии" });
    await user.selectOptions(
      screen.getByLabelText("Период"),
      screen.getByRole("option", { name: "Произвольный период" }),
    );
    date("Дата начала", "2026-04-01");
    date("Дата окончания", "2026-04-30");
    await user.selectOptions(screen.getByLabelText("Подразделение"), alia.unit);
    const row = screen.getByRole("row", { name: new RegExp(alia.name) });
    await user.click(
      within(row).getByRole("button", { name: /Завершённые аудиты: 2/ }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /Завершённые аудиты/i,
    });
    const proofLinks = within(dialog).getAllByRole("link");
    expect(proofLinks.map((link) => link.getAttribute("href")).sort()).toEqual(
      [`/workforce/cases/${first.id}`, `/workforce/cases/${last.id}`].sort(),
    );
    await user.click(
      within(dialog).getByRole("link", { name: new RegExp(first.number) }),
    );
    await screen.findByRole("heading", { name: first.title });
    await user.click(screen.getByRole("link", { name: "К отчёту об участии" }));
    const restored = await screen.findByRole("dialog", {
      name: /Завершённые аудиты/i,
    });
    await user.click(
      within(restored).getByRole("button", { name: "Закрыть окно" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      (screen.getByLabelText("Дата начала") as HTMLInputElement).value,
    ).toBe("2026-04-01");
    expect(
      (screen.getByLabelText("Дата окончания") as HTMLInputElement).value,
    ).toBe("2026-04-30");
    expect(
      (screen.getByLabelText("Подразделение") as HTMLSelectElement).value,
    ).toBe(alia.unit);
    expect(
      screen.queryByRole("row", { name: new RegExp(dan.name) }),
    ).toBeNull();
  });
});
