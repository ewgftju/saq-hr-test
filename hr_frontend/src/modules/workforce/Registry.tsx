import { useMemo } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  Inbox,
  RotateCcw,
  Search,
  UserRoundCheck,
  UserRoundSearch,
  UsersRound,
} from "lucide-react";
import type { Approval, Auditor, CaseRecord, Duty, DutyRow } from "./contracts";
import { moduleLabels, roleLabels } from "./contracts";
import { useWorkforce } from "./context";
import {
  assignmentSpan,
  currentDuties,
  formatDay,
  overdueOpen,
} from "./domain";
import "./registry.css";

export const casePath = (id: string) =>
  `/workforce/cases/${encodeURIComponent(id)}`;
const auditorPath = (id: string) =>
  `/workforce/auditors/${encodeURIComponent(id)}`;
const order: Record<Duty["role"], number> = { lead: 0, member: 1, object: 2 };
const compareRu = (a: string, b: string) =>
  a.localeCompare(b, "ru", { numeric: true });
const normal = (value: string) =>
  value.toLocaleLowerCase("ru").replace(/ё/g, "е").trim();

export interface CaseDuties {
  record: CaseRecord;
  duties: Duty[];
}

export function groupDuties(rows: DutyRow[]): CaseDuties[] {
  const groups = new Map<string, CaseDuties>();
  for (const { record, duty } of rows) {
    const group = groups.get(record.id);
    if (group) group.duties.push(duty);
    else groups.set(record.id, { record, duties: [duty] });
  }
  return [...groups.values()];
}

export function DateLine({ from, to }: { from: string; to: string }) {
  return (
    <>
      <time dateTime={from}>{formatDay(from)}</time>
      {to !== from && (
        <>
          {" "}
          – <time dateTime={to}>{formatDay(to)}</time>
        </>
      )}
    </>
  );
}

export function CaseIdentity({
  record,
  fromLabel,
}: {
  record: CaseRecord;
  fromLabel: string;
}) {
  const { pathname, search, state } = useLocation();
  return (
    <Link
      className="wf-link wf-rg-case"
      to={casePath(record.id)}
      state={{ from: pathname + search, fromLabel, fromState: state }}
      aria-label={`Открыть дело ${record.number}: ${record.title}`}
    >
      <span className="wf-rg-case-meta">
        <span className="wf-rg-module" data-module={record.module}>
          {moduleLabels[record.module]}
        </span>
        <span>{record.number}</span>
      </span>
      <span className="wf-rg-case-link">{record.title}</span>
    </Link>
  );
}

