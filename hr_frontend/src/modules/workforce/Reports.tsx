import { useMemo } from "react";
import { ChevronRight, Download } from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Modal } from "../../components/ui";
import { exportCsv } from "../../utils/csv";
import { useWorkforce } from "./context";
import { metricLabels, moduleLabels } from "./contracts";
import type {
  Auditor,
  DateRange,
  Evidence,
  Metric,
  WorkforceData,
} from "./contracts";
import { formatDay, reportEvidence, validRange } from "./domain";
import "./reports.css";

const metrics: Metric[] = ["audits", "led", "objects", "checks"];
const quarters = ["I", "II", "III", "IV"];
const allUnits = "Все подразделения";
const totalLabels = { ...metricLabels, led: "Из них под руководством" };
type Mode = "quarter" | "year" | "custom";
type Breakdown = Evidence & { people?: string[] };
type Values = Record<Metric, Breakdown[]>;
type PersonRow = { auditor: Auditor; values: Values };

function byMetric<T>(make: (metric: Metric) => T): Record<Metric, T> {
  return {
    audits: make("audits"),
    led: make("led"),
    objects: make("objects"),
    checks: make("checks"),
  };
}

function calendarRange(year: number, quarter?: number): DateRange {
  if (!quarter) return { from: `${year}-01-01`, to: `${year}-12-31` };
  const start = ["01-01", "04-01", "07-01", "10-01"][quarter - 1];
  const end = ["03-31", "06-30", "09-30", "12-31"][quarter - 1];
  return { from: `${year}-${start}`, to: `${year}-${end}` };
}

function evidenceKey(item: Evidence) {
  return JSON.stringify([
    item.record.module,
    item.record.id,
    item.objectId ?? null,
  ]);
}

function triggerId(metric: Metric, auditorId?: string | null) {
  return auditorId
    ? `wf-report-person-${metric}-${encodeURIComponent(auditorId)}`
    : `wf-report-total-${metric}`;
}

function makeReport(data: WorkforceData, unit: string, range: DateRange) {
  const rows: PersonRow[] = data.auditors
    .filter((person) => !unit || person.unit === unit)
    .sort(
      (a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id),
    )
    .map((auditor) => ({
      auditor,
      values: byMetric((metric) =>
        reportEvidence(data, auditor.id, metric, range),
      ),
    }));
  const totals = byMetric((metric) => {
    const unique = new Map<string, Evidence & { people: string[] }>();
    for (const row of rows) {
      for (const item of row.values[metric]) {
        const key = evidenceKey(item);
        const shared = unique.get(key);
        if (shared) shared.people.push(row.auditor.name);
        else unique.set(key, { ...item, people: [row.auditor.name] });
      }
    }
    return [...unique.values()];
  });
  return { rows, totals };
}

