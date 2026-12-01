import { useId, useMemo } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { moduleLabels, type ModuleId } from "./contracts";
import { buildExperienceMatrix } from "./educationMatrixModel";
import type { PersonnelAnalysis } from "./personnelAnalytics";
import "./experienceMatrix.css";

interface Props {
  result: PersonnelAnalysis;
  onDrill: (field: string, module: ModuleId, kind: string) => void;
}

const measures = [
  { key: "cases", label: "Мероприятия" },
  { key: "auditors", label: "Аудиторы" },
] as const;
type Measure = (typeof measures)[number]["key"];

export default function ExperienceMatrix({ result, onDrill }: Props) {
  const titleId = useId();
  const { columns, rows } = useMemo(
    () => buildExperienceMatrix(result),
    [result],
  );
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const measure: Measure =
    params.get("expMetric") === "auditors" ? "auditors" : "cases";
  const compactChoice = params.get("expType");
  const compactKey =
    columns.find((c) => c.key === compactChoice)?.key ?? columns[0]?.key;
  const metric = measure === "cases" ? "Мероприятий" : "Аудиторов";
  const hasResults = columns.length > 0;
  function choose(key: "expMetric" | "expType", value: string | null) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true, preventScrollReset: true, state: location.state },
    );
  }

  return (
    <section className="wf-panel wf-xm" aria-labelledby={titleId}>
      <div className="wf-panel-head wf-xm-heading">
        <div>
          <h2 id={titleId}>Образование и виды мероприятий</h2>
          <p>
            В каких видах мероприятий участвовали аудиторы каждого направления
            образования.
          </p>
        </div>
        {hasResults && (
          <div
            className="wf-pa-modes wf-xm-measures"
            role="group"
            aria-label="Что считать в матрице"
          >
            {measures.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={measure === key}
                onClick={() =>
                  choose("expMetric", key === "cases" ? null : key)
                }
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {!hasResults ? (
        <p className="wf-empty">
          {rows.length
            ? "За выбранный период нет завершённых мероприятий с участием этих сотрудников. Измените период или фильтры."
            : "В этой выборке нет сотрудников. Измените регион или направление образования."}
        </p>
      ) : (
        <>
          <p className="wf-xm-explainer" aria-live="polite">
            {measure === "cases"
              ? "В ячейке — число завершённых дел, где участвовал хотя бы один аудитор с таким образованием."
              : "В ячейке — число разных аудиторов с таким образованием, участвовавших хотя бы в одном завершённом деле этого вида."}{" "}
            Нажмите на число, чтобы открыть дела и состав групп.
          </p>
          {columns.length > 1 && (
            <label className="wf-xm-compact">
              Вид мероприятия в матрице
              <select
                value={compactKey}
                onChange={(e) => choose("expType", e.target.value)}
              >
                {columns.map((c) => (
                  <option key={c.key} value={c.key}>
                    {moduleLabels[c.module]} · {c.kind}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div
            className="wf-xm-scroll"
            tabIndex={0}
            role="region"
            aria-label="Сравнение по видам мероприятий"
          >
            <table className="wf-table wf-xm-table" aria-labelledby={titleId}>
              <thead>
                <tr>
                  <th scope="col">Направление образования</th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      data-current={c.key === compactKey}
                    >
                      <span className="wf-xm-module">
                        {moduleLabels[c.module]}
                      </span>
                      {c.kind}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ field, cells }) => (
                  <tr key={field}>
                    <th scope="row">{field}</th>
                    {columns.map((c, index) => {
                      const count = cells[index][measure];
                      return (
                        <td key={c.key} data-current={c.key === compactKey}>
                          {count > 0 ? (
                            <button
                              className="wf-xm-count"
                              type="button"
                              aria-label={`Открыть дела: ${field}, ${moduleLabels[c.module]}, ${c.kind}. ${metric}: ${count}`}
                              onClick={() => onDrill(field, c.module, c.kind)}
                            >
                              {count}
                            </button>
                          ) : (
                            <span className="wf-xm-zero">0</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="wf-xm-note">
            Дело с участниками разных направлений входит в несколько строк.
            Аудитор с двумя направлениями также входит в обе строки. Поэтому
            сумма строк может быть больше общего итога. Участие в деле само по
            себе не оценивает квалификацию.
          </p>
        </>
      )}
    </section>
  );
}
