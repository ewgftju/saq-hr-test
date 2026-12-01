// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import type { CaseRecord, WorkforceData } from "../modules/workforce/contracts";

vi.hoisted(() => {
  vi.stubEnv("VITE_ENABLE_LEARNING", "false");
  vi.stubEnv("VITE_WORKFORCE_SNAPSHOT_PATH", "/api/test/workforce");
});
const region = "Тестовая область";
const central = "Центральный аппарат";
const field = "Инженерное дело";
const districtAuditor = {
  id: "r-1",
  name: "Областной Аудитор",
  unit: "Подразделение Р",
  position: "Аудитор",
};
const centralAuditor = {
  id: "c-2",
  name: "Центральный Аудитор",
  unit: "Подразделение Ц",
  position: "Аудитор",
};
const idle = {
  ...districtAuditor,
  id: "r-3",
  name: "Аудитор Без завершений",
};
const shared: CaseRecord = {
  id: "mixed",
  number: "ВГА-01",
  title: "Аудит дорожной программы",
  module: "evga",
  kind: "Аудит эффективности",
  stage: "Проведение",
  status: "active",
  start: "2026-05-01",
  end: "2026-07-31",
  objects: [{ id: "roads", name: "Управление дорог" }],
  duties: [
    { auditorId: districtAuditor.id, role: "lead" },
    { auditorId: districtAuditor.id, role: "object", objectId: "roads" },
    { auditorId: centralAuditor.id, role: "member" },
  ],
};
const centralOnly: CaseRecord = {
  ...shared,
  id: "centre",
  number: "СВА-02",
  title: "Проверка центрального органа",
  module: "sva",
  duties: [{ auditorId: centralAuditor.id, role: "lead" }],
};
const closed: CaseRecord = {
  ...shared,
  id: "closed",
  number: "ВГА-03",
  title: "Завершённый совместный аудит",
  status: "closed",
  closedOn: "2026-06-01",
};
// This audit ended in Q1 by fact, although its planned end falls in Q2.
const earlier: CaseRecord = {
  ...closed,
  id: "q1",
  number: "ВГА-04",
  title: "Аудит зимнего ремонта",
  start: "2026-02-01",
  end: "2026-05-10",
  closedOn: "2026-03-31",
  duties: [{ auditorId: districtAuditor.id, role: "member" }],
};
const otherModule: CaseRecord = {
  ...closed,
  id: "sva-closed",
  number: "СВА-05",
  title: "Аудит другого модуля того же вида",
  module: "sva",
  closedOn: "2026-05-19",
  duties: [
    { auditorId: districtAuditor.id, role: "member" },
    { auditorId: centralAuditor.id, role: "lead" },
  ],
};
const snapshot: WorkforceData = {
  auditors: [districtAuditor, centralAuditor, idle],
  personnel: {
    asOf: "2026-06-01",
    profiles: [
      {
        auditorId: districtAuditor.id,
        region,
        education: [
          { field, specialty: "Автомобильные дороги" },
          { field, specialty: "Строительство" },
        ],
      },
      {
        auditorId: centralAuditor.id,
        region: central,
        education: [{ field: "Право" }],
      },
      { auditorId: idle.id, region, education: [{ field: "Право" }] },
    ],
  },
  cases: [shared, centralOnly, closed, earlier, otherModule],
  approvals: [],
};

async function open(path: string, personnel = true) {
  const data = structuredClone(snapshot);
  if (!personnel) delete data.personnel;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ version: 1, asOf: "2026-06-05", data }),
    })),
  );
  window.history.replaceState(null, "", path);
  render(<App />);
  await screen.findByRole("heading", { name: "Кадровая аналитика", level: 1 });
}
function regionSelect() {
  return screen.getByRole<HTMLSelectElement>("combobox", {
    name: "Регион службы",
  });
}

