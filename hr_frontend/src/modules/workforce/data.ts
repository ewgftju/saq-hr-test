import type {
  Auditor,
  CaseRecord,
  CaseState,
  Duty,
  DutyRole,
  ModuleId,
  PersonnelEducation,
  PersonnelProfile,
  PersonnelSnapshot,
  WorkforceData,
} from "./contracts";
import { offsetDay, validRange } from "./domain";

// Fictional records in the common read model; no connection to a personnel or audit system.
const units = [
  "Управление аудита эффективности",
  "Управление аудита соответствия",
  "Служба внутреннего аудита",
  "Управление профконтроля",
  "ДВГА по Карагандинской области",
  "ДВГА по области Абай",
];
const staff: [string, number, string][] = [
  ["Айтбаева Лейла", 0, "Главный аудитор"],
  ["Аманбеков Еркин", 0, "Старший аудитор"],
  ["Баймуратова Назым", 4, "Аудитор"],
  ["Бектасов Ильяс", 4, "Главный аудитор"],
  ["Даулетова Мариям", 1, "Главный аудитор"],
  ["Елеусизов Нурислам", 1, "Старший аудитор"],
  ["Жаксылыкова Сауле", 5, "Аудитор"],
  ["Ибрагимов Ринат", 5, "Старший аудитор"],
  ["Касенова Малика", 2, "Главный аудитор"],
  ["Мусабеков Даниял", 2, "Аудитор"],
  ["Нарымова Ажар", 2, "Старший аудитор"],
  ["Оразбеков Тимур", 2, "Старший аудитор"],
  ["Рахметова Инжу", 3, "Главный эксперт"],
  ["Сабитов Арсен", 3, "Ведущий эксперт"],
  ["Таженова Жанель", 3, "Эксперт"],
  ["Утеуова Дамира", 3, "Руководитель управления"],
];

const objectNames = {
  roads: "Дирекция дорожных программ",
  infrastructure: "Центр инфраструктурных проектов",
  services: "Дирекция районных услуг",
  procurement: "Центр закупок и снабжения",
  schools: "Служба школьной инфраструктуры",
  equipment: "Центр оснащения учреждений",
  utilities: "Дирекция коммунальных сетей",
  logistics: "Центр транспортного обеспечения",
  assets: "Служба учёта имущества",
  finance: "Центр бюджетного учёта",
  digital: "Дирекция цифровых сервисов",
  projects: "Центр социальных программ",
} as const;
type ObjectKey = keyof typeof objectNames;
type Bounds = { from?: number; to?: number };
type Schedule = {
  status: CaseState;
  stage: string;
  start: number;
  end: number;
  closed?: number;
};
const codes: Record<ModuleId, string> = { evga: "ЭВГА", sva: "СВА", pc: "ПК" };
const eff = "Аудит эффективности";
const compliance = "Аудит соответствия";
const financial = "Аудит финансовой отчётности";
const internal = "Внутренний аудит процессов";
const risks = "Внутренний аудит управления рисками";
const check = "Проверка профконтроля";
const auditorId = (n: number) => `aud-${String(n).padStart(2, "0")}`;

/** Fictional personnel projection. Region describes the employee, not the case or object. */
function demoPersonnel(asOf: string): PersonnelSnapshot {
  const central = "Центральный аппарат";
  const karaganda = "Карагандинская область";
  const abai = "Область Абай";
  const finance = "Финансы и учёт";
  const engineering = "Инженерное дело";
  const government = "Государственное управление";
  const law = "Право";
  const technology = "Информационные технологии";
  const degree = (
    field: string,
    specialty: string,
    level = "Бакалавриат",
  ): PersonnelEducation => ({ field, specialty, level });
  function profile(
    n: number,
    region: string | undefined,
    ...education: PersonnelEducation[]
  ): PersonnelProfile {
    return {
      auditorId: auditorId(n),
      ...(region && { region }),
      ...(education.length > 0 && { education }),
    };
  }
  return {
    asOf: asOf.slice(0, 7) + "-01",
    profiles: [
      profile(
        1,
        central,
        degree(finance, "Учёт и аудит"),
        degree(
          government,
          "Государственное и местное управление",
          "Магистратура",
        ),
      ),
      profile(2, central, degree(finance, "Финансы")),
      profile(3, karaganda, degree(engineering, "Транспортное строительство")),
      profile(4, karaganda, degree(finance, "Учёт и аудит", "Магистратура")),
      profile(
        5,
        central,
        degree(law, "Юриспруденция"),
        degree(law, "Публичное право", "Магистратура"),
      ),
      profile(6, central, degree(finance, "Финансы", "Магистратура")),
      profile(7, abai, degree(engineering, "Инженерные системы и сети")),
      profile(8, abai, degree(law, "Юриспруденция")),
      profile(
        9,
        central,
        degree(
          government,
          "Государственное и местное управление",
          "Магистратура",
        ),
      ),
      profile(10, central, degree(technology, "Информационные системы")),
      profile(11, central, degree(finance, "Учёт и аудит")),
      profile(
        12,
        central,
        degree(technology, "Информационная безопасность", "Магистратура"),
      ),
      profile(13, central, degree(finance, "Финансы")),
      profile(14, undefined, degree(law, "Юриспруденция")),
      profile(15, central),
      // No HR profile was supplied for auditor 16; the SAQ roster still includes them.
    ],
  };
}

