import { useMemo } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  BriefcaseBusiness,
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  Database,
  GraduationCap,
  Layers,
  MapPin,
  PanelsTopLeft,
  RotateCcw,
  Users,
  UsersRound,
} from "lucide-react";
import { useWorkforce } from "./context";
import { moduleLabels, type ModuleId } from "./contracts";
import { formatDay, validRange } from "./domain";
import { analyzePersonnel, type PersonnelFilters } from "./personnelAnalytics";
import PersonnelBreakdown from "./PersonnelBreakdown";
import ExperienceWorkspace from "./ExperienceWorkspace";
import "./personnelPage.css";

const views = [
  { key: "regions", label: "По регионам", Icon: MapPin },
  { key: "cases", label: "По мероприятиям", Icon: ClipboardList },
  { key: "fields", label: "По образованию", Icon: GraduationCap },
] as const;
const modules = Object.entries(moduleLabels) as [ModuleId, string][];
type QueryUpdate = Record<string, string | null>;
const clearExperienceControls: QueryUpdate = {
  expQ: null,
  expFocus: null,
  expPerson: null,
  expDetail: null,
  expStaff: null,
  expType: null,
  expMetric: null,
  chartYear: null,
};

function selectOptions(values: string[], selected?: string) {
  const options = values.map((value) => (
    <option key={value} value={value}>
      {value}
    </option>
  ));
  // A saved link can refer to a category no longer in the authorised snapshot.
  if (selected && !values.includes(selected)) {
    options.push(
      <option key={selected} value={selected}>
        {selected} (нет в срезе)
      </option>,
    );
  }
  return options;
}

