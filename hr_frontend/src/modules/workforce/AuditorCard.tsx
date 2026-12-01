import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowLeft, CalendarRange, ChartColumn } from "lucide-react";
import type { CaseState, DutyRow } from "./contracts";
import { stateLabels } from "./contracts";
import { useWorkforce } from "./context";
import PersonnelCard from "./PersonnelCard";
import {
  currentDuties,
  formatDay,
  historyDuties,
  overdueOpen,
  upcomingDuties,
} from "./domain";
import {
  ApprovalTiming,
  CaseIdentity,
  DateLine,
  DutyList,
  casePath,
  groupDuties,
} from "./Registry";

type CardView = "assignments" | "history" | "approvals";
type Period = "current" | "future" | "closed" | "undated" | "other";
const stateTone: Record<CaseState, string> = {
  active: "blue",
  planned: "muted",
  paused: "amber",
  closed: "green",
  cancelled: "muted",
};
const titles: Record<Period, string> = {
  current: "Текущие назначения",
  future: "Предстоящие назначения",
  closed: "Завершённые мероприятия",
  undated: "Дела без даты завершения",
  other: "Другие назначения",
};
const emptyText: Record<Period, string> = {
  current: "Текущих назначений нет.",
  future: "Предстоящих назначений нет.",
  closed: "Завершённых мероприятий нет.",
  undated: "Нет дел без даты завершения.",
  other: "Других назначений нет.",
};

