import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ChartNoAxesCombined, ChevronDown, Info, X } from "lucide-react";
import { moduleLabels, roleLabels } from "./contracts";
import type {
  Auditor,
  CaseRecord,
  DateRange,
  DutyRow,
  Evidence,
} from "./contracts";
import { useWorkforce } from "./context";
import {
  assignmentSpan,
  formatDay,
  offsetDay,
  overdueOpen,
  overlaps,
  reportEvidence,
  validRange,
} from "./domain";
import "./selection.css";

type Criteria = DateRange & {
  unit: string;
  kind: string;
  led: boolean;
  all: boolean;
};
type Candidate = {
  person: Auditor;
  duties: DutyRow[];
  audits: Evidence[];
  led: Evidence[];
};

function criteriaFrom(params: URLSearchParams, asOf: string): Criteria {
  return {
    from: params.get("from") ?? asOf,
    to: params.get("to") ?? offsetDay(asOf, 6),
    unit: params.get("unit") ?? "",
    kind: params.get("kind") ?? "",
    led: params.get("led") === "1",
    all: params.get("show") === "all",
  };
}

function candidatesFor(rows: Candidate[], criteria: Criteria): Candidate[] {
  return rows.flatMap((row) => {
    if (
      (criteria.unit && row.person.unit !== criteria.unit) ||
      (!criteria.all && row.duties.length)
    )
      return [];
    const audits = criteria.kind
      ? row.audits.filter(({ record }) => record.kind === criteria.kind)
      : row.audits;
    const led = criteria.kind
      ? row.led.filter(({ record }) => record.kind === criteria.kind)
      : row.led;
    if ((criteria.kind && !audits.length) || (criteria.led && !led.length))
      return [];
    return [{ ...row, audits, led }];
  });
}

const caseKey = (r: CaseRecord) => `${r.module}:${r.id}`;
const casePath = (id: string) => `/workforce/cases/${encodeURIComponent(id)}`;
const auditorPath = (id: string) =>
  `/workforce/auditors/${encodeURIComponent(id)}`;

function SourceLink({
  to,
  children,
  person = false,
}: {
  to: string;
  children: ReactNode;
  person?: boolean;
}) {
  const { pathname, search, state } = useLocation();
  return (
    <Link
      className={person ? "wf-link wf-sel-name" : "wf-link"}
      to={to}
      state={{
        from: pathname + search,
        fromLabel: "К подбору на период",
        fromState: state,
      }}
    >
      {children}
    </Link>
  );
}

function dutyText({ record, duty }: DutyRow, asOf: string) {
  const range = assignmentSpan(record, duty);
  const object = duty.objectId
    ? record.objects.find((o) => o.id === duty.objectId)?.name
    : "";
  const role = `${roleLabels[duty.role]}${object ? `: ${object}` : ""}`;
  const period = `${formatDay(range.from)} – ${formatDay(range.to)}`;
  return `${role} · ${overdueOpen(record, duty, asOf) ? "по плану " : ""}${period}`;
}

function groupDuties(duties: DutyRow[]) {
  const groups = new Map<string, DutyRow[]>();
  duties.forEach((row) => {
    const key = caseKey(row.record);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  });
  return [...groups.values()];
}

function Conflict({ rows, asOf }: { rows: DutyRow[]; asOf: string }) {
  const record = rows[0].record;
  return (
    <div className="wf-sel-case">
      <SourceLink to={casePath(record.id)}>
        {record.number} · {record.title}
      </SourceLink>
      <span className="wf-sel-source">
        {moduleLabels[record.module]} · {record.stage}
      </span>
      {rows.map((row, i) => (
        <span key={i} className="wf-sel-caption">
          {dutyText(row, asOf)}
        </span>
      ))}
      {rows.some(({ duty }) => overdueOpen(record, duty, asOf)) && (
        <span className="wf-sel-warning">
          Плановый срок истёк. Уточните окончание участия.
        </span>
      )}
    </div>
  );
}

