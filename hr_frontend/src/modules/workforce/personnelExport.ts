import { exportCsv } from "../../utils/csv";
import { moduleLabels } from "./contracts";
import type { PersonnelAnalysis, PersonnelFilters } from "./personnelAnalytics";

export type PersonnelView = "regions" | "cases" | "fields";

const percentValue = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

/** Only the aggregates visible in this view leave the page; never export personnel files or names. */
export function exportPersonnel(
  view: PersonnelView,
  result: PersonnelAnalysis,
  filters: PersonnelFilters,
  asOf: string,
  personnelDate: string | undefined,
  demo: boolean,
) {
  const contextHeaders = [
    "Режим",
    "Период с",
    "Период по",
    "Дата SAQ",
    "Дата кадрового среза",
    "Фильтр: регион службы",
    "Фильтр: направление образования",
    "Фильтр: модуль",
    "Фильтр: вид мероприятия",
    "Данные",
  ];
  const current = filters.mode === "current";
  const context = [
    current ? "Текущие назначения" : "Завершённые за период",
    current ? asOf : filters.range.from,
    current ? asOf : filters.range.to,
    asOf,
    personnelDate || "Нет сведений",
    filters.region || "Все",
    filters.field || "Все",
    filters.module ? moduleLabels[filters.module] : "Все",
    filters.kind || "Все",
    demo ? "Демонстрационные" : "Внутренний срез",
  ];
  const names = {
    regions: "Регионы",
    fields: "Образование",
    cases: "Мероприятия",
  };
  const filename =
    "SAQ-Кадры-" +
    names[view] +
    "-" +
    (current ? asOf : filters.range.from + "_" + filters.range.to) +
    ".csv";
  if (view === "cases") {
    exportCsv(
      filename,
      [
        "Модуль",
        "Вид мероприятия",
        "Номер дела",
        "Мероприятие",
        "Участников в выборке",
        ...contextHeaders,
      ],
      result.cases.map(({ record, people }) => [
        moduleLabels[record.module],
        record.kind,
        record.number,
        record.title,
        people.length,
        ...context,
      ]),
    );
    return;
  }
  exportCsv(
    filename,
    [
      view === "regions" ? "Регион службы" : "Направление образования",
      "Сотрудников в выборке",
      current ? "Задействованы" : "Участвовали",
      "Доля участия, %",
      "Мероприятия",
      "Участия",
      ...contextHeaders,
    ],
    result[view].map((row) => [
      row.key,
      row.staff,
      row.engaged,
      row.staff ? percentValue.format((100 * row.engaged) / row.staff) : "",
      row.cases,
      row.participations,
      ...context,
    ]),
  );
}
