import { Fragment, useId, useMemo, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { moduleLabels, roleLabels, type WorkforceData } from "./contracts";
import { formatDay } from "./domain";
import type { PersonnelAnalysis, PersonnelFilters } from "./personnelAnalytics";
import {
  employeeExperience,
  filterExperiencePeople,
  employeeEvidence,
  evidenceByKind,
  type EmployeeCase,
  type EmployeeExperience,
  type EmployeeGroup,
  type EmployeeMetric,
} from "./employeeExperienceModel";
import "./experiencePeople.css";

const metricLabels: Record<EmployeeMetric, string> = {
  all: "Завершённые мероприятия",
  led: "Мероприятия под руководством сотрудника",
  kinds: "Виды мероприятий",
  latest: "Последнее завершение",
};
const metricColumns: [EmployeeMetric, string][] = [
  ["all", "Завершено"],
  ["led", "Из них руководил"],
  ["kinds", "Видов мероприятий"],
  ["latest", "Последнее завершение"],
];

const cardState = (from: string) => ({ from, fromLabel: "Кадровая аналитика" });

function CaseEvidence({
  entries,
  returnTo,
}: {
  entries: EmployeeCase[];
  returnTo: string;
}) {
  return (
    <ul className="wf-exp-people-cases">
      {entries.map(({ record, roles, closedOn }) => (
        <li key={record.id}>
          <div>
            <span className="wf-exp-people-meta">
              {moduleLabels[record.module]} · {record.kind}
            </span>
            <Link
              className="wf-link"
              to={"/workforce/cases/" + encodeURIComponent(record.id)}
              state={cardState(returnTo)}
            >
              {record.number} · {record.title}
            </Link>
          </div>
          <div>
            <span>{roles.map((role) => roleLabels[role]).join("; ")}</span>
            <span className="wf-exp-people-meta">
              Завершено <time dateTime={closedOn}>{formatDay(closedOn)}</time>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PersonDetail({
  row,
  metric,
  returnTo,
  id,
}: {
  row: EmployeeExperience;
  metric: EmployeeMetric;
  returnTo: string;
  id: string;
}) {
  const entries = employeeEvidence(row, metric);
  return (
    <section
      id={id}
      className="wf-exp-people-detail"
      aria-label={metricLabels[metric] + ": " + row.auditor.name}
    >
      <h3>
        {metricLabels[metric]} · {row.auditor.name}
      </h3>
      {metric === "kinds" ? (
        evidenceByKind(entries).map(([key, group]) => (
          <div key={key} className="wf-exp-people-kind">
            <h4>
              {moduleLabels[group[0].record.module]} · {group[0].record.kind}{" "}
              <span>({group.length})</span>
            </h4>
            <CaseEvidence entries={group} returnTo={returnTo} />
          </div>
        ))
      ) : (
        <CaseEvidence entries={entries} returnTo={returnTo} />
      )}
    </section>
  );
}

interface PeopleProps {
  result: PersonnelAnalysis;
  data: WorkforceData;
  filters: PersonnelFilters;
  returnTo: string;
}

export default function ExperiencePeople({
  result,
  data,
  filters,
  returnTo,
}: PeopleProps) {
  const id = useId();
  const [params, setParams] = useSearchParams();
  const focusId = params.get("expFocus");
  const focusName = useMemo(
    () =>
      focusId
        ? data.auditors.find((person) => person.id === focusId)?.name
        : undefined,
    [data.auditors, focusId],
  );
  const search = params.get("expQ") ?? focusName ?? "";
  const rawGroup = params.get("expStaff");
  const group: EmployeeGroup =
    rawGroup === "none" || rawGroup === "led" ? rawGroup : "all";
  const expanded = params.get("expPerson");
  const rawMetric = params.get("expDetail");
  const metric: EmployeeMetric =
    rawMetric === "latest" || rawMetric === "kinds" || rawMetric === "led"
      ? rawMetric
      : "all";
  const roster = useMemo(
    () => employeeExperience(data, filters, result),
    [data, filters, result],
  );
  const visible = useMemo(
    () =>
      filterExperiencePeople(
        focusId ? roster.filter((row) => row.auditor.id === focusId) : roster,
        search,
        group,
      ),
    [roster, search, group, focusId],
  );

  function update(values: Record<string, string | null>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  return (
    <section className="wf-panel wf-exp-people" aria-labelledby={id}>
      <div className="wf-panel-head">
        <div>
          <h2 id={id}>Опыт по сотрудникам</h2>
          <p>
            Выберите число или дату, чтобы увидеть дела и роли сотрудника за
            выбранный период.
          </p>
        </div>
      </div>
      <div className="wf-toolbar wf-exp-people-tools">
        <label>
          Поиск по ФИО
          <input
            type="search"
            value={search}
            placeholder="Фамилия или имя"
            onChange={(e) =>
              update({
                expQ: e.target.value,
                expFocus: null,
                expPerson: null,
                expDetail: null,
              })
            }
          />
        </label>
        <label>
          Опыт за период
          <select
            value={group}
            onChange={(e) =>
              update({
                expStaff: e.target.value === "all" ? null : e.target.value,
                expPerson: null,
                expDetail: null,
              })
            }
          >
            <option value="all">Все сотрудники</option>
            <option value="led">С опытом руководства</option>
            <option value="none">Без завершённых мероприятий</option>
          </select>
        </label>
        <span className="wf-exp-people-count" role="status">
          Показано сотрудников:{" "}
          <strong>
            {visible.length} из {roster.length}
          </strong>
        </span>
      </div>
      {!visible.length ? (
        <p className="wf-empty">
          {roster.length
            ? "Сотрудники не найдены. Измените поиск по ФИО или условие по опыту."
            : "В этом кадровом срезе сотрудников нет. Измените регион или направление образования."}
        </p>
      ) : (
        <table
          className="wf-table wf-exp-people-table"
          aria-label="Опыт аудиторов за период"
        >
          <thead>
            <tr>
              <th scope="col">Сотрудник</th>
              <th scope="col">Направления образования</th>
              {metricColumns.map(([key, label]) => (
                <th scope="col" key={key}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const personId = row.auditor.id;
              const detailId = id + "-detail-" + encodeURIComponent(personId);
              const personExpanded =
                expanded === personId &&
                employeeEvidence(row, metric).length > 0;
              const values: Record<EmployeeMetric, ReactNode> = {
                all: row.cases.length,
                led: row.led,
                kinds: row.kinds,
                latest: row.lastClosedOn ? (
                  <time dateTime={row.lastClosedOn}>
                    {formatDay(row.lastClosedOn)}
                  </time>
                ) : null,
              };
              return (
                <Fragment key={personId}>
                  <tr className="wf-exp-people-row">
                    <th scope="row">
                      <Link
                        className="wf-link"
                        to={
                          "/workforce/auditors/" +
                          encodeURIComponent(personId) +
                          "?view=history"
                        }
                        state={cardState(returnTo)}
                      >
                        {row.auditor.name}
                      </Link>
                      <span className="wf-exp-people-meta">{row.region}</span>
                    </th>
                    <td className="wf-exp-people-fields">
                      <span className="wf-exp-people-mobile" aria-hidden="true">
                        Образование
                      </span>
                      {row.fields.join("; ")}
                    </td>
                    {metricColumns.map(([key, label]) => {
                      const open = personExpanded && metric === key;
                      const value = values[key];
                      return (
                        <td key={key} className="wf-exp-people-figure">
                          <span
                            className="wf-exp-people-mobile"
                            aria-hidden="true"
                          >
                            {label}
                          </span>
                          {value ? (
                            <button
                              type="button"
                              className="wf-link wf-exp-people-open"
                              aria-label={
                                metricLabels[key] +
                                ": " +
                                row.auditor.name +
                                ", " +
                                (key === "latest"
                                  ? formatDay(row.lastClosedOn!)
                                  : value)
                              }
                              aria-expanded={open}
                              aria-controls={
                                personExpanded ? detailId : undefined
                              }
                              onClick={() =>
                                update({
                                  expPerson: open ? null : personId,
                                  expDetail: open || key === "all" ? null : key,
                                })
                              }
                            >
                              {value}{" "}
                              <ChevronDown size={13} aria-hidden="true" />
                            </button>
                          ) : (
                            <span className="wf-exp-people-zero">
                              {key === "latest" ? "—" : 0}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {personExpanded && (
                    <tr className="wf-exp-people-open-row">
                      <td colSpan={6}>
                        <PersonDetail
                          row={row}
                          metric={metric}
                          id={detailId}
                          returnTo={returnTo}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="wf-exp-people-note">
        «Из них руководил» — дела с ролью руководителя группы. Последняя дата —
        фактическое завершение дела. Ноль означает, что в выбранном срезе нет
        подходящих дел.
      </p>
    </section>
  );
}
