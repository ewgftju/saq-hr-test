import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { DateRange } from "./contracts";
import { formatDay } from "./domain";
import type { CaseTeam } from "./personnelAnalytics";
import { quartersInRange } from "./quarterSummary";

export default function ExperienceQuarters({
  cases,
  range,
  onDrill,
}: {
  cases: CaseTeam[];
  range: DateRange;
  onDrill: (range: DateRange) => void;
}) {
  const [params, setParams] = useSearchParams();
  const first = Number(range.from.slice(0, 4));
  const last = Number(range.to.slice(0, 4));
  const input = params.get("chartYear");
  const year =
    input &&
    /^\d{4}$/.test(input) &&
    Number(input) >= first &&
    Number(input) <= last
      ? Number(input)
      : last;
  const quarters = useMemo(
    () => quartersInRange(cases, range, year),
    [cases, range, year],
  );
  const maxEvents = Math.max(1, ...quarters.map((q) => q.events));
  // Wide historical filters do not create thousands of empty years in the selector.
  const years = useMemo(() => {
    if (last - first < 100)
      return Array.from({ length: last - first + 1 }, (_, i) => last - i);
    const values = new Set([first, last, year]);
    for (const { record } of cases)
      if (record.closedOn) values.add(Number(record.closedOn.slice(0, 4)));
    return [...values].sort((a, b) => b - a);
  }, [cases, first, last, year]);
  return (
    <section
      aria-labelledby="experience-quarters-heading"
      className="wf-panel wf-exp-quarter-panel"
    >
      <header className="wf-panel-head wf-exp-quarter-head">
        <div>
          <h2 id="experience-quarters-heading">
            Завершённые мероприятия по кварталам
          </h2>
          <p>
            Сколько дел завершено и сколько аудиторов в них участвовало.
            Выберите квартал, чтобы открыть его дела.
          </p>
        </div>
        {first !== last && (
          <label className="wf-exp-year">
            Год на диаграмме
            <select
              value={year}
              onChange={(e) => {
                const next = new URLSearchParams(params);
                next.set("chartYear", e.target.value.padStart(4, "0"));
                setParams(next, { replace: true, preventScrollReset: true });
              }}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {quarters.every((q) => q.events === 0) && (
        <p className="wf-exp-quarter-empty" role="status">
          За выбранную часть {year} года в этом срезе нет завершённых
          мероприятий.
        </p>
      )}
      <table
        className="wf-table wf-exp-quarter-table"
        aria-label={"Завершения по кварталам за " + year + " год"}
      >
        <thead>
          <tr>
            <th scope="col">Квартал {year} года</th>
            <th scope="col">Завершено дел</th>
            <th scope="col">Аудиторов</th>
            <th scope="col">Участий</th>
          </tr>
        </thead>
        <tbody>
          {quarters.map((q) => (
            <tr key={q.label}>
              <th scope="row">
                {q.events ? (
                  <button
                    type="button"
                    className="wf-link wf-exp-period-link"
                    aria-label={"Показать дела: " + q.label + " " + year}
                    onClick={() => onDrill({ from: q.from, to: q.to })}
                  >
                    {q.label}
                  </button>
                ) : (
                  <span>{q.label}</span>
                )}
                <small>
                  {formatDay(q.from)} – {formatDay(q.to)}
                  {q.partial && " · часть квартала"}
                </small>
              </th>
              <td>
                <span className="wf-exp-cell-label" aria-hidden="true">
                  Завершено дел
                </span>
                <span className="wf-exp-volume">
                  <strong>{q.events}</strong>
                  <span className="wf-exp-volume-track" aria-hidden="true">
                    <i style={{ width: (q.events / maxEvents) * 100 + "%" }} />
                  </span>
                </span>
              </td>
              <td>
                <span className="wf-exp-cell-label" aria-hidden="true">
                  Аудиторов
                </span>
                {q.people}
              </td>
              <td>
                <span className="wf-exp-cell-label" aria-hidden="true">
                  Участий
                </span>
                {q.participations}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wf-exp-quarter-foot">
        Дата квартала определяется по фактическому закрытию дела. Один человек в
        двух делах квартала — один аудитор и два участия.
      </p>
    </section>
  );
}