function BreakdownList({ items }: { items: Breakdown[] }) {
  const { pathname, search } = useLocation();
  const sorted = [...items].sort(
    (a, b) =>
      (b.record.closedOn ?? "").localeCompare(a.record.closedOn ?? "") ||
      a.record.number.localeCompare(b.record.number, "ru") ||
      (a.objectId ?? "").localeCompare(b.objectId ?? "", "ru"),
  );
  return (
    <ul className="wf-report-evidence">
      {sorted.map(({ record, objectId, people }) => (
        <li key={evidenceKey({ record, objectId })}>
          <div>
            <div className="wf-report-case-meta">
              <span className="wf-badge" data-tone="blue">
                {moduleLabels[record.module]}
              </span>
              <span>{record.number}</span>
            </div>
            <Link
              className="wf-link wf-report-case-link"
              aria-label={`${record.number}: ${record.title}`}
              to={`/workforce/cases/${encodeURIComponent(record.id)}`}
              state={{
                from: pathname + search,
                fromLabel: "К отчёту об участии",
              }}
            >
              {record.title}
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
            {objectId != null && (
              <p>
                <strong>Объект:</strong>{" "}
                {record.objects.find((item) => item.id === objectId)?.name ??
                  objectId}
              </p>
            )}
            {people && (
              <p>
                <strong>Сотрудники:</strong> {people.join(", ")}
              </p>
            )}
          </div>
          <div className="wf-report-closed">
            <span>Дата завершения</span>
            {record.closedOn && (
              <time dateTime={record.closedOn}>
                {formatDay(record.closedOn)}
              </time>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Reports() {
  const { data, asOf } = useWorkforce();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const currentYear = Number(asOf.slice(0, 4));
  const currentQuarter = Math.ceil(Number(asOf.slice(5, 7)) / 3);
  const period = params.get("period");
  const mode: Mode =
    period === "year" || period === "custom" ? period : "quarter";
  const yearParam = params.get("year") ?? "";
  const year = /^[1-9]\d{3}$/.test(yearParam) ? Number(yearParam) : currentYear;
  const quarterParam = params.get("quarter") ?? "";
  const quarter = /^[1-4]$/.test(quarterParam)
    ? Number(quarterParam)
    : currentQuarter;
  const unit = params.get("unit") ?? "";
  const preset = calendarRange(year, mode === "year" ? undefined : quarter);
  const from =
    mode === "custom" ? (params.get("from") ?? preset.from) : preset.from;
  const to = mode === "custom" ? (params.get("to") ?? preset.to) : preset.to;
  const valid = validRange({ from, to });
  const dateLabel = valid ? `${formatDay(from)} — ${formatDay(to)}` : "";
  const periodLabel =
    mode === "quarter"
      ? `${quarters[quarter - 1]} квартал ${year} года`
      : mode === "year"
        ? `${year} год`
        : "Произвольный период";
  const units = useMemo(
    () =>
      [...new Set(data.auditors.map((item) => item.unit).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "ru"),
      ),
    [data.auditors],
  );
  const years = useMemo(() => {
    const options = new Set([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
      year,
    ]);
    for (const record of data.cases) {
      if (record.closedOn && /^[1-9]\d{3}-/.test(record.closedOn))
        options.add(Number(record.closedOn.slice(0, 4)));
    }
    return [...options].sort((a, b) => b - a);
  }, [data.cases, currentYear, year]);
  const report = useMemo(
    () => (valid ? makeReport(data, unit, { from, to }) : null),
    [data, unit, from, to, valid],
  );
  const selectedMetric = metrics.find(
    (metric) => metric === params.get("detail"),
  );
  const selectedAuditor = params.get("auditor");
  const detailRow = selectedAuditor
    ? report?.rows.find((row) => row.auditor.id === selectedAuditor)
    : undefined;
  const selectedItems =
    report && selectedMetric && (!selectedAuditor || detailRow)
      ? (detailRow?.values ?? report.totals)[selectedMetric]
      : undefined;

  function filter(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    next.delete("detail");
    next.delete("auditor");
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function changeMode(next: Mode) {
    if (next === "custom")
      filter({ period: next, from: preset.from, to: preset.to });
    else filter({ period: next, from: null, to: null });
  }

  function openDetails(metric: Metric, auditorId?: string) {
    const next = new URLSearchParams(params);
    next.set("detail", metric);
    if (auditorId) next.set("auditor", auditorId);
    else next.delete("auditor");
    setParams(next, {
      preventScrollReset: true,
      state: { workforceReportDetail: true },
    });
  }

  function closeDetails() {
    const trigger = selectedMetric
      ? document.getElementById(triggerId(selectedMetric, selectedAuditor))
      : null;
    if (location.state?.workforceReportDetail) navigate(-1);
    else filter({});
    // A return from a case restores the dialog from its URL, with no previously focused report cell.
    if (trigger)
      requestAnimationFrame(() => {
        if (trigger.isConnected) trigger.focus();
      });
  }

  function download() {
    if (!report) return;
    const prefix = [periodLabel, from, to, unit || allUnits];
    const numbers = (values: Values) =>
      metrics.map((metric) => values[metric].length);
    exportCsv(
      `SAQ-участие-${from}_${to}.csv`,
      [
        "Период",
        "Дата начала",
        "Дата окончания",
        "Фильтр подразделения",
        "Тип строки",
        "Сотрудник",
        "Подразделение",
        ...metrics.map((metric) => metricLabels[metric]),
      ],
      [
        ...report.rows.map(({ auditor, values }) => [
          ...prefix,
          "Сотрудник",
          auditor.name,
          auditor.unit,
          ...numbers(values),
        ]),
        [
          ...prefix,
          "Итого без повторов (объекты в рамках дела)",
          "",
          unit || allUnits,
          ...numbers(report.totals),
        ],
      ],
    );
  }

  const hasFilters =
    mode !== "quarter" ||
    quarter !== currentQuarter ||
    year !== currentYear ||
    !!unit;
  const empty =
    report && !metrics.some((metric) => report.totals[metric].length);
  return (
    <div className="wf-page wf-report">
      <header className="wf-heading wf-report-heading">
        <div>
          <h1>Отчёт об участии</h1>
          <p>
            Участие сотрудников в завершённых аудитах ЭВГА и СВА и проверках
            профконтроля.
          </p>
        </div>
        <button
          type="button"
          className="wf-btn wf-primary"
          onClick={download}
          disabled={!valid}
        >
          <Download size={16} aria-hidden="true" /> Выгрузить CSV
        </button>
      </header>

      <section
        className="wf-panel wf-report-filters"
        aria-label="Параметры отчёта"
      >
        <div className="wf-toolbar wf-report-toolbar">
          <label>
            Период
            <select
              value={mode}
              onChange={(event) => changeMode(event.target.value as Mode)}
            >
              <option value="quarter">Квартал</option>
              <option value="year">Год</option>
              <option value="custom">Произвольный период</option>
            </select>
          </label>
          {mode === "custom" ? (
            <>
              <label>
                Дата начала
                <input
                  type="date"
                  required
                  value={from}
                  aria-invalid={!valid}
                  aria-describedby={
                    valid ? undefined : "wf-report-period-error"
                  }
                  onChange={(event) => filter({ from: event.target.value })}
                />
              </label>
              <label>
                Дата окончания
                <input
                  type="date"
                  required
                  value={to}
                  aria-invalid={!valid}
                  aria-describedby={
                    valid ? undefined : "wf-report-period-error"
                  }
                  onChange={(event) => filter({ to: event.target.value })}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Год
                <select
                  value={year}
                  onChange={(event) => filter({ year: event.target.value })}
                >
                  {years.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              {mode === "quarter" && (
                <label>
                  Квартал
                  <select
                    value={quarter}
                    onChange={(event) =>
                      filter({ quarter: event.target.value })
                    }
                  >
                    {quarters.map((name, index) => (
                      <option key={name} value={index + 1}>
                        {name} квартал
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          <label className="wf-report-unit">
            Подразделение
            <select
              value={unit}
              onChange={(event) => filter({ unit: event.target.value || null })}
            >
              <option value="">{allUnits}</option>
              {unit && !units.includes(unit) && (
                <option value={unit}>{unit}</option>
              )}
              {units.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {hasFilters && (
            <button
              className="wf-btn"
              type="button"
              onClick={() =>
                filter({
                  period: null,
                  year: null,
                  quarter: null,
                  from: null,
                  to: null,
                  unit: null,
                })
              }
            >
              Сбросить фильтры
            </button>
          )}
        </div>
        {!valid && (
          <p
            id="wf-report-period-error"
            className="wf-report-error"
            role="alert"
          >
            {!from || !to
              ? "Укажите дату начала и дату окончания."
              : from > to
                ? "Дата окончания не может быть раньше даты начала."
                : "Укажите корректные даты периода."}
          </p>
        )}
      </section>

      {report && (
        <>
          <section
            className="wf-panel wf-report-summary"
            aria-labelledby="wf-report-summary-title"
          >
            <div className="wf-panel-head">
              <div>
                <h2 id="wf-report-summary-title">
                  {unit
                    ? "Итоги подразделения"
                    : "Итоги по всем подразделениям"}
                </h2>
                <p className="wf-subtle">
                  {unit && `${unit} · `}
                  {periodLabel} · {dateLabel}
                </p>
              </div>
            </div>
            <div className="wf-report-totals">
              {metrics.map((metric) => {
                const count = report.totals[metric].length;
                const content = (
                  <>
                    <span className="wf-report-stat-label">
                      {totalLabels[metric]}
                    </span>
                    <strong>{count}</strong>
                  </>
                );
                return count ? (
                  <button
                    key={metric}
                    id={triggerId(metric)}
                    type="button"
                    className="wf-report-stat"
                    aria-haspopup="dialog"
                    aria-label={`${totalLabels[metric]}: ${count}. Расшифровка итога: ${unit || allUnits}`}
                    onClick={() => openDetails(metric)}
                  >
                    {content}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <div key={metric} className="wf-report-stat">
                    {content}
                  </div>
                );
              })}
            </div>
            <p className="wf-subtle wf-report-note">
              Период определяется по дате фактического завершения. В итогах
              совместное дело считается один раз. Объект считается один раз в
              рамках каждого аудита.
            </p>
          </section>
          <section
            className="wf-panel"
            aria-labelledby="wf-report-people-title"
          >
            <div className="wf-panel-head">
              <div>
                <h2 id="wf-report-people-title">По сотрудникам</h2>
                <p className="wf-subtle">
                  Число открывает перечень дел, имя сотрудника — его карточку.
                </p>
              </div>
            </div>
            {report.rows.length ? (
              <>
                {empty && (
                  <p className="wf-report-no-cases" role="status">
                    У выбранных сотрудников нет завершённых дел за этот период.
                  </p>
                )}
                <div
                  className="wf-table-wrap"
                  role="region"
                  aria-label="Показатели сотрудников"
                  tabIndex={0}
                >
                  <table className="wf-table wf-report-people">
                    <caption className="wf-report-caption">
                      Участие сотрудников: {periodLabel}, {dateLabel},{" "}
                      {unit || allUnits}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Сотрудник</th>
                        {metrics.map((metric) => (
                          <th key={metric} scope="col">
                            {metricLabels[metric]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map(({ auditor, values }) => (
                        <tr key={auditor.id}>
                          <th scope="row">
                            <Link
                              className="wf-link"
                              to={`/workforce/auditors/${encodeURIComponent(auditor.id)}`}
                              state={{
                                from: location.pathname + location.search,
                                fromLabel: "К отчёту об участии",
                              }}
                            >
                              {auditor.name}
                            </Link>
                            <span className="wf-subtle wf-report-person-unit">
                              {auditor.unit}
                            </span>
                          </th>
                          {metrics.map((metric) => (
                            <td key={metric}>
                              {values[metric].length ? (
                                <button
                                  id={triggerId(metric, auditor.id)}
                                  type="button"
                                  className="wf-report-number"
                                  aria-haspopup="dialog"
                                  aria-label={`${metricLabels[metric]}: ${values[metric].length}. ${auditor.name}`}
                                  onClick={() =>
                                    openDetails(metric, auditor.id)
                                  }
                                >
                                  {values[metric].length}
                                </button>
                              ) : (
                                <span className="wf-report-zero">0</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="wf-empty">
                В выбранном подразделении нет сотрудников.
              </p>
            )}
          </section>
        </>
      )}

      <Modal
        open={!!selectedItems}
        wide
        onClose={closeDetails}
        title={
          selectedMetric
            ? `Расшифровка: ${(detailRow ? metricLabels : totalLabels)[selectedMetric]}`
            : "Расшифровка"
        }
      >
        {selectedItems && (
          <>
            <div className="wf-report-detail-heading">
              <strong>{detailRow?.auditor.name ?? (unit || allUnits)}</strong>
              <span className="wf-subtle">
                {periodLabel} · {dateLabel}
              </span>
            </div>
            {selectedItems.length ? (
              <BreakdownList items={selectedItems} />
            ) : (
              <p className="wf-empty">
                Завершённых дел по этому показателю нет.
              </p>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
