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
import { exportCsv } from "../utils/csv";
import type { CaseRecord, WorkforceData } from "../modules/workforce/contracts";

vi.hoisted(() => {
  vi.stubEnv("VITE_ENABLE_LEARNING", "false");
  vi.stubEnv("VITE_WORKFORCE_SNAPSHOT_PATH", "/api/test/workforce");
});
vi.mock("../utils/csv", async (original) => ({
  ...(await original<typeof import("../utils/csv")>()),
  exportCsv: vi.fn(),
}));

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
const snapshot: WorkforceData = {
  auditors: [districtAuditor, centralAuditor],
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
    ],
  },
  cases: [shared, centralOnly, closed],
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
  });

  it("экспортирует выбранное представление и период без ФИО и не разрешает выгрузку ошибочного периода", async () => {
    const user = userEvent.setup();
    const query = new URLSearchParams({
      view: "cases",
      mode: "completed",
      from: "2026-06-01",
      to: "2026-06-01",
      region,
      field,
      module: "evga",
    });
    await open("/workforce/analytics?" + query);
    const download = () =>
      screen.getByRole<HTMLButtonElement>("button", { name: /Скачать CSV/i });
    await user.click(download());
    let [, , rows] = vi.mocked(exportCsv).mock.lastCall!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(
      expect.arrayContaining([closed.number, closed.title, 1, region, field]),
    );
    expect(rows.flat()).not.toContain(districtAuditor.name);
    expect(rows.flat()).not.toContain(centralAuditor.name);

    await user.click(screen.getByRole("button", { name: "По образованию" }));
    await user.click(download());
    [, , rows] = vi.mocked(exportCsv).mock.lastCall!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain(field);
    expect(rows[0]).not.toContain(closed.number);
    expect(rows[0]).not.toContain(districtAuditor.name);

    fireEvent.change(screen.getByLabelText("По", { exact: true }), {
      target: { value: "2026-05-31" },
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(download().disabled).toBe(true);
    await user.click(download());
    expect(exportCsv).toHaveBeenCalledTimes(2);
  });
});
