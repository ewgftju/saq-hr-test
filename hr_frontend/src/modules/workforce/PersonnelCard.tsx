import { GraduationCap } from "lucide-react";
import { formatDay } from "./domain";
import type { PersonnelSnapshot } from "./contracts";
import "./personnelCard.css";

export default function PersonnelCard({
  auditorId,
  personnel,
  demo,
}: {
  auditorId: string;
  personnel?: PersonnelSnapshot;
  demo: boolean;
}) {
  const profile = personnel?.profiles.find(
    (item) => item.auditorId === auditorId,
  );
  return (
    <section
      className="wf-panel wf-personnel-card"
      aria-labelledby="pa-profile-heading"
    >
      <div className="wf-panel-head">
        <h2 id="pa-profile-heading">
          <GraduationCap size={18} aria-hidden="true" /> Кадровые сведения
        </h2>
        {personnel && (
          <span className="wf-subtle">
            {demo ? "Е-кадры (демо)" : "Кадровый срез"} ·{" "}
            <time dateTime={personnel.asOf}>{formatDay(personnel.asOf)}</time>
          </span>
        )}
      </div>
      {profile ? (
        <dl className="wf-facts wf-pa-profile-facts">
          <div>
            <dt>Регион службы</dt>
            <dd>{profile.region || "Регион не указан"}</dd>
          </div>
          <div>
            <dt>Образование</dt>
            <dd>
              {profile.education?.length ? (
                <ul>
                  {profile.education.map((e) => (
                    <li key={JSON.stringify([e.field, e.specialty, e.level])}>
                      <strong>{e.field}</strong>
                      {(e.specialty || e.level) && (
                        <span>
                          {[e.specialty, e.level].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                "Сведения об образовании не переданы."
              )}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="wf-pa-profile-missing">
          {personnel
            ? "В кадровом срезе нет сведений по этому сотруднику."
            : "Кадровый срез не предоставлен."}
        </p>
      )}
    </section>
  );
}
