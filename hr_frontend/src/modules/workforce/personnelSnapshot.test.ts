import { describe, expect, it } from "vitest";
import { createDemo } from "./data";
import { parseSnapshot } from "./snapshot";

const asOf = "2026-11-30";
const auditors = ["a", "b", "c"].map((id) => ({
  id,
  name: "Однофамилец",
  unit: "Подразделение",
  position: "Аудитор",
}));
function read(personnel?: unknown) {
  return parseSnapshot({
    version: 1,
    asOf,
    data: {
      auditors,
      cases: [],
      approvals: [],
      ...(personnel !== undefined && { personnel }),
    },
  }).data;
}
const packet = (profiles: unknown) => ({ asOf: "2026-11-01", profiles });
const profile = (attributes: Record<string, unknown>) =>
  packet([{ auditorId: "b", ...attributes }]);

describe("кадровая часть снимка SAQ", () => {
  it("различает отсутствие источника, пустую поставку и неполный профиль, сохраняя всех аудиторов", () => {
    expect(read()).not.toHaveProperty("personnel");
    expect(read(packet([])).personnel).toEqual(packet([]));
    const profiles = [{ auditorId: "b" }, { auditorId: "c", education: [] }];
    expect(read(packet(profiles))).toEqual({
      auditors,
      cases: [],
      approvals: [],
      personnel: packet(profiles),
    });
  });

  it("соединяет только по ID, возвращает только аналитические поля и сохраняет разные образования одного направления", () => {
    const source = packet([
      {
        auditorId: "b",
        region: " Область  Абай ",
        document: "не передавать",
        iin: "не передавать",
        education: [
          {
            field: " Право ",
            specialty: "Публичное  право",
            level: "Магистратура",
            diploma: "не передавать",
          },
          {
            field: "право",
            specialty: "Публичное право",
            level: "МАГИСТРАТУРА",
          },
          { field: "Право", specialty: "Юриспруденция", level: "Бакалавриат" },
        ],
      },
      {
        auditorId: "a",
        region: "область абай",
        education: [{ field: "ПРАВО" }],
      },
    ]);
    const expected = packet([
      {
        auditorId: "b",
        region: "Область Абай",
        education: [
          {
            field: "Право",
            specialty: "Публичное право",
            level: "Магистратура",
          },
          { field: "Право", specialty: "Юриспруденция", level: "Бакалавриат" },
        ],
      },
      {
        auditorId: "a",
        region: "Область Абай",
        education: [{ field: "Право" }],
      },
    ]);
    expect(read({ ...source, orders: "не передавать" }).personnel).toEqual(
      expected,
    );
  });

  it.each<[string, unknown, string]>([
    [
      "будущая дата",
      { asOf: "2026-12-01", profiles: [] },
      "data.personnel.asOf",
    ],
    [
      "несуществующая дата",
      { asOf: "2026-02-29", profiles: [] },
      "data.personnel.asOf",
    ],
    ["битый блок", null, "data.personnel"],
    ["битый список", packet({}), "data.personnel.profiles"],
    [
      "неподтверждённый ID",
      profile({ auditorId: "Однофамилец" }),
      "profiles[0].auditorId",
    ],
    [
      "два профиля одного ID",
      packet([{ auditorId: "a" }, { auditorId: "a" }]),
      "profiles[1].auditorId",
    ],
    ["пустой регион", profile({ region: " " }), "profiles[0].region"],
    [
      "битая запись об образовании",
      profile({ education: [null] }),
      "education[0]",
    ],
    [
      "нет направления",
      profile({ education: [{ level: "Бакалавриат" }] }),
      "education[0].field",
    ],
    [
      "неверный формат специальности",
      profile({ education: [{ field: "Право", specialty: 8 }] }),
      "education[0].specialty",
    ],
  ])("показывает ошибку источника: %s", (_description, source, path) => {
    expect(() => read(source)).toThrow(path);
  });

  it("вымышленный пример проходит ту же проверку, что внутренний снимок", () => {
    const data = createDemo(asOf);
    expect(parseSnapshot({ version: 1, asOf, data }).data).toEqual(data);
    expect(data.personnel?.asOf).toBe("2026-11-01");
    expect(data.auditors.length).toBeGreaterThan(
      data.personnel!.profiles.length,
    );
  });
});
