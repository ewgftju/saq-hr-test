import { useSearchParams } from "react-router-dom";
import { CalendarRange, GraduationCap, UsersRound } from "lucide-react";
import type { WorkforceData } from "./contracts";
import type { PersonnelAnalysis, PersonnelFilters } from "./personnelAnalytics";
import ExperienceMatrix from "./ExperienceMatrix.tsx";
import ExperiencePeople from "./ExperiencePeople.tsx";
import ExperienceQuarters from "./ExperienceQuarters.tsx";
import "./experienceWorkspace.css";

const lenses = [
  { key: "matrix", label: "Образование и виды", Icon: GraduationCap },
  { key: "people", label: "По сотрудникам", Icon: UsersRound },
  { key: "quarters", label: "По кварталам", Icon: CalendarRange },
] as const;

export default function ExperienceWorkspace({
  result,
  data,
  filters,
  returnTo,
  onDrill,
}: {
  result: PersonnelAnalysis;
  data: WorkforceData;
  filters: PersonnelFilters;
  returnTo: string;
  onDrill: (selection: Record<string, string>) => void;
}) {
  const [params, setParams] = useSearchParams();
  const lens =
    lenses.find(({ key }) => key === params.get("lens"))?.key ?? "matrix";
  return (
    <section aria-label="Анализ опыта">
      <div
        role="group"
        aria-label="Разрез анализа опыта"
        className="wf-pa-views wf-exp-lenses"
      >
        {lenses.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === lens}
            onClick={() => {
              if (key === lens) return;
              const next = new URLSearchParams(params);
              if (key === "matrix") next.delete("lens");
              else next.set("lens", key);
              setParams(next, { preventScrollReset: true });
            }}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {lens === "matrix" && (
        <ExperienceMatrix
          result={result}
          onDrill={(field, module, kind) => onDrill({ field, module, kind })}
        />
      )}
      {lens === "people" && (
        <ExperiencePeople {...{ result, data, filters, returnTo }} />
      )}
      {lens === "quarters" && (
        <ExperienceQuarters
          cases={result.cases}
          range={filters.range}
          onDrill={({ from, to }) => onDrill({ from, to })}
        />
      )}
    </section>
  );
}