export function DutyList({ record, duties }: CaseDuties) {
  const roles = new Map<
    string,
    {
      role: Duty["role"];
      from: string;
      to: string;
      objects: Map<string, string>;
    }
  >();
  for (const duty of duties) {
    const { from, to } = assignmentSpan(record, duty);
    const key = JSON.stringify([duty.role, from, to]);
    const role = roles.get(key) ?? {
      role: duty.role,
      from,
      to,
      objects: new Map<string, string>(),
    };
    if (duty.objectId) {
      role.objects.set(
        duty.objectId,
        record.objects.find((object) => object.id === duty.objectId)?.name ||
          duty.objectId,
      );
    } else if (duty.role === "object") {
      role.objects.set("", "Объект не указан");
    }
    roles.set(key, role);
  }
  const rows = [...roles.entries()].sort(
    ([, a], [, b]) =>
      order[a.role] - order[b.role] || a.from.localeCompare(b.from),
  );
  return (
    <ul className="wf-rg-roles">
      {rows.map(([key, entry]) => (
        <li key={key}>
          <span className="wf-rg-role">{roleLabels[entry.role]}</span>
          {[...entry.objects]
            .sort((a, b) => compareRu(a[1], b[1]))
            .map(([id, name]) => (
              <span key={id} className="wf-rg-object">
                {name}
              </span>
            ))}
          {(entry.from !== record.start || entry.to !== record.end) && (
            <small className="wf-rg-duty-period">
              Участие: <DateLine from={entry.from} to={entry.to} />
            </small>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ApprovalTiming({
  item,
  asOf,
}: {
  item: Approval;
  asOf: string;
}) {
  const overdue = item.status === "pending" && item.due < asOf;
  const dueToday = item.status === "pending" && item.due === asOf;
  return (
    <div className="wf-rg-stage">
      <time dateTime={item.due}>{formatDay(item.due)}</time>
      {overdue && (
        <span className="wf-badge" data-tone="red">
          Просрочено
        </span>
      )}
      {dueToday && (
        <span className="wf-badge" data-tone="amber">
          Сегодня
        </span>
      )}
    </div>
  );
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

function AuditorIdentity({
  auditor,
  query,
  approvalCount = 0,
}: {
  auditor: Auditor;
  query: string;
  approvalCount?: number;
}) {
  const source = {
    from: "/workforce" + query,
    fromLabel: "К реестру аудиторов",
  };
  return (
    <div className="wf-rg-person">
      <span className="wf-rg-avatar" aria-hidden="true">
        {initials(auditor.name)}
      </span>
      <div>
        <Link
          to={auditorPath(auditor.id)}
          state={source}
          className="wf-link wf-rg-person-name"
        >
          {auditor.name}
        </Link>
        <span className="wf-rg-unit">{auditor.unit}</span>
        {approvalCount > 0 && (
          <Link
            className="wf-rg-person-approvals"
            to={auditorPath(auditor.id) + "?view=approvals"}
            state={source}
            aria-label={`Поручения на согласование: ${approvalCount}, ${auditor.name}`}
          >
            <ClipboardCheck size={12} aria-hidden="true" />
            На согласовании: {approvalCount}
          </Link>
        )}
      </div>
    </div>
  );
}

function RegistryEmpty({
  title,
  filtered,
  clear,
}: {
  title: string;
  filtered: boolean;
  clear: () => void;
}) {
  return (
    <div className="wf-empty wf-rg-empty">
      <Inbox size={24} aria-hidden="true" />
      <strong>{title}</strong>
      {filtered && (
        <>
          <span>Измените условия поиска или сбросьте фильтры.</span>
          <button type="button" className="wf-btn" onClick={clear}>
            <RotateCcw size={15} aria-hidden="true" />
            Сбросить фильтры
          </button>
        </>
      )}
    </div>
  );
}

const assignmentCaseSearch = ({ record, duty }: DutyRow) =>
  [
    record.title,
    record.number,
    record.kind,
    record.stage,
    moduleLabels[record.module],
    roleLabels[duty.role],
    record.objects.find((object) => object.id === duty.objectId)?.name || "",
  ].join(" ");

export default function Registry() {
  const { data, asOf } = useWorkforce();
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const approvalsTab = params.get("view") === "approvals";
  const q = params.get("q") || "";
  const unit = params.get("unit") || "";
  const module = params.get("module") || "";
  const role = params.get("role") || "";
  const load = params.get("load") || "";
  const due = params.get("due") || "";
  const term = normal(q);
  const filtered = Boolean(
    q || unit || module || (approvalsTab ? due : role || load),
  );
  const set = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const clear = () =>
    setParams(approvalsTab ? { view: "approvals" } : {}, {
      replace: true,
      preventScrollReset: true,
    });

  const people = useMemo(
    () =>
      data.auditors
        .map((auditor) => {
          const duties = currentDuties(data, auditor.id, asOf);
          const groups = groupDuties(duties).sort(
            (a, b) =>
              a.record.end.localeCompare(b.record.end) ||
              compareRu(a.record.number, b.record.number),
          );
          return { auditor, duties, groups };
        })
        .sort(
          (a, b) =>
            Number(Boolean(b.groups.length)) -
              Number(Boolean(a.groups.length)) ||
            compareRu(a.auditor.name, b.auditor.name),
        ),
    [data, asOf],
  );
  const units = useMemo(
    () =>
      [...new Set(data.auditors.map((auditor) => auditor.unit))].sort(
        compareRu,
      ),
    [data.auditors],
  );
  const pending = useMemo(() => {
    const auditors = new Map(
      data.auditors.map((auditor) => [auditor.id, auditor]),
    );
    const records = new Map(data.cases.map((record) => [record.id, record]));
    return data.approvals
      .filter((item) => item.status === "pending")
      .map((item) => ({
        item,
        auditor: auditors.get(item.auditorId),
        record: records.get(item.caseId),
      }))
      .sort(
        (a, b) =>
          a.item.due.localeCompare(b.item.due) ||
          compareRu(a.auditor?.name || "", b.auditor?.name || ""),
      );
  }, [data]);
  const withDuties = people.filter(({ groups }) => groups.length > 0).length;
  const pendingByAuditor = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { item } of pending)
      counts.set(item.auditorId, (counts.get(item.auditorId) || 0) + 1);
    return counts;
  }, [pending]);
  const personSearch = (auditor: Auditor) =>
    normal(`${auditor.name} ${auditor.unit} ${auditor.position}`).includes(
      term,
    );
  const matches = people.filter(({ auditor, duties }) => {
    if (
      (unit && auditor.unit !== unit) ||
      (load === "assigned" && !duties.length) ||
      (load === "unassigned" && duties.length)
    )
      return false;
    const eligible = duties.filter(
      ({ record, duty }) =>
        (!module || record.module === module) && (!role || duty.role === role),
    );
    if ((module || role) && !eligible.length) return false;
    return (
      !term ||
      personSearch(auditor) ||
      eligible.some((row) => normal(assignmentCaseSearch(row)).includes(term))
    );
  });
  const approvals = pending.filter(({ item, auditor, record }) => {
    if (
      (unit && auditor?.unit !== unit) ||
      (module && record?.module !== module)
    )
      return false;
    if (
      (due === "overdue" && item.due >= asOf) ||
      (due === "today" && item.due !== asOf) ||
      (due === "later" && item.due <= asOf)
    )
      return false;
    return (
      !term ||
      (auditor && personSearch(auditor)) ||
      normal(
        [item.title, record?.title, record?.number, record?.stage].join(" "),
      ).includes(term)
    );
  });
  const stats = [
    {
      label: "Всего аудиторов",
      value: people.length,
      icon: UsersRound,
      color: "blue",
    },
    {
      label: "С назначениями",
      value: withDuties,
      icon: BriefcaseBusiness,
      color: "indigo",
    },
    {
      label: "Без назначений",
      value: people.length - withDuties,
      icon: UserRoundCheck,
      color: "green",
    },
    {
      label: "Поручения на согласование",
      value: pending.length,
      icon: ClipboardCheck,
      color: "amber",
    },
  ];

  return (
    <div className="wf-rg-workspace">
      <header className="wf-heading">
        <div>
          <h1>Занятость аудиторов</h1>
          <p>Текущие назначения по мероприятиям и поручения на согласование.</p>
        </div>
        <div className="wf-heading-actions">
          <Link
            to="/workforce/analytics?view=experience"
            className="wf-btn wf-primary"
          >
            <ChartNoAxesCombined size={16} aria-hidden="true" />
            Кадровая аналитика
          </Link>
          <Link to="/workforce/selection" className="wf-btn">
            <UserRoundSearch size={16} aria-hidden="true" />
            Подобрать аудиторов
          </Link>
        </div>
      </header>

      <div
        className="wf-kpis wf-rg-stats"
        aria-label="Сводка по всем подразделениям"
      >
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="wf-kpi wf-rg-stat" data-color={color}>
            <span className="wf-rg-stat-icon" aria-hidden="true">
              <Icon size={19} />
            </span>
            <div className="wf-rg-stat-copy">
              <span className="wf-rg-stat-label">{label}</span>
              <strong>{value}</strong>
            </div>
          </div>
        ))}
      </div>

      <section
        className="wf-panel wf-rg-panel"
        aria-labelledby="wf-registry-title"
      >
        <div className="wf-panel-head wf-rg-panel-head">
          <h2 id="wf-registry-title">Реестр аудиторов</h2>
          <span className="wf-rg-date">
            <CalendarDays size={15} aria-hidden="true" />
            На <time dateTime={asOf}>{formatDay(asOf)}</time>
          </span>
        </div>
        <div className="wf-rg-tabs" role="group" aria-label="Вид реестра">
          <button
            type="button"
            aria-pressed={!approvalsTab}
            onClick={() => set("view", "")}
          >
            Назначения
          </button>
          <button
            type="button"
            aria-pressed={approvalsTab}
            onClick={() => set("view", "approvals")}
          >
            Согласования
          </button>
        </div>
        <div
          className={`wf-toolbar wf-rg-filters${approvalsTab ? " wf-rg-filters-approvals" : ""}`}
        >
          <label>
            <span>Поиск</span>
            <span className="wf-rg-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Поиск по аудитору или мероприятию"
                placeholder="Аудитор или мероприятие"
                value={q}
                onChange={(event) => set("q", event.target.value)}
              />
            </span>
          </label>
          <label>
            <span>Подразделение</span>
            <select
              value={unit}
              onChange={(event) => set("unit", event.target.value)}
            >
              <option value="">Все подразделения</option>
              {units.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Модуль</span>
            <select
              value={module}
              onChange={(event) => set("module", event.target.value)}
            >
              <option value="">Все модули</option>
              {Object.entries(moduleLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {approvalsTab ? (
            <label>
              <span>Срок поручения</span>
              <select
                value={due}
                onChange={(event) => set("due", event.target.value)}
              >
                <option value="">Все сроки</option>
                <option value="overdue">Просрочено</option>
                <option value="today">Сегодня</option>
                <option value="later">Предстоит</option>
              </select>
            </label>
          ) : (
            <>
              <label>
                <span>Роль</span>
                <select
                  value={role}
                  onChange={(event) => set("role", event.target.value)}
                >
                  <option value="">Все роли</option>
                  {Object.entries(roleLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Занятость</span>
                <select
                  value={load}
                  onChange={(event) => set("load", event.target.value)}
                >
                  <option value="">Все аудиторы</option>
                  <option value="assigned">С назначениями</option>
                  <option value="unassigned">Без назначений</option>
                </select>
              </label>
            </>
          )}
        </div>
        <div className="wf-rg-resultline">
          <span role="status">
            {approvalsTab
              ? `Поручений: ${approvals.length}`
              : `Аудиторов: ${matches.length} из ${people.length}`}
            {!approvalsTab && matches.length > 0 && (module || role)
              ? " · Показаны все текущие назначения найденных сотрудников."
              : ""}
          </span>
          {filtered &&
            (approvalsTab ? approvals.length : matches.length) > 0 && (
              <button type="button" className="wf-rg-reset" onClick={clear}>
                <RotateCcw size={13} aria-hidden="true" />
                Сбросить фильтры
              </button>
            )}
        </div>

        {approvalsTab ? (
          approvals.length ? (
            <div className="wf-table-wrap wf-rg-wrap">
              <table className="wf-table wf-rg-table wf-rg-approvals-table">
                <caption className="wf-rg-sr">
                  Незавершённые поручения на согласование
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Аудитор</th>
                    <th scope="col">Поручение</th>
                    <th scope="col">Дело</th>
                    <th scope="col">Срок</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.map(({ item, auditor, record }) => (
                    <tr key={item.id}>
                      <th scope="row" className="wf-rg-person-cell">
                        {auditor ? (
                          <AuditorIdentity auditor={auditor} query={search} />
                        ) : (
                          "Аудитор не указан"
                        )}
                      </th>
                      <td data-label="Поручение">{item.title}</td>
                      <td data-label="Дело">
                        {record ? (
                          <CaseIdentity
                            record={record}
                            fromLabel="К согласованиям"
                          />
                        ) : (
                          <Link className="wf-link" to={casePath(item.caseId)}>
                            Открыть дело {item.caseId}
                          </Link>
                        )}
                      </td>
                      <td data-label="Срок">
                        <ApprovalTiming item={item} asOf={asOf} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <RegistryEmpty
              title={
                filtered
                  ? "Поручения не найдены"
                  : "Нет поручений на согласование"
              }
              filtered={filtered}
              clear={clear}
            />
          )
        ) : matches.length ? (
          <div className="wf-table-wrap wf-rg-wrap">
            <table className="wf-table wf-rg-table wf-rg-duty-table">
              <caption className="wf-rg-sr">
                Текущие назначения аудиторов на {formatDay(asOf)}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Аудитор</th>
                  <th scope="col">Мероприятие</th>
                  <th scope="col">Роль и объект ответственности</th>
                  <th scope="col">Этап и срок дела</th>
                </tr>
              </thead>
              {matches.map(({ auditor, groups }) => (
                <tbody key={auditor.id}>
                  {groups.length ? (
                    groups.map(({ record, duties }, index) => (
                      <tr key={record.id}>
                        {index === 0 && (
                          <th
                            scope="rowgroup"
                            rowSpan={groups.length}
                            className="wf-rg-person-cell"
                          >
                            <AuditorIdentity
                              auditor={auditor}
                              query={search}
                              approvalCount={pendingByAuditor.get(auditor.id)}
                            />
                          </th>
                        )}
                        <td data-label="Мероприятие">
                          <CaseIdentity
                            record={record}
                            fromLabel="К реестру аудиторов"
                          />
                        </td>
                        <td data-label="Участие">
                          <DutyList record={record} duties={duties} />
                        </td>
                        <td data-label="Этап и срок">
                          <div className="wf-rg-stage">
                            <span>{record.stage}</span>
                            <small>
                              до{" "}
                              <time dateTime={record.end}>
                                {formatDay(record.end)}
                              </time>
                            </small>
                            {duties.some((duty) =>
                              overdueOpen(record, duty, asOf),
                            ) && (
                              <span className="wf-badge" data-tone="amber">
                                Срок истёк
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <th scope="rowgroup" className="wf-rg-person-cell">
                        <AuditorIdentity
                          auditor={auditor}
                          query={search}
                          approvalCount={pendingByAuditor.get(auditor.id)}
                        />
                      </th>
                      <td colSpan={3} className="wf-rg-no-duty">
                        <span className="wf-badge" data-tone="muted">
                          Без назначений
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              ))}
            </table>
          </div>
        ) : (
          <RegistryEmpty
            title={
              filtered ? "Аудиторы не найдены" : "В реестре пока нет аудиторов"
            }
            filtered={filtered}
            clear={clear}
          />
        )}
      </section>
    </div>
  );
}
