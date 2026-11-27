import { afterEach, describe, expect, it, vi } from "vitest";
import type { CaseRecord, Duty, DutyRow, WorkforceData } from "./contracts";
import { createDemo } from "./data";
import {
  assignmentSpan,
  currentDuties,
  formatDay,
  historyDuties,
  offsetDay,
  overdueOpen,
  overlaps,
  reportEvidence,
  today,
  upcomingDuties,
  validRange,
} from "./domain";

const a = "person-a";
const b = "person-b";
const lead: Duty = { auditorId: a, role: "lead" };
const member: Duty = { auditorId: a, role: "member" };
const obj = (objectId: string, auditorId = a): Duty => ({
  auditorId,
  role: "object",
  objectId,
});
const objects = ["x", "y", "z"].map((id) => ({ id, name: `Объект ${id}` }));
const span = (from: string, to = from) => ({ from, to });
const ids = (rows: DutyRow[]) => rows.map((r) => r.record.id).sort();
const on = "2026-07-15";
const month = span("2026-07-01", "2026-07-31");

function record(id: string, patch: Partial<CaseRecord> = {}): CaseRecord {
  return {
    id,
    number: id,
    title: id,
    module: "evga",
    kind: "Аудит соответствия",
    stage: "Проведение аудита",
    status: "active",
    start: "2026-06-01",
    end: "2026-07-25",
    objects,
    duties: [member],
    ...patch,
  };
}
function data(...cases: CaseRecord[]): WorkforceData {
  return { auditors: [], cases, approvals: [] };
}
function closed(
  id: string,
  closedOn: string,
  patch: Partial<CaseRecord> = {},
): CaseRecord {
  return record(id, { status: "closed", closedOn, ...patch });
}

describe("календарные дни", () => {
  afterEach(() => vi.useRealTimers());
  it("переключает дату в полночь Алматы независимо от часового пояса браузера", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T18:59:59Z"));
    expect(today()).toBe("2026-06-30");
    vi.setSystemTime(new Date("2026-06-30T19:00:00Z"));
    expect(today()).toBe("2026-07-01");
  });
  it("принимает однодневный интервал, проверяет реальные календарные дни и границу года", () => {
    expect(validRange(span("2024-02-29"))).toBe(true);
    expect(offsetDay("2024-03-01", -1)).toBe("2024-02-29");
    expect(offsetDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(formatDay("2026-01-08")).toBe("08.01.2026");
    for (const invalid of [
      span("2025-02-29"),
      span("2026-04-31"),
      span("2026-1-03"),
      span("", on),
      span(on, "2026-06-12"),
    ]) {
      expect(validRange(invalid)).toBe(false);
    }
    expect(formatDay("")).toBe("—");
    expect(() => offsetDay("2025-02-29", 1)).toThrow(RangeError);
  });
});

