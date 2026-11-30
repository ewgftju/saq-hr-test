import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import {
  moduleLabels,
  roleLabels,
  stateLabels,
  type CaseState,
  type Duty,
} from "./contracts";
import { useWorkforce } from "./context";
import { actuallyParticipated, formatDay, isCurrentDuty } from "./domain";

const stateTone: Record<CaseState, string> = {
  active: "blue",
  planned: "muted",
  paused: "amber",
  closed: "green",
  cancelled: "muted",
};
export default function CaseCard() {
  const { id } = useParams();
  const { data, asOf } = useWorkforce();
  const { state, pathname, search } = useLocation();
  const record = data.cases.find((c) => c.id === id);
  const from =
    typeof state?.from === "string" &&
    /^\/workforce(?:$|[/?#])/.test(state.from)
      ? state.from
      : "/workforce";
  const fromLabel =
    from !== "/workforce" && typeof state?.fromLabel === "string"
      ? state.fromLabel
      : "Реестр аудиторов";
  const back = (
    <Link to={from} state={state?.fromState} className="wf-link wf-back">
      <ArrowLeft size={15} /> {fromLabel}
    </Link>
  );
  if (!record)
    return (
      <section className="wf-panel wf-empty">
        <h1>Дело не найдено</h1>
        <p>В этом реестре такого дела нет.</p>
        {back}
      </section>
    );
  const person = (auditorId: string) => {
    const entry = data.auditors.find((a) => a.id === auditorId);
    return entry ? (
      <Link
        to={"/workforce/auditors/" + encodeURIComponent(entry.id)}
        className="wf-link"
        state={{
          from: pathname + search,
          fromLabel: "К карточке дела",
          fromState: state,
        }}
      >
        {entry.name}
      </Link>
    ) : (
      "Не указан"
    );
  };
  const approvals = data.approvals.filter((a) => a.caseId === record.id);
  const teamCount = (test: (duty: Duty) => boolean) =>
    new Set(record.duties.filter(test).map((duty) => duty.auditorId)).size;
  return (
    <>
      {back}
      <div className="wf-heading">
        <div>
          <p className="wf-eyebrow">
            {moduleLabels[record.module]} · {record.number}
          </p>
          <h1>{record.title}</h1>
          <p>{record.kind}</p>
        </div>
        <span className="wf-badge" data-tone={stateTone[record.status]}>
          {stateLabels[record.status]}
        </span>
      </div>
      <section className="wf-panel">
        <div className="wf-panel-head">
          <h2>Сведения о деле</h2>
        </div>
        <dl className="wf-facts">
          <div>
            <dt>Модуль</dt>
            <dd>{moduleLabels[record.module]}</dd>
          </div>
          <div>
            <dt>Текущий этап</dt>
            <dd>{record.stage}</dd>
          </div>
          <div>
            <dt>Плановый период</dt>
            <dd>
              {formatDay(record.start)} — {formatDay(record.end)}
            </dd>
          </div>
          <div>
            <dt>Фактическое завершение</dt>
            <dd>
              {record.closedOn
                ? formatDay(record.closedOn)
                : "Не зафиксировано"}
            </dd>
          </div>
          <div className="wf-wide">
            <dt>Объекты</dt>
            <dd>
              {record.objects.map((o) => o.name).join("; ") || "Не указаны"}
            </dd>
          </div>
        </dl>
      </section>
      <section className="wf-panel">
        <div className="wf-panel-head">
          <div>
            <h2>Состав и ответственность</h2>
            <p>
              Все назначения по делу, включая разные роли одного человека.
              {record.status === "active" &&
                " Сейчас задействовано: " +
                  teamCount((duty) => isCurrentDuty({ record, duty }, asOf)) +
                  "."}
              {record.status === "closed" &&
                record.closedOn &&
                " Участвовали к завершению: " +
                  teamCount((duty) => actuallyParticipated({ record, duty })) +
                  "."}
            </p>
          </div>
        </div>
        {!record.duties.length ? (
          <p className="wf-empty">Участники не указаны.</p>
        ) : (
          <div className="wf-table-wrap">
            <table className="wf-table">
              <thead>
                <tr>
                  <th scope="col">Сотрудник</th>
                  <th scope="col">Роль</th>
                  <th scope="col">Зона ответственности</th>
                  <th scope="col">Период по назначению</th>
                </tr>
              </thead>
              <tbody>
                {record.duties.map((duty, i) => (
                  <tr key={i}>
                    <td>{person(duty.auditorId)}</td>
                    <td>{roleLabels[duty.role]}</td>
                    <td>
                      {duty.objectId
                        ? record.objects.find((obj) => obj.id === duty.objectId)
                            ?.name || "Не указан"
                        : "Мероприятие в целом"}
                    </td>
                    <td>
                      {formatDay(duty.from || record.start)} —{" "}
                      {formatDay(duty.to || record.end)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {approvals.length > 0 && (
        <section className="wf-panel">
          <div className="wf-panel-head">
            <div>
              <h2>Поручения по согласованию</h2>
              <p>
                Согласование документа учитывается отдельно от участия в группе.
              </p>
            </div>
          </div>
          <div className="wf-table-wrap">
            <table className="wf-table">
              <thead>
                <tr>
                  <th scope="col">Согласующий</th>
                  <th scope="col">Поручение</th>
                  <th scope="col">Срок</th>
                  <th scope="col">Статус</th>
                </tr>
              </thead>
              <tbody>
                {approvals.map((a) => (
                  <tr key={a.id}>
                    <td>{person(a.auditorId)}</td>
                    <td>{a.title}</td>
                    <td>{formatDay(a.due)}</td>
                    <td>
                      {a.status === "pending" ? "На согласовании" : "Исполнено"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
