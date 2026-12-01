import { useId, useMemo, type ReactNode } from "react";
import { ChevronDown, FileText, UsersRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { moduleLabels, roleLabels } from "./contracts";
import { formatDay } from "./domain";
import type { analyzePersonnel, PersonnelFilters } from "./personnelAnalytics";
import "./personnelBreakdown.css";

type Result = ReturnType<typeof analyzePersonnel>;
type Bucket = Result["regions"][number];
type CaseTeam = Result["cases"][number];
type Mode = PersonnelFilters["mode"];

interface BreakdownProps {
  view: "regions" | "cases" | "fields";
  result: Result;
  onRegion: (value: string) => void;
  onField: (value: string) => void;
  returnTo: string;
  mode: Mode;
}

const pct = new Intl.NumberFormat("ru-RU", {
  style: "percent",
  maximumFractionDigits: 1,
});
const moduleOrder = { evga: 0, sva: 1, pc: 2 };

function DataCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td>
      <span aria-hidden="true" className="wf-pbd-label">
        {label}
      </span>
      {children}
    </td>
  );
}

function ParticipationShare({ bucket }: { bucket: Bucket }) {
  if (!bucket.staff) return <>—</>;
  const share = bucket.engaged / bucket.staff;
  return (
    <span className="wf-pbd-share">
      <span>{pct.format(share)}</span>
      <span className="wf-pbd-track" aria-hidden="true">
        <span style={{ width: 100 * share + "%" }} />
      </span>
    </span>
  );
}