describe("действующие и плановые назначения", () => {
  it("учитывает только активное дело, наступивший старт и незавершившееся личное участие", () => {
    const snapshot = data(
      record("active"),
      record("overdue", { end: "2026-07-10" }),
      record("last-day", { duties: [{ ...member, to: on }] }),
      record("starts-today", { duties: [{ ...member, from: on }] }),
      record("released", {
        end: "2026-07-10",
        duties: [{ ...member, to: "2026-07-08" }],
      }),
      record("starts-later", { duties: [{ ...member, from: "2026-07-16" }] }),
      record("future-case", { start: "2026-07-18" }),
      record("planned", { status: "planned" }),
      record("paused", { status: "paused" }),
      record("cancelled", { status: "cancelled" }),
      closed("closed", on),
      record("other", { duties: [{ ...member, auditorId: b }] }),
    );
    expect(ids(currentDuties(snapshot, a, on))).toEqual([
      "active",
      "last-day",
      "overdue",
      "starts-today",
    ]);
    expect(ids(upcomingDuties(snapshot, a, on))).toEqual([
      "future-case",
      "planned",
      "starts-later",
    ]);
  });

  it("применяет личные границы включительно и не расходует время всего дела", () => {
    const assigned = { ...member, from: "2026-07-17", to: "2026-07-20" };
    const planned = record("planned", {
      status: "planned",
      start: on,
      end: "2026-08-01",
      duties: [assigned],
    });
    const snapshot = data(planned);
    expect(assignmentSpan(planned, assigned)).toEqual(
      span("2026-07-17", "2026-07-20"),
    );
    expect(overlaps(snapshot, a, span(on, "2026-07-16"), on)).toHaveLength(0);
    expect(overlaps(snapshot, a, span("2026-07-17"), on)).toHaveLength(1);
    expect(overlaps(snapshot, a, span("2026-07-20"), on)).toHaveLength(1);
    expect(
      overlaps(snapshot, a, span("2026-07-21", "2026-07-30"), on),
    ).toHaveLength(0);
  });

  it("не объявляет свободным после истекшего плана, но не продлевает отдельную дату выхода", () => {
    const snapshot = data(
      record("unconfirmed", { end: "2026-07-14" }),
      record("released", {
        end: "2026-07-14",
        duties: [{ ...member, to: "2026-07-14" }],
      }),
      record("ends-today", { end: on }),
      record("future-end", { end: "2026-07-18" }),
      record("old-plan", { status: "planned", end: "2026-07-10" }),
    );
    expect(overdueOpen(snapshot.cases[0], member, on)).toBe(true);
    expect(
      overdueOpen(snapshot.cases[1], snapshot.cases[1].duties[0], on),
    ).toBe(false);
    expect(overdueOpen(snapshot.cases[2], member, on)).toBe(false);
    expect(ids(overlaps(snapshot, a, span("2026-07-16"), on))).toEqual([
      "future-end",
      "unconfirmed",
    ]);
    expect(
      ids(overlaps(snapshot, a, span("2026-09-01", "2026-09-12"), on)),
    ).toEqual(["unconfirmed"]);
    expect(overlaps(snapshot, a, span("2026-05-01"), on)).toHaveLength(0);
  });

  it("согласование, пауза, отмена и завершение не создают пересечений; отдельные роли сохраняются", () => {
    const snapshot = data(
      record("work", { duties: [lead, lead, obj("x")] }),
      record("paused", { status: "paused" }),
      record("cancelled", { status: "cancelled" }),
      closed("done", on),
      record("others", { duties: [{ ...member, auditorId: b }] }),
    );
    snapshot.approvals.push({
      id: "sign",
      caseId: "others",
      auditorId: a,
      due: on,
      title: "Согласовать",
      status: "pending",
    });
    expect(overlaps(snapshot, a, span(on), on).map((r) => r.duty.role)).toEqual(
      ["lead", "object"],
    );
    expect(currentDuties(snapshot, a, on)).toHaveLength(2);
    expect(overlaps(snapshot, a, span(on, "2026-07-01"), on)).toHaveLength(0);
  });
});

