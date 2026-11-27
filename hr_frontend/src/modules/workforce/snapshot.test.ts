import { describe, expect, it } from "vitest";
import { parseSnapshot } from "./snapshot";

function sample() {
  return {
    version: 1,
    asOf: "2024-03-01",
    data: {
      auditors: [
        { id: "a", name: "Аудитор А", unit: "Группа 1", position: "Аудитор" },
      ],
      cases: [
        {
          id: "c",
          number: "Д-1",
          title: "Учебный аудит",
          module: "evga",
          kind: "Аудит",
          stage: "Итоги",
          status: "closed",
          start: "2024-02-26",
          end: "2024-03-01",
          closedOn: "2024-02-29",
          objects: [{ id: "o", name: "Учебный объект" }],
          duties: [
            {
              auditorId: "a",
              role: "object",
              objectId: "o",
              from: "2024-02-26",
              to: "2024-02-29",
            },
          ],
        },
      ],
      approvals: [
        {
          id: "s",
          caseId: "c",
          auditorId: "a",
          title: "Согласование",
          due: "2024-02-29",
          status: "done",
        },
      ],
    },
  };
}
type Sample = ReturnType<typeof sample>;

describe("parseSnapshot", () => {
  it("accepts a leap day, preserves links and returns only projection fields", () => {
    const { asOf, data } = sample();
    const c = data.cases[0];
    const raw = {
      version: 1,
      asOf,
      metadata: "лишнее",
      data: {
        ...data,
        attachment: "лишнее",
        auditors: [{ ...data.auditors[0], phone: "лишнее" }],
        cases: [
          {
            ...c,
            body: "лишнее",
            objects: [{ ...c.objects[0], document: "лишнее" }],
            duties: [{ ...c.duties[0], notes: "лишнее" }],
          },
        ],
        approvals: [{ ...data.approvals[0], comments: "лишнее" }],
      },
    };
    expect(parseSnapshot(raw)).toEqual({ asOf, data });
  });

  it("allows an empty projection and keeps an unknown actual closing date absent", () => {
    const v = sample();
    const data = { auditors: [], cases: [], approvals: [] };
    expect(parseSnapshot({ ...v, data })).toEqual({ asOf: v.asOf, data });
    Reflect.deleteProperty(v.data.cases[0], "closedOn");
    const record = parseSnapshot(v).data.cases[0];
    expect(record.status).toBe("closed");
    expect(record).not.toHaveProperty("closedOn");
  });

  it("scopes object IDs to their case and allows separate people with the same name", () => {
    const v = sample();
    v.data.cases.push({ ...v.data.cases[0], id: "c2" });
    v.data.auditors.push({ ...v.data.auditors[0], id: "a2" });
    expect(parseSnapshot(v).data).toEqual(v.data);
    v.data.cases[1] = { ...v.data.cases[1], objects: [] };
    expect(() => parseSnapshot(v)).toThrow("data.cases[1].duties[0].objectId");
  });

  it.each<[string, (s: Sample) => void]>([
    [
      "version",
      (v) => {
        v.version = 2;
      },
    ],
    [
      "asOf",
      (v) => {
        v.asOf = "2023-02-29";
      },
    ],
    [
      "data.auditors[0].position",
      (v) => {
        v.data.auditors[0].position = " ";
      },
    ],
    [
      "data.cases[0].end",
      (v) => {
        v.data.cases[0].end = "2024-02-25";
      },
    ],
    [
      "data.cases[0].duties[0]",
      (v) => {
        v.data.cases[0].duties[0].from = "2024-03-02";
      },
    ],
    [
      "data.cases[0].duties[0]",
      (v) => {
        Reflect.deleteProperty(v.data.cases[0].duties[0], "to");
        v.data.cases[0].duties[0].from = "2024-03-02";
      },
    ],
    [
      "data.cases[0].module",
      (v) => {
        v.data.cases[0].module = "other";
      },
    ],
    [
      "data.cases[0].status",
      (v) => {
        v.data.cases[0].status = "черновик";
      },
    ],
    [
      "data.cases[0].closedOn",
      (v) => {
        v.data.cases[0].closedOn = "2024-03-02";
      },
    ],
    [
      "data.cases[0].duties[0].role",
      (v) => {
        v.data.cases[0].duties[0].role = "owner";
      },
    ],
    [
      "data.cases[0].duties[0].auditorId",
      (v) => {
        v.data.cases[0].duties[0].auditorId = "нет";
      },
    ],
    [
      "data.cases[0].duties[0].objectId",
      (v) => {
        Reflect.deleteProperty(v.data.cases[0].duties[0], "objectId");
      },
    ],
    [
      "data.approvals[0].auditorId",
      (v) => {
        v.data.approvals[0].auditorId = "нет";
      },
    ],
    [
      "data.approvals[0].caseId",
      (v) => {
        v.data.approvals[0].caseId = "нет";
      },
    ],
    [
      "data.approvals[0].status",
      (v) => {
        v.data.approvals[0].status = "unknown";
      },
    ],
    [
      "data.auditors[1].id",
      (v) => {
        v.data.auditors.push(v.data.auditors[0]);
      },
    ],
    [
      "data.cases[1].id",
      (v) => {
        v.data.cases.push(v.data.cases[0]);
      },
    ],
    [
      "data.cases[0].objects[1].id",
      (v) => {
        v.data.cases[0].objects.push(v.data.cases[0].objects[0]);
      },
    ],
    [
      "data.approvals[1].id",
      (v) => {
        v.data.approvals.push(v.data.approvals[0]);
      },
    ],
  ])("rejects a bad snapshot and identifies %s", (field, change) => {
    const v = sample();
    change(v);
    expect(() => parseSnapshot(v)).toThrow(field);
  });
});