function CaseSection({
  rows,
  period,
  asOf,
}: {
  rows: DutyRow[];
  period: Period;
  asOf: string;
}) {
  const groups = groupDuties(rows);
  const history = period === "closed" || period === "undated";
  const title = titles[period];
  const headingId = `wf-auditor-${period}`;
  return (
    <section className="wf-panel wf-rg-panel" aria-labelledby={headingId}>
      <div className="wf-panel-head wf-rg-panel-head">
        <div>
          <h2 id={headingId}>{title}</h2>
          {period === "other" && (
            <p>
              Приостановленные, отменённые дела и прошлое участие в незакрытых
              мероприятиях.
            </p>
          )}
          {period === "undated" && (
            <p>
              Дела закрыты, но фактическая дата не указана. Они не входят в
              отчёт за период.
            </p>
          )}
        </div>
        <span
          className="wf-rg-count"
          aria-label={`Мероприятий: ${groups.length}`}
        >
          {groups.length}
        </span>
      </div>
      {!groups.length ? (
        <p className="wf-rg-panel-empty">{emptyText[period]}</p>
      ) : (
        <div className="wf-table-wrap wf-rg-wrap">
          <table className="wf-table wf-rg-table wf-rg-profile-table">
            <caption className="wf-rg-sr">{title} аудитора</caption>
            <thead>
              <tr>
                <th scope="col">Мероприятие</th>
                <th scope="col">Роль и объект ответственности</th>
                <th scope="col">Этап и статус</th>
                <th scope="col">
                  {history ? "Фактическое завершение" : "Период мероприятия"}
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map(({ record, duties }) => (
                <tr key={record.id}>
                  <th
                    scope="row"
                    className="wf-rg-case-cell"
                    data-label="Мероприятие"
                  >
                    <CaseIdentity
                      record={record}
                      fromLabel="К карточке аудитора"
                    />
                  </th>
                  <td data-label="Участие">
                    <DutyList record={record} duties={duties} />
                  </td>
                  <td data-label="Этап и статус">
                    <div className="wf-rg-stage">
                      <span>{record.stage}</span>
                      <span
                        className="wf-badge"
                        data-tone={stateTone[record.status]}
                      >
                        {stateLabels[record.status]}
                      </span>
                    </div>
                  </td>
                  <td
                    data-label={
                      history ? "Фактическое завершение" : "Период мероприятия"
                    }
                  >
                    {history ? (
                      record.closedOn ? (
                        <time dateTime={record.closedOn}>
                          {formatDay(record.closedOn)}
                        </time>
                      ) : (
                        "Не указано"
                      )
                    ) : (
                      <div className="wf-rg-stage">
                        <span>
                          <DateLine from={record.start} to={record.end} />
                        </span>
                        {duties.some((duty) =>
                          overdueOpen(record, duty, asOf),
                        ) && (
                          <span className="wf-badge" data-tone="amber">
                            Плановый срок истёк
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const navigation: { value: CardView; label: string }[] = [
  { value: "assignments", label: "Назначения" },
  { value: "history", label: "История" },
  { value: "approvals", label: "Согласования" },
];

export default function AuditorCard() {
  const { id } = useParams<{ id: string }>();
  const { data, asOf, demo } = useWorkforce();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const auditor = data.auditors.find((person) => person.id === id);
  const source = location.state;
  const from =
    typeof source?.from === "string" &&
    /^\/workforce(?:$|[/?#])/.test(source.from)
      ? source.from
      : "/workforce";
  const backLabel =
    typeof source?.fromLabel === "string" && source?.from === from
      ? source.fromLabel
      : "К реестру аудиторов";
  const back = (
    <Link
      to={from}
      state={source?.fromState}
      className="wf-link wf-back wf-rg-back"
    >
      <ArrowLeft size={15} aria-hidden="true" />
      {backLabel}
    </Link>
  );
  if (!auditor)
    return (
      <div className="wf-rg-workspace">
        {back}
        <section className="wf-panel wf-empty wf-rg-empty">
          <h1>Аудитор не найден</h1>
          <p>Для этого сотрудника нет карточки в реестре.</p>
          <Link className="wf-btn" to="/workforce">
            Открыть реестр
          </Link>
        </section>
      </div>
    );

  const selected: CardView =
    navigation.find(({ value }) => value === params.get("view"))?.value ||
    "assignments";
  const choose = (value: CardView) => {
    const next = new URLSearchParams(params);
    if (value === "assignments") next.delete("view");
    else next.set("view", value);
    setParams(next, { replace: true, preventScrollReset: true, state: source });
  };
  const current = currentDuties(data, auditor.id, asOf);
  const upcoming = upcomingDuties(data, auditor.id, asOf);
  const history = historyDuties(data, auditor.id, asOf);
  const undated = data.cases
    .filter((record) => record.status === "closed" && !record.closedOn)
    .flatMap((record) =>
      record.duties
        .filter((duty) => duty.auditorId === auditor.id)
        .map((duty) => ({ record, duty })),
    );
  const other: DutyRow[] = data.cases.flatMap((record) =>
    record.duties
      .filter(
        (duty) =>
          duty.auditorId === auditor.id &&
          (record.status === "paused" ||
            record.status === "cancelled" ||
            (record.status === "active" &&
              duty.to !== undefined &&
              duty.to < asOf)),
      )
      .map((duty) => ({ record, duty })),
  );
  const approvals = data.approvals
    .filter((item) => item.auditorId === auditor.id)
    .sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        (a.status === "done"
          ? b.due.localeCompare(a.due)
          : a.due.localeCompare(b.due)),
    );
  const cases = new Map(data.cases.map((record) => [record.id, record]));

  return (
    <div className="wf-rg-workspace wf-rg-profile">
      {back}
      <header className="wf-heading">
        <div>
          <p className="wf-eyebrow">Карточка аудитора</p>
          <h1>{auditor.name}</h1>
          <p>
            {auditor.position} · {auditor.unit}
          </p>
        </div>
        <div className="wf-heading-actions">
          <Link
            className="wf-btn"
            to={
              "/workforce/analytics?" +
              new URLSearchParams({
                view: "experience",
                lens: "people",
                expPerson: auditor.id,
                expFocus: auditor.id,
              })
            }
          >
            <ChartColumn size={16} aria-hidden="true" />
            Опыт за период
          </Link>
          <Link className="wf-btn" to="/workforce/selection">
            <CalendarRange size={16} aria-hidden="true" />
            Подбор на период
          </Link>
        </div>
      </header>
      <PersonnelCard
        auditorId={auditor.id}
        personnel={data.personnel}
        demo={demo}
      />
      <nav className="wf-rg-tabs wf-rg-card-tabs" aria-label="Разделы карточки">
        {navigation.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === selected}
            onClick={() => choose(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      {selected === "assignments" && (
        <>
          <CaseSection period="current" rows={current} asOf={asOf} />
          <CaseSection period="future" rows={upcoming} asOf={asOf} />
        </>
      )}
      {selected === "history" && (
        <>
          <CaseSection period="closed" rows={history} asOf={asOf} />
          {undated.length > 0 && (
            <CaseSection period="undated" rows={undated} asOf={asOf} />
          )}
          {other.length > 0 && (
            <CaseSection period="other" rows={other} asOf={asOf} />
          )}
        </>
      )}
      {selected === "approvals" && (
        <section
          className="wf-panel wf-rg-panel"
          aria-labelledby="wf-auditor-approvals"
        >
          <div className="wf-panel-head wf-rg-panel-head">
            <div>
              <h2 id="wf-auditor-approvals">Поручения на согласование</h2>
              <p>Эти поручения не входят в состав назначений.</p>
            </div>
            <span
              className="wf-rg-count"
              aria-label={`Поручений: ${approvals.length}`}
            >
              {approvals.length}
            </span>
          </div>
          {!approvals.length ? (
            <p className="wf-rg-panel-empty">Поручений на согласование нет.</p>
          ) : (
            <div className="wf-table-wrap wf-rg-wrap">
              <table className="wf-table wf-rg-table wf-rg-profile-approvals">
                <caption className="wf-rg-sr">
                  Поручения аудитора на согласование
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Поручение</th>
                    <th scope="col">Дело</th>
                    <th scope="col">Статус</th>
                    <th scope="col">Срок</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.map((item) => {
                    const record = cases.get(item.caseId);
                    return (
                      <tr key={item.id}>
                        <th
                          scope="row"
                          data-label="Поручение"
                          className="wf-rg-task-cell"
                        >
                          {item.title}
                        </th>
                        <td data-label="Дело">
                          {record ? (
                            <CaseIdentity
                              record={record}
                              fromLabel="К поручениям аудитора"
                            />
                          ) : (
                            <Link
                              className="wf-link"
                              to={casePath(item.caseId)}
                            >
                              Открыть дело {item.caseId}
                            </Link>
                          )}
                        </td>
                        <td data-label="Статус">
                          <span
                            className="wf-badge"
                            data-tone={
                              item.status === "pending" ? "blue" : "green"
                            }
                          >
                            {item.status === "pending"
                              ? "На согласовании"
                              : "Исполнено"}
                          </span>
                        </td>
                        <td data-label="Срок">
                          <ApprovalTiming item={item} asOf={asOf} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