/** Materialise a reproducible, independently editable demo snapshot at a given civil date. */
export function createDemo(asOf: string): WorkforceData {
  if (!validRange({ from: asOf, to: asOf }))
    throw new RangeError("Некорректная дата демонстрационного снимка");
  const day = (offset: number) => offsetDay(asOf, offset);
  const auditors: Auditor[] = staff.map(([name, unit, position], i) => ({
    id: auditorId(i + 1),
    name,
    unit: units[unit],
    position,
  }));
  const cases: CaseRecord[] = [];
  const duty = (
    who: number,
    role: DutyRole,
    bounds: Bounds,
    objectId?: ObjectKey,
  ): Duty => ({
    auditorId: auditorId(who),
    role,
    ...(objectId ? { objectId } : {}),
    ...(bounds.from === undefined ? {} : { from: day(bounds.from) }),
    ...(bounds.to === undefined ? {} : { to: day(bounds.to) }),
  });
  const lead = (who: number, bounds: Bounds = {}) => duty(who, "lead", bounds);
  const member = (who: number, bounds: Bounds = {}) =>
    duty(who, "member", bounds);
  const object = (who: number, key: ObjectKey, bounds: Bounds = {}) =>
    duty(who, "object", bounds, key);
  function add(
    module: ModuleId,
    seq: number,
    title: string,
    kind: string,
    schedule: Schedule,
    objects: ObjectKey[],
    duties: Duty[],
  ) {
    const start = day(schedule.start);
    cases.push({
      id: `${module}-${seq}`,
      number: `${codes[module]}-${start.slice(0, 4)}-${String(seq).padStart(3, "0")}`,
      module,
      title,
      kind,
      status: schedule.status,
      stage: schedule.stage,
      start,
      end: day(schedule.end),
      ...(schedule.closed === undefined
        ? {}
        : { closedOn: day(schedule.closed) }),
      objects: objects.map((id) => ({ id, name: objectNames[id] })),
      duties,
    });
  }
  const active = (stage: string, start: number, end: number): Schedule => ({
    status: "active",
    stage,
    start,
    end,
  });
  const planned = (start: number, end: number): Schedule => ({
    status: "planned",
    stage: "Формирование группы",
    start,
    end,
  });

  add(
    "evga",
    101,
    "Доступность районной инфраструктуры",
    eff,
    active("Проведение аудита", -24, 19),
    ["roads", "infrastructure", "services"],
    [
      lead(1),
      object(1, "roads"),
      member(3),
      object(3, "infrastructure"),
      member(2, { from: 4, to: 10 }),
      member(4, { from: -22, to: -2 }),
    ],
  );
  add(
    "sva",
    201,
    "Закупка и хранение материальных запасов",
    internal,
    active("Сбор аудиторских доказательств", -16, 22),
    ["procurement", "equipment"],
    [
      lead(9),
      member(1, { from: -7, to: 2 }),
      member(10),
      object(10, "procurement"),
      object(11, "equipment", { from: 14, to: 19 }),
    ],
  );
  // Past plan, no closure: the team is still occupied, but the explicitly released member is not.
  add(
    "evga",
    102,
    "Исполнение программ благоустройства",
    compliance,
    active("Подготовка заключения", -34, -5),
    ["utilities", "projects"],
    [
      lead(5),
      member(6),
      object(7, "utilities"),
      member(8, { from: -20, to: -6 }),
    ],
  );
  add(
    "pc",
    301,
    "Исполнение рекомендаций по учёту имущества",
    check,
    active("Изучение материалов", -5, 6),
    ["assets", "finance"],
    [lead(13), member(14, { to: 2 }), object(15, "assets")],
  );
  add(
    "sva",
    202,
    "Отражение расходов в учёте",
    financial,
    active("Проверка документов", -12, 8),
    ["finance", "services"],
    [lead(11), object(11, "finance"), member(2, { from: -3, to: 0 })],
  );

  add(
    "evga",
    104,
    "Стоимость ремонта дорожной сети",
    eff,
    planned(10, 35),
    ["roads", "logistics"],
    [lead(1), member(3), object(6, "roads")],
  );
  add(
    "sva",
    203,
    "Устойчивость внутренних сервисов",
    risks,
    planned(3, 17),
    ["digital", "services"],
    [lead(9), member(10), object(12, "digital", { from: 12, to: 15 })],
  );
  add(
    "pc",
    302,
    "Устранение замечаний по закупкам",
    check,
    planned(8, 20),
    ["procurement"],
    [lead(13), member(15), object(14, "procurement")],
  );
  add(
    "evga",
    105,
    "Обновление транспорта учреждений",
    compliance,
    planned(40, 62),
    ["logistics", "equipment"],
    [lead(2), member(8), object(5, "equipment")],
  );
  add(
    "sva",
    204,
    "Оценка рисков передачи имущества",
    risks,
    planned(28, 45),
    ["assets", "schools"],
    [lead(11), member(4), object(11, "assets")],
  );
  add(
    "evga",
    106,
    "Эксплуатация коммунальных сетей",
    eff,
    { status: "paused", stage: "Ожидание материалов", start: -18, end: 12 },
    ["utilities", "infrastructure"],
    [lead(4), member(8), object(6, "infrastructure")],
  );
  add(
    "pc",
    303,
    "Проверка порядка передачи запасов",
    check,
    { status: "cancelled", stage: "Проверка отменена", start: -7, end: 6 },
    ["equipment"],
    [lead(14), member(12), object(15, "equipment")],
  );

  // Actual closures are independent of planned ends. Repeated objects in different cases are intentional.
  function archive(
    module: ModuleId,
    seq: number,
    daysAgo: number,
    title: string,
    kind: string,
    objects: ObjectKey[],
    duties: Duty[],
  ) {
    const closed = -daysAgo;
    add(
      module,
      seq,
      title,
      kind,
      {
        status: "closed",
        stage: module === "pc" ? "Проверка завершена" : "Аудит завершён",
        start: closed - 15 - (seq % 19),
        end: closed + ((seq % 3) - 1) * 3,
        closed,
      },
      objects,
      duties,
    );
  }
  archive(
    "evga",
    92,
    0,
    "Результативность коммунальных проектов",
    eff,
    ["utilities", "infrastructure"],
    [lead(4), object(4, "infrastructure"), member(1), object(3, "utilities")],
  );
  archive(
    "sva",
    88,
    2,
    "Проверка реестра поставщиков",
    internal,
    ["procurement", "services"],
    [lead(9), member(12), object(12, "procurement"), member(8)],
  );
  archive(
    "evga",
    91,
    5,
    "Оснащение школ оборудованием",
    eff,
    ["schools", "equipment", "procurement"],
    [
      lead(1),
      object(1, "schools"),
      object(1, "equipment"),
      member(3),
      object(2, "procurement"),
      member(4),
    ],
  );
  archive(
    "pc",
    76,
    8,
    "Устранение замечаний в учёте расходов",
    check,
    ["finance", "assets"],
    [lead(13), member(14), member(8), object(15, "finance")],
  );
  archive(
    "evga",
    90,
    13,
    "Порядок закупки коммунальных ресурсов",
    compliance,
    ["utilities", "procurement"],
    [lead(5), member(8), object(8, "procurement"), object(6, "utilities")],
  );
  archive(
    "sva",
    87,
    20,
    "Сохранность переданного имущества",
    internal,
    ["assets", "equipment"],
    [lead(12), object(12, "assets"), member(9), object(10, "equipment")],
  );
  archive(
    "evga",
    89,
    31,
    "Финансирование районных услуг",
    financial,
    ["finance", "services"],
    [
      lead(2),
      member(1),
      object(1, "services"),
      member(4),
      object(4, "finance"),
    ],
  );
  archive(
    "pc",
    75,
    43,
    "Соблюдение порядка инвентаризации",
    check,
    ["assets", "schools"],
    [lead(14), member(15), object(13, "assets")],
  );
  archive(
    "sva",
    86,
    55,
    "Риски эксплуатации цифровых активов",
    risks,
    ["digital", "assets"],
    [lead(11), object(11, "assets"), member(12), object(8, "digital")],
  );
  archive(
    "evga",
    88,
    69,
    "Результаты содержания дорог",
    eff,
    ["roads", "infrastructure"],
    [lead(4), object(4, "roads"), member(3), object(1, "infrastructure")],
  );
  archive(
    "evga",
    87,
    82,
    "Соблюдение условий поставок",
    compliance,
    ["procurement", "logistics"],
    [lead(7), member(5), object(6, "logistics"), member(8)],
  );
  archive(
    "sva",
    85,
    94,
    "Регистрация заявок на внутренние услуги",
    internal,
    ["services", "digital"],
    [lead(9), member(10), object(12, "services")],
  );
  archive(
    "pc",
    74,
    106,
    "Исполнение рекомендаций по снабжению",
    check,
    ["procurement", "logistics"],
    [lead(13), object(14, "procurement"), member(15)],
  );
  archive(
    "evga",
    86,
    122,
    "Принятие обязательств по договорам",
    compliance,
    ["finance", "procurement"],
    [lead(6), member(8), object(8, "procurement"), member(5)],
  );
  archive(
    "sva",
    84,
    144,
    "Расчёт потребности в оборудовании",
    internal,
    ["equipment", "schools"],
    [lead(12), member(1), object(2, "equipment"), member(11)],
  );
  archive(
    "evga",
    85,
    168,
    "Использование средств на обновление школ",
    eff,
    ["schools", "projects"],
    [
      lead(1),
      object(1, "schools"),
      member(2),
      object(3, "projects"),
      member(4),
    ],
  );
  archive(
    "pc",
    73,
    190,
    "Выполнение мер по учёту активов",
    check,
    ["assets"],
    [lead(15), member(13), object(14, "assets")],
  );
  archive(
    "evga",
    84,
    214,
    "Порядок приёмки транспортных услуг",
    compliance,
    ["logistics", "services"],
    [lead(8), member(5), object(6, "services"), member(7)],
  );
  archive(
    "sva",
    83,
    243,
    "Отражение обязательств в отчётности",
    financial,
    ["finance", "projects"],
    [lead(10), member(9), object(11, "finance"), member(12)],
  );
  archive(
    "evga",
    83,
    276,
    "Финансирование проектов благоустройства",
    financial,
    ["projects", "utilities"],
    [lead(5), member(7), object(8, "utilities"), member(2)],
  );
  archive(
    "pc",
    72,
    312,
    "Контроль устранения повторных замечаний",
    check,
    ["procurement", "assets"],
    [lead(13), member(14), object(15, "procurement")],
  );
  archive(
    "sva",
    82,
    351,
    "Управление доступом к внутренним сервисам",
    risks,
    ["digital", "services"],
    [lead(11), member(9), object(12, "digital")],
  );
  archive(
    "evga",
    82,
    384,
    "Содержание объектов инфраструктуры",
    eff,
    ["infrastructure", "roads"],
    [lead(4), member(1), object(3, "roads"), member(2)],
  );
  archive(
    "sva",
    81,
    421,
    "Применение процедур внутреннего учёта",
    internal,
    ["finance", "assets"],
    [lead(12), member(10), object(9, "assets")],
  );

  // Approvals are a separate relation, including a reviewer who has never been assigned to a team.
  const approval = (
    seq: number,
    caseId: string,
    who: number,
    title: string,
    due: number,
    status: "pending" | "done" = "pending",
  ) => ({
    id: `approval-${seq}`,
    caseId,
    auditorId: auditorId(who),
    title,
    due: day(due),
    status,
  });
  return {
    auditors,
    cases,
    personnel: demoPersonnel(asOf),
    approvals: [
      approval(1, "evga-101", 16, "Согласовать программу аудита", 2),
      approval(2, "sva-201", 16, "Согласовать промежуточные выводы", 4),
      approval(3, "evga-102", 4, "Согласовать проект заключения", -1),
      approval(4, "pc-301", 12, "Рассмотреть результаты проверки", 3),
      approval(5, "sva-202", 1, "Согласовать перечень вопросов", 1),
      approval(6, "evga-91", 16, "Согласовать итоговое заключение", -6, "done"),
      approval(7, "sva-88", 11, "Согласовать рекомендации", -3, "done"),
    ],
  };
}