export default function PersonnelAnalyticsPage() {
  const { data, asOf, demo } = useWorkforce();
  const [params, setParams] = useSearchParams();
  const { pathname, search, state } = useLocation();
  const experience = params.get("view") === "experience";
  const view =
    views.find((v) => v.key === params.get("view"))?.key ?? "regions";
  const mode =
    experience || params.get("mode") === "completed" ? "completed" : "current";
  const returnTo = pathname + search;
  const experienceFrom =
    !experience &&
    view === "cases" &&
    typeof state?.experienceFrom === "string" &&
    state.experienceFrom.startsWith("/workforce/analytics?") &&
    new URLSearchParams(state.experienceFrom.split("?")[1]).get("view") ===
      "experience"
      ? state.experienceFrom
      : null;
  const region = params.get("region") || undefined;
  const field = params.get("field") || undefined;
  const module = modules.find(([key]) => key === params.get("module"))?.[0];
  const kind = params.get("kind") || undefined;
  const from = params.get("from") ?? asOf.slice(0, 4) + "-01-01";
  const to = params.get("to") ?? asOf;
  const filters = useMemo<PersonnelFilters>(
    () => ({ mode, range: { from, to }, region, field, module, kind }),
    [mode, from, to, region, field, module, kind],
  );
  const result = useMemo(
    () => analyzePersonnel(data, asOf, filters),
    [data, asOf, filters],
  );
  const kinds = useMemo(
    () =>
      Array.from(
        new Set(
          data.cases
            .filter((c) => !module || c.module === module)
            .map((c) => c.kind),
        ),
      ).sort((a, b) => a.localeCompare(b, "ru")),
    [data.cases, module],
  );
  const periodError =
    mode !== "completed"
      ? ""
      : !validRange({ from, to })
        ? "Укажите обе даты. Начало периода не может быть позже окончания."
        : to > asOf
          ? "Конец периода не может быть позже даты сведений SAQ: " +
            formatDay(asOf) +
            "."
          : "";
  function change(
    update: QueryUpdate,
    replace = true,
    navState?: { experienceFrom: string },
  ) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(update)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace, preventScrollReset: true, state: navState },
    );
  }
  const hasFilters = Boolean(
    region ||
      field ||
      module ||
      kind ||
      params.has("from") ||
      params.has("to") ||
      (experience &&
        ["expQ", "expFocus", "expStaff", "expType", "chartYear"].some((key) =>
          params.has(key),
        )) ||
      (!experience && mode === "completed"),
  );
  function drillToCases(selection: QueryUpdate) {
    change(
      {
        ...clearExperienceControls,
        lens: null,
        view: "cases",
        mode: "completed",
        ...selection,
      },
      false,
      {
        experienceFrom: returnTo,
      },
    );
  }
  const indicators = [
    {
      label: "Сотрудников в выборке",
      count: result.total.staff,
      detail: "По региону и образованию",
      Icon: UsersRound,
      tone: "neutral",
    },
    {
      label:
        mode === "current" ? "Задействовано сейчас" : "Участвовали за период",
      count: result.total.engaged,
      detail: "Уникальные сотрудники",
      Icon: Users,
      tone: "indigo",
    },
    {
      label: mode === "completed" ? "Завершённые мероприятия" : "Мероприятия",
      count: result.total.cases,
      detail: "С участниками из выборки",
      Icon: BriefcaseBusiness,
      tone: "green",
    },
    {
      label: "Участия",
      count: result.total.participations,
      detail: "Пары «сотрудник — дело»",
      Icon: Layers,
      tone: "amber",
    },
  ];
  return (
    <div className="wf-personnel-page">
      <header className="wf-heading">
        <div>
          <p className="wf-eyebrow">Кадровое производство</p>
          <h1>Кадровая аналитика</h1>
          <p>
            Участие аудиторов КВГА, состав групп и подтверждённый опыт по
            завершённым делам.
          </p>
        </div>
      </header>
      <div
        className="wf-pa-sections"
        role="group"
        aria-label="Разделы кадровой аналитики"
      >
        <button
          type="button"
          aria-pressed={!experience}
          onClick={() => {
            if (experience) change({ view: null, mode: "completed" }, false);
          }}
        >
          <PanelsTopLeft size={17} aria-hidden="true" /> Сводка участия
        </button>
        <button
          type="button"
          aria-pressed={experience}
          onClick={() => {
            if (!experience)
              change({ view: "experience", mode: "completed" }, false);
          }}
        >
          <ChartColumn size={17} aria-hidden="true" /> Анализ опыта
        </button>
      </div>
      <section
        className="wf-panel wf-pa-criteria"
        aria-label="Параметры кадровой аналитики"
      >
        <div className="wf-pa-filter-head">
          {experience ? (
            <strong className="wf-pa-experience-period">
              <CalendarCheck size={16} aria-hidden="true" /> Период завершения
              мероприятий
            </strong>
          ) : (
            <div
              className="wf-pa-modes"
              role="group"
              aria-label="Период участия"
            >
              <button
                type="button"
                aria-pressed={mode === "current"}
                onClick={() => change({ mode: null, from: null, to: null })}
              >
                <BriefcaseBusiness size={15} aria-hidden="true" /> Текущие
                назначения
              </button>
              <button
                type="button"
                aria-pressed={mode === "completed"}
                onClick={() => change({ mode: "completed" })}
              >
                <CalendarCheck size={15} aria-hidden="true" /> Завершённые за
                период
              </button>
            </div>
          )}
          {hasFilters && (
            <button
              type="button"
              className="wf-link wf-pa-reset"
              onClick={() =>
                change({
                  ...clearExperienceControls,
                  region: null,
                  field: null,
                  module: null,
                  kind: null,
                  mode: null,
                  from: null,
                  to: null,
                })
              }
            >
              <RotateCcw size={14} aria-hidden="true" /> Сбросить фильтры
            </button>
          )}
        </div>
        {mode === "completed" && (
          <div className="wf-toolbar wf-pa-range">
            <label>
              С
              <input
                type="date"
                value={from}
                max={asOf}
                aria-invalid={Boolean(periodError)}
                aria-describedby={periodError ? "pa-period-error" : undefined}
                onChange={(e) => change({ from: e.target.value })}
              />
            </label>
            <label>
              По
              <input
                type="date"
                value={to}
                max={asOf}
                aria-invalid={Boolean(periodError)}
                aria-describedby={periodError ? "pa-period-error" : undefined}
                onChange={(e) => change({ to: e.target.value })}
              />
            </label>
            <span>
              {periodError
                ? "По фактической дате завершения дела."
                : "Завершение дел: " +
                  formatDay(from) +
                  " – " +
                  formatDay(to) +
                  "."}{" "}
              Регион и образование — на дату кадрового среза.
            </span>
          </div>
        )}
        <div className="wf-toolbar wf-pa-filters">
          <label>
            Регион службы
            <select
              value={region || ""}
              onChange={(e) => change({ region: e.target.value || null })}
            >
              <option value="">Все регионы и ЦА</option>
              {selectOptions(result.regionOptions, region)}
            </select>
          </label>
          <label>
            Направление образования
            <select
              value={field || ""}
              onChange={(e) => change({ field: e.target.value || null })}
            >
              <option value="">Все направления</option>
              {selectOptions(result.fieldOptions, field)}
            </select>
          </label>
          <label>
            Модуль
            <select
              value={module || ""}
              onChange={(e) =>
                change({ module: e.target.value || null, kind: null })
              }
            >
              <option value="">Все модули</option>
              {modules.map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Вид мероприятия
            <select
              value={kind || ""}
              onChange={(e) => change({ kind: e.target.value || null })}
            >
              <option value="">Все виды</option>
              {selectOptions(kinds, kind)}
            </select>
          </label>
        </div>
        <div className="wf-pa-sources">
          <span>
            <Database size={14} aria-hidden="true" /> SAQ: назначения на{" "}
            <time dateTime={asOf}>{formatDay(asOf)}</time>
          </span>
          <span>
            {demo ? "Е-кадры (демо)" : "Кадровый срез"}:{" "}
            {data.personnel ? (
              <time dateTime={data.personnel.asOf}>
                {formatDay(data.personnel.asOf)}
              </time>
            ) : (
              "не предоставлен"
            )}
          </span>
        </div>
      </section>
      {!data.personnel && (
        <p className="wf-pa-notice" role="status">
          Кадровый срез не предоставлен. Участие по делам SAQ доступно, но
          сведений о регионе службы и образовании нет.
        </p>
      )}
      {periodError ? (
        <p
          className="wf-panel wf-pa-notice wf-pa-invalid"
          id="pa-period-error"
          role="alert"
        >
          {periodError}
        </p>
      ) : (
        <>
          <section className="wf-kpis wf-pa-stats" aria-label="Итоги выборки">
            {indicators.map(({ label, count, detail, Icon, tone }) => (
              <div className="wf-kpi wf-pa-stat" key={tone} data-tone={tone}>
                <span className="wf-pa-stat-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span>{label}</span>
                <strong>{count}</strong>
                <small>{detail}</small>
              </div>
            ))}
          </section>
          {experience ? (
            <ExperienceWorkspace
              result={result}
              data={data}
              filters={filters}
              returnTo={returnTo}
              onDrill={drillToCases}
            />
          ) : (
            <>
              {experienceFrom && (
                <Link className="wf-link wf-pa-return" to={experienceFrom}>
                  Вернуться к анализу опыта
                </Link>
              )}
              <div
                className="wf-pa-views"
                role="group"
                aria-label="Представление аналитики"
              >
                {views.map(({ key, label, Icon }) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={key === view}
                    onClick={() =>
                      change({ view: key === "regions" ? null : key }, false)
                    }
                  >
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
              <PersonnelBreakdown
                result={result}
                view={view}
                mode={mode}
                returnTo={returnTo}
                onRegion={(value) =>
                  change({ region: value, view: "cases" }, false)
                }
                onField={(value) =>
                  change({ field: value, view: "cases" }, false)
                }
              />
            </>
          )}
        </>
      )}
      <details className="wf-pa-method">
        <summary>
          <ChartColumn size={15} aria-hidden="true" /> Источники и правила
          расчёта
        </summary>
        <p>
          SAQ даёт состав групп, роли и факт завершения. Из Е-кадры
          предполагается получать регион службы и образование по идентификатору
          сотрудника.{" "}
          {demo &&
            "На стенде обе части смоделированы; подключения к Е-кадры нет."}
        </p>
        <p>
          Сотрудник с несколькими ролями в одном деле даёт одно участие.
          Согласование документа не считается участием. Общее дело двух регионов
          входит в результат каждого региона и только один раз — в общий итог.
        </p>
        <p>
          Два направления образования показываются в двух строках, но сотрудник
          в общем итоге один. Отсутствие сведений об образовании не означает
          отсутствие образования. Эти показатели не измеряют квалификацию или
          отработанное время.
        </p>
      </details>
    </div>
  );
}