function backToExperience() {
  const name = /вернуться к анализу опыта/i;
  return (
    screen.queryByRole("link", { name }) ?? screen.getByRole("button", { name })
  );
}

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Сквозные сценарии кадровой аналитики", () => {
  it("из региона раскрывает участников выбранного среза и возвращает из дела в тот же срез", async () => {
    const user = userEvent.setup();
    await open("/workforce/analytics");
    const regionRow = screen.getByRole("row", { name: new RegExp(region) });
    await user.click(
      within(regionRow).getByRole("button", { name: new RegExp(region) }),
    );
    expect(regionSelect().value).toBe(region);
    expect(new URLSearchParams(window.location.search).get("view")).toBe(
      "cases",
    );
    expect(screen.queryByText(centralOnly.title)).toBeNull();

    const from = window.location.pathname + window.location.search;
    await user.click(screen.getByText(shared.title, { exact: true }));
    const team = within(
      screen.getByRole("table", {
        name: `Участники мероприятия «${shared.title}»`,
      }),
    );
    expect(
      team.getAllByRole("link", { name: districtAuditor.name }),
    ).toHaveLength(1);
    expect(team.queryByRole("link", { name: centralAuditor.name })).toBeNull();
    expect(team.getByText(field)).toBeTruthy();
    await user.click(team.getByRole("link", { name: districtAuditor.name }));
    const profile = within(
      await screen.findByRole("region", { name: "Кадровые сведения" }),
    );
    expect(profile.getByText(region)).toBeTruthy();
    expect(profile.getByText("Автомобильные дороги")).toBeTruthy();
    expect(profile.getByText("Строительство")).toBeTruthy();
    // Both degrees are visible on the profile, while the team lists this auditor once.
    expect(profile.getAllByText(field)).toHaveLength(2);
    expect(profile.getByText("01.06.2026").getAttribute("datetime")).toBe(
      "2026-06-01",
    );

    await user.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: /кадров.*аналитик/i,
      }),
    );
    await screen.findByRole("heading", {
      name: "Кадровая аналитика",
      level: 1,
    });
    expect(window.location.pathname + window.location.search).toBe(from);
    await user.click(screen.getByText(shared.title, { exact: true }));
    await user.click(
      screen.getByRole("link", { name: `Карточка дела ${shared.number}` }),
    );
    await screen.findByRole("heading", { name: shared.title, level: 1 });
    // In the full case card, the other region's member is still part of the group.
    expect(
      screen.getByRole("link", { name: centralAuditor.name }),
    ).toBeTruthy();
    await user.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: /кадров.*аналитик/i,
      }),
    );
    await screen.findByRole("heading", {
      name: "Кадровая аналитика",
      level: 1,
    });
    expect(window.location.pathname + window.location.search).toBe(from);
    expect(regionSelect().value).toBe(region);
  });

  it("показывает назначения SAQ без кадрового среза и не подставляет демонстрационные профили", async () => {
    const user = userEvent.setup();
    await open("/workforce/analytics", false);
    expect(
      screen.queryByText("Демонстрационные данные", { exact: false }),
    ).toBeNull();
    expect(
      within(regionSelect()).queryByRole("option", { name: region }),
    ).toBeNull();
    expect(
      within(regionSelect()).getByRole("option", { name: "Регион не указан" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "По мероприятиям" }));
    expect(screen.getByText(shared.title, { exact: true })).toBeTruthy();
    expect(screen.getByText(centralOnly.title, { exact: true })).toBeTruthy();
    expect(screen.queryByText(closed.title, { exact: true })).toBeNull();
    await user.click(screen.getByRole("button", { name: "По образованию" }));
    expect(
      screen.getByRole("row", { name: /Направление не указано/ }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("row", { name: /Инженерное дело|Право/ }),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Анализ опыта" }));
    const matrix = within(
      await screen.findByRole("table", {
        name: "Образование и виды мероприятий",
      }),
    );
    expect(
      matrix.getByRole("button", {
        name: "Открыть дела: Направление не указано, ЭВГА, Аудит эффективности. Мероприятий: 2",
      }),
    ).toBeTruthy();
    expect(
      matrix.queryByRole("row", { name: /Инженерное дело|Право/ }),
    ).toBeNull();
  });

  it("по образованию отличает два дела от одного аудитора и раскрывает только выбранный вид и модуль", async () => {
    const user = userEvent.setup();
    const params = new URLSearchParams({
      view: "experience",
      from: "2026-03-01",
      to: "2026-06-01",
      region,
    });
    await open("/workforce/analytics?" + params);
    await screen.findByRole("heading", {
      name: "Образование и виды мероприятий",
    });
    expect(
      screen.queryByRole("button", { name: /CSV|Скачать|Выгрузить/i }),
    ).toBeNull();
    const noCases = within(screen.getByRole("row", { name: /^Право / }));
    expect(noCases.getAllByRole("cell", { name: "0" })).toHaveLength(2);
    const matrixMetrics = within(
      screen.getByRole("group", { name: "Что считать в матрице" }),
    );
    const cell = "Открыть дела: " + field + ", ЭВГА, " + closed.kind;
    expect(
      screen.getByRole("button", {
        name: new RegExp(cell + ".*Мероприятий: 2"),
      }),
    ).toBeTruthy();
    await user.click(matrixMetrics.getByRole("button", { name: "Аудиторы" }));
    await user.click(
      screen.getByRole("button", { name: new RegExp(cell + ".*Аудиторов: 1") }),
    );
    await screen.findByRole("heading", { name: "Мероприятия и состав групп" });
    expect(regionSelect().value).toBe(region);
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", {
        name: "Направление образования",
      }).value,
    ).toBe(field);
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", { name: "Модуль" }).value,
    ).toBe("evga");
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", {
        name: "Вид мероприятия",
      }).value,
    ).toBe(closed.kind);
    expect(screen.getByText(earlier.title)).toBeTruthy();
    expect(screen.queryByText(otherModule.title)).toBeNull();
    expect(screen.queryByText(shared.title)).toBeNull();
    await user.click(screen.getByText(closed.title));
    const members = within(
      screen.getByRole("table", {
        name: `Участники мероприятия «${closed.title}»`,
      }),
    );
    expect(
      members.getAllByRole("link", { name: districtAuditor.name }),
    ).toHaveLength(1);
    expect(
      members.queryByRole("link", { name: centralAuditor.name }),
    ).toBeNull();
    await user.click(backToExperience());
    await screen.findByRole("heading", {
      name: "Образование и виды мероприятий",
    });
    expect(
      within(screen.getByRole("group", { name: "Что считать в матрице" }))
        .getByRole("button", { name: "Аудиторы" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    // The filters added by the drill should not replace the user's original selection.
    expect(regionSelect().value).toBe(region);
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", {
        name: "Направление образования",
      }).value,
    ).toBe("");
    expect(
      screen.getByRole<HTMLSelectElement>("combobox", { name: "Модуль" }).value,
    ).toBe("");
    expect(
      screen.getByLabelText<HTMLInputElement>("С", { exact: true }).value,
    ).toBe("2026-03-01");
    expect(
      screen.getByLabelText<HTMLInputElement>("По", { exact: true }).value,
    ).toBe("2026-06-01");
    fireEvent.change(screen.getByLabelText("По", { exact: true }), {
      target: { value: "2026-02-28" },
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Образование и виды мероприятий" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /CSV|Скачать|Выгрузить/i }),
    ).toBeNull();
  });
  it("показывает опыт каждого сотрудника, нули и дела, в которых он действительно руководил", async () => {
    const user = userEvent.setup();
    await open(
      "/workforce/analytics?" +
        new URLSearchParams({ view: "experience", region }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: "По сотрудникам",
      }),
    );
    await screen.findByRole("heading", { name: "Опыт по сотрудникам" });
    const group = screen.getByRole("combobox", { name: "Опыт за период" });
    await user.selectOptions(group, "none");
    expect(screen.getByRole("link", { name: idle.name })).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: districtAuditor.name }),
    ).toBeNull();
    await user.selectOptions(group, "all");
    const search = screen.getByRole<HTMLInputElement>("searchbox", {
      name: "Поиск по ФИО",
    });
    await user.type(search, "Облас");
    expect(screen.queryByRole("link", { name: idle.name })).toBeNull();
    expect(
      screen.queryByRole("link", { name: centralAuditor.name }),
    ).toBeNull();
    const row = within(
      screen.getByRole("row", { name: new RegExp(districtAuditor.name) }),
    );
    expect(
      row.getByRole("button", {
        name: `Завершённые мероприятия: ${districtAuditor.name}, 3`,
      }),
    ).toBeTruthy();
    expect(
      row.getByRole("button", {
        name: `Виды мероприятий: ${districtAuditor.name}, 2`,
      }),
    ).toBeTruthy();
    expect(
      row.getByRole("button", {
        name: `Последнее завершение: ${districtAuditor.name}, 01.06.2026`,
      }),
    ).toBeTruthy();
    await user.click(
      row.getByRole("button", {
        name: `Мероприятия под руководством сотрудника: ${districtAuditor.name}, 1`,
      }),
    );
    const evidence = within(
      screen.getByRole("region", {
        name: `Мероприятия под руководством сотрудника: ${districtAuditor.name}`,
      }),
    );
    expect(evidence.getAllByRole("link")).toHaveLength(1);
    expect(
      evidence.getByText(/Руководитель группы; Ответственный за объект/),
    ).toBeTruthy();
    await user.click(
      evidence.getByRole("link", { name: new RegExp(closed.title) }),
    );
    await screen.findByRole("heading", { name: closed.title, level: 1 });
    await user.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: "Кадровая аналитика",
      }),
    );
    await screen.findByRole("heading", { name: "Опыт по сотрудникам" });
    expect(regionSelect().value).toBe(region);
    expect(
      screen.getByRole<HTMLInputElement>("searchbox", { name: "Поиск по ФИО" })
        .value,
    ).toBe("Облас");
    expect(
      screen.getByRole("region", {
        name: `Мероприятия под руководством сотрудника: ${districtAuditor.name}`,
      }),
    ).toBeTruthy();
  });

  it("раскрывает неполный квартал по фактической дате завершения и возвращает исходный период", async () => {
    const user = userEvent.setup();
    const query = new URLSearchParams({
      view: "experience",
      from: "2026-03-01",
      to: "2026-06-01",
      region,
    });
    await open("/workforce/analytics?" + query);
    await user.click(
      await screen.findByRole("button", { name: "По кварталам" }),
    );
    await screen.findByRole("heading", {
      name: "Завершённые мероприятия по кварталам",
    });
    const initial = window.location.pathname + window.location.search;
    await user.click(
      screen.getByRole("button", {
        name: "Показать дела: I квартал 2026",
      }),
    );
    await screen.findByRole("heading", { name: "Мероприятия и состав групп" });
    expect(
      screen.getByLabelText<HTMLInputElement>("С", { exact: true }).value,
    ).toBe("2026-03-01");
    expect(
      screen.getByLabelText<HTMLInputElement>("По", { exact: true }).value,
    ).toBe("2026-03-31");
    expect(regionSelect().value).toBe(region);
    expect(screen.queryByText(closed.title)).toBeNull();
    expect(screen.queryByText(otherModule.title)).toBeNull();
    await user.click(screen.getByText(earlier.title));
    await user.click(
      screen.getByRole("link", { name: `Карточка дела ${earlier.number}` }),
    );
    await screen.findByRole("heading", { name: earlier.title, level: 1 });
    await user.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: "Кадровая аналитика",
      }),
    );
    await screen.findByRole("heading", { name: "Мероприятия и состав групп" });
    await user.click(backToExperience());
    await screen.findByRole("heading", {
      name: "Завершённые мероприятия по кварталам",
    });
    expect(window.location.pathname + window.location.search).toBe(initial);
    expect(
      screen.getByLabelText<HTMLInputElement>("По", { exact: true }).value,
    ).toBe("2026-06-01");
  });
});