function Assignments({ duties, asOf }: { duties: DutyRow[]; asOf: string }) {
  if (!duties.length)
    return (
      <span className="wf-badge" data-tone="muted">
        Нет назначений в SAQ на период
      </span>
    );
  const [first, ...rest] = groupDuties(duties);
  return (
    <>
      <Conflict rows={first} asOf={asOf} />
      {rest.length > 0 && (
        <details className="wf-sel-details wf-sel-extra">
          <summary>Другие дела: {rest.length}</summary>
          {rest.map((group) => (
            <Conflict key={caseKey(group[0].record)} rows={group} asOf={asOf} />
          ))}
        </details>
      )}
    </>
  );
}

function AuditList({ audits, led }: Pick<Candidate, "audits" | "led">) {
  const leadIds = new Set(led.map(({ record }) => caseKey(record)));
  return (
    <ul className="wf-sel-evidence">
      {audits.map(({ record }) => (
        <li key={caseKey(record)}>
          <SourceLink to={casePath(record.id)}>
            {record.number} · {record.title}
          </SourceLink>
          <span className="wf-sel-caption">
            {moduleLabels[record.module]} · {record.kind} · Завершено{" "}
            {formatDay(record.closedOn!)}
          </span>
          {leadIds.has(caseKey(record)) && (
            <span className="wf-sel-caption">Руководитель группы</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Experience({ audits, led }: Pick<Candidate, "audits" | "led">) {
  if (!audits.length)
    return <span className="wf-subtle">Нет завершённых аудитов</span>;
  return (
    <details className="wf-sel-details">
      <summary>
        Аудитов: {audits.length}{" "}
        <span className="wf-sel-led">· Руководил: {led.length}</span>
      </summary>
      <AuditList audits={audits} led={led} />
    </details>
  );
}

function Comparison({
  chosen,
  asOf,
  openId,
  onOpen,
  onRemove,
}: {
  chosen: Candidate[];
  asOf: string;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onRemove: (id: string) => void;
}) {
  const distinctAudits = new Set(
    chosen.flatMap(({ audits }) => audits.map(({ record }) => caseKey(record))),
  );
  return (
    <>
      <dl className="wf-sel-totals" aria-label="Итоги сравнения">
        <div>
          <dt>Завершённых аудитов без повторов</dt>
          <dd>{distinctAudits.size}</dd>
        </div>
        <div>
          <dt>Аудиторов с опытом руководства</dt>
          <dd>{chosen.filter((row) => row.led.length).length}</dd>
        </div>
        <div>
          <dt>Аудиторов с пересечениями в периоде</dt>
          <dd>{chosen.filter((row) => row.duties.length).length}</dd>
        </div>
      </dl>
      <div className="wf-table-wrap">
        <table
          className="wf-table wf-sel-comparison"
          aria-label="Сравнение выбранных аудиторов"
        >
          <thead>
            <tr>
              <th scope="col">Аудитор</th>
              <th scope="col">Завершённые аудиты</th>
              <th scope="col">Из них руководил</th>
              <th scope="col">Дела в периоде</th>
              <th scope="col">
                <span className="wf-sel-sr">Действия</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {chosen.map(({ person, audits, led, duties }) => {
              const groups = groupDuties(duties);
              const expanded = openId === person.id;
              const detailId = "wf-sel-proof-" + encodeURIComponent(person.id);
              return (
                <Fragment key={person.id}>
                  <tr className="wf-sel-comparison-row">
                    <th scope="row">
                      <SourceLink person to={auditorPath(person.id)}>
                        {person.name}
                      </SourceLink>
                      <span className="wf-sel-caption">{person.unit}</span>
                    </th>
                    <td data-label="Завершённые аудиты">{audits.length}</td>
                    <td data-label="Из них руководил">{led.length}</td>
                    <td data-label="Дела в периоде">{groups.length}</td>
                    <td className="wf-sel-actions">
                      <button
                        type="button"
                        className="wf-link wf-sel-proof-toggle"
                        aria-label={`Дела: ${person.name}`}
                        aria-expanded={expanded}
                        aria-controls={expanded ? detailId : undefined}
                        onClick={() => onOpen(expanded ? null : person.id)}
                      >
                        Дела <ChevronDown size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="wf-sel-remove"
                        aria-label={`Исключить из подборки: ${person.name}`}
                        title="Исключить из сравнения"
                        onClick={() => onRemove(person.id)}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="wf-sel-proof-row">
                      <td colSpan={5}>
                        <div
                          className="wf-sel-proofs"
                          id={detailId}
                          role="region"
                          aria-label={`Дела сотрудника: ${person.name}`}
                        >
                          <div>
                            <h3>Завершённые аудиты</h3>
                            {audits.length ? (
                              <AuditList audits={audits} led={led} />
                            ) : (
                              <p className="wf-subtle">
                                В выбранном срезе завершённых аудитов нет.
                              </p>
                            )}
                          </div>
                          <div>
                            <h3>Назначения в выбранном периоде</h3>
                            {groups.length ? (
                              groups.map((group) => (
                                <Conflict
                                  key={caseKey(group[0].record)}
                                  rows={group}
                                  asOf={asOf}
                                />
                              ))
                            ) : (
                              <p className="wf-subtle">
                                Нет назначений в SAQ на период.
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function Selection() {
  const { data, asOf } = useWorkforce();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [notice, setNotice] = useState("");
  const criteria = criteriaFrom(params, asOf);
  const { from, to } = criteria;
  const valid = validRange({ from, to });
  const cutoff = valid ? (asOf < from ? asOf : offsetDay(from, -1)) : "";
  const units = useMemo(
    () =>
      [...new Set(data.auditors.map((p) => p.unit))].sort((a, b) =>
        a.localeCompare(b, "ru"),
      ),
    [data],
  );
  const kinds = useMemo(
    () =>
      [
        ...new Set(
          data.cases
            .filter((r) => r.module !== "pc")
            .map((r) => r.kind)
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, "ru")),
    [data],
  );
  const candidates = useMemo(() => {
    if (!valid) return [];
    const history = { from: "0001-01-01", to: cutoff };
    return data.auditors
      .map((person) => ({
        person,
        duties: overlaps(data, person.id, { from, to }, asOf),
        audits: reportEvidence(data, person.id, "audits", history),
        led: reportEvidence(data, person.id, "led", history),
      }))
      .sort(
        (a, b) =>
          Number(!!a.duties.length) - Number(!!b.duties.length) ||
          a.person.name.localeCompare(b.person.name, "ru"),
      );
  }, [data, asOf, from, to, cutoff, valid]);
  const rows = candidatesFor(candidates, criteria);

  // Store the draft in this history entry so opening a source and going back keeps the shortlist.
  const scope = JSON.stringify([asOf, from, to]);
  const saved = location.state?.wfSelection;
  const ids = new Set<string>(
    saved?.scope === scope && Array.isArray(saved.ids) ? saved.ids : [],
  );
  const chosen = rows.filter((row) => ids.has(row.person.id));
  const chosenIds = chosen.map((row) => row.person.id);
  const openId: string | null = chosenIds.includes(saved?.openId)
    ? saved.openId
    : null;
  const everything = rows.length > 0 && rows.length === chosen.length;

  function navigateDraft(
    next: URLSearchParams,
    nextIds: string[],
    nextScope = scope,
    nextOpenId = openId,
  ) {
    setParams(next, {
      replace: true,
      preventScrollReset: true,
      state: {
        ...location.state,
        wfSelection: {
          scope: nextScope,
          ids: nextIds,
          openId:
            nextOpenId && nextIds.includes(nextOpenId) ? nextOpenId : null,
        },
      },
    });
  }
  function pick(nextIds: string[]) {
    setNotice("");
    navigateDraft(params, nextIds);
  }
  function change(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const updated = criteriaFrom(next, asOf);
    const dateChanged = updated.from !== from || updated.to !== to;
    const kept = dateChanged
      ? []
      : candidatesFor(candidates, updated)
          .filter((r) => ids.has(r.person.id))
          .map((r) => r.person.id);
    setNotice(
      kept.length < chosen.length
        ? dateChanged
          ? "Период изменён. Отметьте аудиторов для новых дат."
          : "Из подборки исключены аудиторы, которые не подходят под новые фильтры."
        : "",
    );
    navigateDraft(next, kept, JSON.stringify([asOf, updated.from, updated.to]));
  }
  const dirty = ["from", "to", "unit", "kind", "led", "show"].some((key) =>
    params.has(key),
  );

  return (
    <div className="wf-selection">
      <header className="wf-heading">
        <div>
          <h1>Подбор на период</h1>
          <p>
            Сравните назначения и опыт аудиторов перед формированием группы.
            Отметки не создают назначений.
          </p>
        </div>
        <Link to="/workforce/analytics?view=experience" className="wf-btn">
          <ChartNoAxesCombined size={16} aria-hidden="true" /> Анализ опыта
        </Link>
      </header>

      <section className="wf-panel" aria-labelledby="wf-sel-filters">
        <div className="wf-panel-head">
          <h2 id="wf-sel-filters">Параметры подбора</h2>
          <button
            type="button"
            className="wf-btn"
            disabled={!dirty}
            onClick={() =>
              change({
                from: null,
                to: null,
                unit: null,
                kind: null,
                led: null,
                show: null,
              })
            }
          >
            Сбросить фильтры
          </button>
        </div>
        <div className="wf-toolbar wf-sel-fields">
          <label>
            Дата начала
            <input
              type="date"
              value={from}
              required
              aria-invalid={!valid}
              aria-describedby={!valid ? "wf-sel-error" : undefined}
              onChange={(e) => change({ from: e.target.value })}
            />
          </label>
          <label>
            Дата окончания
            <input
              type="date"
              value={to}
              required
              aria-invalid={!valid}
              aria-describedby={!valid ? "wf-sel-error" : undefined}
              onChange={(e) => change({ to: e.target.value })}
            />
          </label>
          <label>
            Подразделение
            <select
              value={criteria.unit}
              onChange={(e) => change({ unit: e.target.value || null })}
            >
              <option value="">Все подразделения</option>
              {criteria.unit && !units.includes(criteria.unit) && (
                <option value={criteria.unit}>
                  {criteria.unit} (нет в реестре)
                </option>
              )}
              {units.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </select>
          </label>
          <label>
            Опыт по виду аудита
            <select
              value={criteria.kind}
              onChange={(e) => change({ kind: e.target.value || null })}
            >
              <option value="">Любой вид аудита</option>
              {criteria.kind && !kinds.includes(criteria.kind) && (
                <option value={criteria.kind}>
                  {criteria.kind} (нет в реестре)
                </option>
              )}
              {kinds.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </label>
        </div>
        {!valid && (
          <p id="wf-sel-error" className="wf-sel-error" role="alert">
            {!from || !to
              ? "Укажите обе даты периода."
              : from > to
                ? "Дата окончания не может быть раньше даты начала."
                : "Укажите корректные календарные даты."}
          </p>
        )}
        <div className="wf-sel-experience-filter">
          <label>
            <input
              type="checkbox"
              checked={criteria.led}
              onChange={(e) => change({ led: e.target.checked ? "1" : null })}
            />
            Только с опытом руководства
          </label>
          <p>
            {cutoff
              ? `Учитываются аудиты, завершённые по ${formatDay(cutoff)} включительно.`
              : "Учитываются только фактически завершённые аудиты."}
            {criteria.kind &&
              criteria.led &&
              " Руководство проверяется по выбранному виду."}
          </p>
        </div>
      </section>

      <section className="wf-panel" aria-labelledby="wf-sel-candidates">
        <div className="wf-panel-head wf-sel-results-head">
          <h2 id="wf-sel-candidates">
            Кандидаты
            {valid && <span className="wf-sel-count">{rows.length}</span>}
          </h2>
          <div className="wf-sel-results-actions">
            {chosen.length > 0 && (
              <button
                type="button"
                className="wf-link"
                onClick={() => {
                  const heading = document.getElementById("wf-sel-shortlist");
                  heading?.focus({ preventScroll: true });
                  heading?.scrollIntoView?.({ block: "start" });
                }}
              >
                Сравнить выбранных: {chosen.length}
              </button>
            )}
            <div
              className="wf-sel-toggle"
              role="group"
              aria-label="Показывать кандидатов"
            >
              <button
                type="button"
                aria-pressed={!criteria.all}
                onClick={() => change({ show: null })}
              >
                Без пересечений
              </button>
              <button
                type="button"
                aria-pressed={criteria.all}
                onClick={() => change({ show: "all" })}
              >
                Показать всех
              </button>
            </div>
          </div>
        </div>
        <p className="wf-sel-info">
          <Info size={16} aria-hidden="true" />
          Учитываются действующие и плановые назначения в SAQ. Если их нет,
          фактическую доступность сотрудника уточните отдельно.
        </p>
        {rows.length > 0 ? (
          <div className="wf-table-wrap">
            <table
              className="wf-table wf-sel-table"
              aria-label="Кандидаты на выбранный период"
            >
              <thead>
                <tr>
                  <th scope="col" className="wf-sel-check">
                    <input
                      type="checkbox"
                      aria-label="Выбрать всех показанных кандидатов"
                      checked={everything}
                      ref={(el) => {
                        if (el)
                          el.indeterminate = !!chosen.length && !everything;
                      }}
                      onChange={() =>
                        pick(everything ? [] : rows.map((r) => r.person.id))
                      }
                    />
                  </th>
                  <th scope="col">Аудитор</th>
                  <th scope="col">Завершённый опыт</th>
                  <th scope="col">Назначения в периоде</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ person, duties, audits, led }) => (
                  <tr key={person.id} data-picked={ids.has(person.id)}>
                    <td className="wf-sel-check">
                      <input
                        type="checkbox"
                        aria-label={`В подборку: ${person.name}`}
                        checked={ids.has(person.id)}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...chosenIds, person.id]
                              : chosenIds.filter((id) => id !== person.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <SourceLink person to={auditorPath(person.id)}>
                        {person.name}
                      </SourceLink>
                      <span className="wf-sel-caption">{person.position}</span>
                      <span className="wf-sel-caption">{person.unit}</span>
                    </td>
                    <td data-label="Завершённый опыт">
                      <Experience audits={audits} led={led} />
                    </td>
                    <td data-label="Назначения в периоде">
                      <Assignments duties={duties} asOf={asOf} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="wf-empty">
            {valid
              ? "По этим параметрам кандидаты не найдены. Измените фильтры или период."
              : "Укажите корректный период, чтобы увидеть кандидатов."}
          </div>
        )}
      </section>

      <section
        className="wf-panel wf-sel-draft"
        aria-labelledby="wf-sel-shortlist"
      >
        <div className="wf-panel-head">
          <div>
            <h2 id="wf-sel-shortlist" tabIndex={-1}>
              Сравнение аудиторов{" "}
              <span
                className="wf-sel-count"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="wf-sel-sr">Отмечено аудиторов: </span>
                {chosen.length}
              </span>
            </h2>
            {chosen.length > 0 && (
              <p className="wf-subtle">
                Назначения: {formatDay(from)} – {formatDay(to)}. Опыт: аудиты,
                завершённые по {formatDay(cutoff)} включительно
                {criteria.kind && ` по виду «${criteria.kind}»`}. Откройте
                «Дела», чтобы проверить цифры.
              </p>
            )}
          </div>
          {chosen.length > 0 && (
            <button type="button" className="wf-btn" onClick={() => pick([])}>
              Снять все отметки
            </button>
          )}
        </div>
        {chosen.length ? (
          <Comparison
            chosen={chosen}
            asOf={asOf}
            openId={openId}
            onOpen={(id) => navigateDraft(params, chosenIds, scope, id)}
            onRemove={(id) =>
              pick(chosenIds.filter((current) => current !== id))
            }
          />
        ) : (
          <p className="wf-sel-notice">
            {valid
              ? "Отметьте кандидатов в таблице выше, чтобы сравнить их опыт и назначения на выбранные даты."
              : "Укажите корректный период, чтобы сравнить аудиторов."}
          </p>
        )}
        {notice && (
          <p className="wf-sel-notice" role="status">
            {notice}
          </p>
        )}
      </section>
    </div>
  );
}