describe("подтвержденные показатели за период", () => {
  const evga = closed("ev-1", "2026-07-01", {
    end: "2026-06-29",
    duties: [
      lead,
      lead,
      member,
      obj("x"),
      obj("x"),
      obj("y"),
      obj("z", b),
      { ...member, objectId: "z" },
      { auditorId: a, role: "object" },
      obj("unlisted"),
    ],
  });
  const sva = closed("sv-1", "2026-07-31", {
    module: "sva",
    number: evga.number,
    end: "2026-08-03",
    duties: [
      { ...member, from: "2026-06-05", to: "2026-06-06" },
      obj("x"),
      { ...lead, auditorId: b },
    ],
  });
  const profile = closed("pc-1", "2026-07-13", {
    module: "pc",
    duties: [lead, member, obj("x")],
  });
  const others = closed("sign-only", on, {
    duties: [{ ...lead, auditorId: b }, obj("z", b)],
  });
  const snapshot = data(
    evga,
    sva,
    profile,
    others,
    closed("before", "2026-06-30", { end: on }),
    closed("after", "2026-08-01", { end: on }),
    record("future-assignment", {
      status: "closed",
      closedOn: on,
      duties: [{ ...lead, from: "2026-07-17" }],
    }),
    record("active-with-date", { status: "active", closedOn: on }),
    record("paused", { status: "paused", closedOn: on }),
    record("planned", { status: "planned", closedOn: on }),
    record("cancelled", { status: "cancelled", closedOn: on }),
    record("no-fact", { status: "closed", end: on }),
  );
  snapshot.approvals.push({
    id: "approval",
    auditorId: a,
    caseId: "sign-only",
    title: "Согласовать",
    due: on,
    status: "done",
  });

  it("считает июль по факту закрытия на обеих границах, дедуплицирует дело при нескольких ролях и отличает одинаковые номера", () => {
    const audits = reportEvidence(snapshot, a, "audits", month);
    expect(audits.map((e) => e.record.id)).toEqual(["sv-1", "ev-1"]);
    expect(
      reportEvidence(snapshot, a, "audits", span("2026-07-01")).map(
        (e) => e.record.id,
      ),
    ).toEqual(["ev-1"]);
    expect(
      reportEvidence(snapshot, a, "audits", span("2026-07-31")).map(
        (e) => e.record.id,
      ),
    ).toEqual(["sv-1"]);
  });

  it("считает руководством только роль в завершенном ЭВГА/СВА; любую роль в завершенном ПК считает одной проверкой", () => {
    expect(
      reportEvidence(snapshot, a, "led", month).map((e) => e.record.id),
    ).toEqual(["ev-1"]);
    expect(
      reportEvidence(snapshot, a, "checks", month).map((e) => e.record.id),
    ).toEqual(["pc-1"]);
    expect(
      reportEvidence(snapshot, b, "led", month).map((e) => e.record.id),
    ).toEqual(["sv-1", "sign-only"]);
  });

  it("считает объект в каждом деле отдельно и только при явном персональном закреплении существующего объекта", () => {
    expect(
      reportEvidence(snapshot, a, "objects", month).map((e) => [
        e.record.id,
        e.objectId,
      ]),
    ).toEqual([
      ["sv-1", "x"],
      ["ev-1", "x"],
      ["ev-1", "y"],
    ]);
    expect(
      reportEvidence(snapshot, b, "objects", month).map((e) => [
        e.record.id,
        e.objectId,
      ]),
    ).toEqual([
      ["sign-only", "z"],
      ["ev-1", "z"],
    ]);
    expect(reportEvidence(snapshot, "reviewer-only", "objects", month)).toEqual(
      [],
    );
  });

  it("показывает в истории только фактически завершившиеся к дате дела, включая проверки и роль только по объекту", () => {
    const objectOnly = closed("object-only", "2026-07-04", {
      duties: [obj("y")],
    });
    const d = data(
      sva,
      objectOnly,
      profile,
      record("silent", { status: "closed" }),
    );
    expect(ids(historyDuties(d, a, "2026-07-14"))).toEqual([
      "object-only",
      "pc-1",
      "pc-1",
      "pc-1",
    ]);
    expect(
      reportEvidence(d, a, "audits", month).map((e) => e.record.id),
    ).toEqual(["sv-1", "object-only"]);
    expect(reportEvidence(d, a, "audits", span("2026-07-99"))).toEqual([]);
  });
});

describe("учебный снимок", () => {
  it("воспроизводим, не разделяет изменяемые записи и переносит сценарии на заданную дату", () => {
    const a = createDemo("2026-11-27");
    const b = createDemo("2026-11-27");
    expect(b).toEqual(a);
    a.cases[0].objects[0].name = "Изменено";
    expect(b.cases[0].objects[0].name).not.toBe("Изменено");
    for (const asOf of ["2026-01-01", "2026-11-27"]) {
      const snapshot = createDemo(asOf);
      expect(snapshot.auditors.length).toBeGreaterThanOrEqual(14);
      expect(
        new Set(snapshot.auditors.map((x) => x.unit)).size,
      ).toBeGreaterThanOrEqual(3);
      expect(new Set(snapshot.cases.map((x) => x.module))).toEqual(
        new Set(["evga", "sva", "pc"]),
      );
      const quarters = new Set(
        snapshot.cases.flatMap((c) =>
          c.closedOn
            ? [
                `${c.closedOn.slice(0, 4)}-${Math.floor((+c.closedOn.slice(5, 7) - 1) / 3)}`,
              ]
            : [],
        ),
      );
      expect(quarters.size).toBeGreaterThanOrEqual(5);
      const nextWeek = span(offsetDay(asOf, 1), offsetDay(asOf, 7));
      expect(
        overlaps(snapshot, "aud-05", nextWeek, asOf).some((r) =>
          overdueOpen(r.record, r.duty, asOf),
        ),
      ).toBe(true);
      expect(overlaps(snapshot, "aud-08", nextWeek, asOf)).toHaveLength(0);
      expect(
        reportEvidence(
          snapshot,
          "aud-08",
          "audits",
          span(offsetDay(asOf, -365), asOf),
        ).length,
      ).toBeGreaterThan(0);
      expect(
        snapshot.approvals.filter(
          (ap) => ap.auditorId === "aud-16" && ap.status === "pending",
        ).length,
      ).toBeGreaterThan(0);
      expect(currentDuties(snapshot, "aud-16", asOf)).toEqual([]);
      expect(
        reportEvidence(
          snapshot,
          "aud-16",
          "audits",
          span(offsetDay(asOf, -500), asOf),
        ),
      ).toEqual([]);
    }
  });
});