function BucketTable({
  buckets,
  regionView,
  mode,
  select,
}: {
  buckets: Bucket[];
  regionView: boolean;
  mode: Mode;
  select: (key: string) => void;
}) {
  const name = regionView ? "Регион службы" : "Направление образования";
  const engaged = mode === "current" ? "Задействованы" : "Участвовали";
  if (!buckets.length)
    return (
      <p className="wf-empty">
        По выбранным фильтрам сотрудников нет. Измените регион или направление
        образования.
      </p>
    );

  return (
    <div className="wf-pbd-scroller">
      <table
        className="wf-table wf-pbd-table wf-pbd-buckets"
        aria-label={
          regionView
            ? "Участие по регионам службы"
            : "Участие по направлениям образования"
        }
      >
        <thead>
          <tr>
            <th scope="col">{name}</th>
            <th scope="col">Всего аудиторов</th>
            <th scope="col">{engaged}</th>
            <th scope="col">Доля участия</th>
            <th scope="col">Мероприятий</th>
            <th scope="col">Участий</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.key}>
              <th scope="row">
                <button
                  type="button"
                  className="wf-link wf-pbd-drill"
                  onClick={() => select(bucket.key)}
                  aria-label={"Показать мероприятия: " + bucket.key}
                >
                  {bucket.key}
                </button>
              </th>
              <DataCell label="Всего аудиторов">{bucket.staff}</DataCell>
              <DataCell label={engaged}>{bucket.engaged}</DataCell>
              <DataCell label="Доля участия">
                <ParticipationShare bucket={bucket} />
              </DataCell>
              <DataCell label="Мероприятий">{bucket.cases}</DataCell>
              <DataCell label="Участий">{bucket.participations}</DataCell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function groupByKind(cases: Result["cases"]) {
  const groups = new Map<
    string,
    {
      key: string;
      module: CaseTeam["record"]["module"];
      kind: string;
      teams: CaseTeam[];
      people: Set<string>;
    }
  >();
  for (const team of cases) {
    const { module, kind } = team.record;
    const key = JSON.stringify([module, kind]);
    let group = groups.get(key);
    if (!group) {
      group = { key, module, kind, teams: [], people: new Set() };
      groups.set(key, group);
    }
    group.teams.push(team);
    for (const person of team.people) group.people.add(person.auditor.id);
  }
  return [...groups.values()].sort(
    (a, b) =>
      moduleOrder[a.module] - moduleOrder[b.module] ||
      a.kind.localeCompare(b.kind, "ru"),
  );
}

function TeamDetails({
  team,
  mode,
  returnTo,
}: {
  team: CaseTeam;
  mode: Mode;
  returnTo: string;
}) {
  const { record, people } = team;
  const { state } = useLocation();
  const back = {
    from: returnTo,
    fromLabel: "Кадровая аналитика",
    fromState: state,
  };
  return (
    <details className="wf-pbd-team">
      <summary>
        <span className="wf-pbd-chevron">
          <ChevronDown size={16} aria-hidden="true" />
        </span>
        <span className="wf-pbd-case-name">
          <span className="wf-pbd-meta">
            <span>{record.number}</span>{" "}
            <span>
              {mode === "completed"
                ? "Завершено " + formatDay(record.closedOn ?? "")
                : record.stage}
            </span>
          </span>
          <strong>{record.title}</strong>
        </span>
        <span className="wf-pbd-case-count">
          <UsersRound size={15} aria-hidden="true" />
          Аудиторов: {people.length}
        </span>
      </summary>
      <div className="wf-pbd-team-body">
        <div className="wf-pbd-team-head">
          <strong>Участники по выбранным фильтрам</strong>
          <Link
            to={"/workforce/cases/" + encodeURIComponent(record.id)}
            state={back}
            className="wf-link"
            aria-label={"Карточка дела " + record.number}
          >
            <FileText size={15} aria-hidden="true" />
            Карточка дела
          </Link>
        </div>
        <div className="wf-pbd-scroller">
          <table
            className="wf-table wf-pbd-table wf-pbd-people"
            aria-label={"Участники мероприятия «" + record.title + "»"}
          >
            <thead>
              <tr>
                <th scope="col">Аудитор</th>
                <th scope="col">Регион службы</th>
                <th scope="col">Направления образования</th>
                <th scope="col">Роль в мероприятии</th>
              </tr>
            </thead>
            <tbody>
              {people.map(({ auditor, region, fields, roles }) => (
                <tr key={auditor.id}>
                  <th scope="row">
                    <Link
                      to={
                        "/workforce/auditors/" +
                        encodeURIComponent(auditor.id) +
                        (mode === "completed" ? "?view=history" : "")
                      }
                      state={back}
                      className="wf-link"
                    >
                      {auditor.name}
                    </Link>
                    <span className="wf-pbd-position">{auditor.position}</span>
                  </th>
                  <DataCell label="Регион службы">{region}</DataCell>
                  <DataCell label="Направления образования">
                    {fields.join("; ")}
                  </DataCell>
                  <DataCell label="Роль в мероприятии">
                    {roles.map((role) => roleLabels[role]).join("; ")}
                  </DataCell>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

function CaseGroups({
  teams,
  mode,
  returnTo,
}: {
  teams: Result["cases"];
  mode: Mode;
  returnTo: string;
}) {
  const groups = useMemo(() => groupByKind(teams), [teams]);
  if (!groups.length)
    return (
      <p className="wf-empty">
        {mode === "current"
          ? "По выбранным фильтрам действующих назначений нет. Можно изменить фильтры или посмотреть завершённые мероприятия."
          : "За этот период нет завершённых мероприятий с участием выбранных сотрудников. Проверьте даты и фильтры."}
      </p>
    );
  return (
    <div className="wf-pbd-groups">
      {groups.map((group) => (
        <section className="wf-pbd-kind" key={group.key}>
          <div className="wf-pbd-kind-head">
            <h3>
              <span className="wf-badge">{moduleLabels[group.module]}</span>{" "}
              {group.kind}
            </h3>
            <p>
              Мероприятий: <strong>{group.teams.length}</strong>
              <span aria-hidden="true"> · </span>Аудиторов:{" "}
              <strong>{group.people.size}</strong>
            </p>
          </div>
          {group.teams.map((team) => (
            <TeamDetails
              key={team.record.id}
              team={team}
              mode={mode}
              returnTo={returnTo}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

export default function PersonnelBreakdown({
  view,
  result,
  onRegion,
  onField,
  returnTo,
  mode,
}: BreakdownProps) {
  const heading = useId();
  const regions = view === "regions";
  return (
    <section className="wf-panel wf-pbd" aria-labelledby={heading}>
      <div className="wf-panel-head">
        <div>
          <h2 id={heading}>
            {regions
              ? "Участие по регионам службы"
              : view === "fields"
                ? "Направления образования"
                : "Мероприятия и состав групп"}
          </h2>
          <p>
            {regions
              ? "Центральный аппарат и регионы показаны по месту службы сотрудника. Выберите регион, чтобы увидеть мероприятия его аудиторов."
              : view === "fields"
                ? "Выберите направление, чтобы увидеть мероприятия с участием аудиторов с таким образованием."
                : "Внутри каждого вида — мероприятия и число аудиторов по выбранным фильтрам. Раскройте мероприятие, чтобы увидеть участников."}
          </p>
        </div>
      </div>
      {view === "cases" ? (
        <CaseGroups teams={result.cases} mode={mode} returnTo={returnTo} />
      ) : (
        <>
          <BucketTable
            buckets={regions ? result.regions : result.fields}
            regionView={regions}
            mode={mode}
            select={regions ? onRegion : onField}
          />
          <p className="wf-pbd-note">
            {regions
              ? "Совместное мероприятие отражается в каждой участвующей территории, а в общем итоге считается один раз."
              : "Два диплома по одному направлению учитываются один раз. Если направлений несколько, аудитор отражается в каждом из них, а в общем итоге — один раз."}{" "}
            Одно участие — один аудитор в одном мероприятии, независимо от числа
            его ролей.
          </p>
        </>
      )}
    </section>
  );
}
