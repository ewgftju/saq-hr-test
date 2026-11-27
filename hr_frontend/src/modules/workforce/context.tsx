import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import type { WorkforceData } from "./contracts";
import { today } from "./domain";
import { createDemo } from "./data";
import { parseSnapshot } from "./snapshot";

export interface WorkforceSource {
  data: WorkforceData;
  asOf: string;
  demo: boolean;
}
const Context = createContext<WorkforceSource | null>(null);
const snapshotPath = import.meta.env.VITE_WORKFORCE_SNAPSHOT_PATH?.trim();

function configuredUrl(path: string) {
  const url = new URL(path, window.location.origin);
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    url.origin !== window.location.origin ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error("Нужен внутренний адрес источника SAQ.");
  }
  return url.href;
}

export function WorkforceProvider({ children }: PropsWithChildren) {
  const [source, setSource] = useState<WorkforceSource | null>(() => {
    if (snapshotPath) return null;
    const asOf = today();
    return { asOf, data: createDemo(asOf), demo: true };
  });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!snapshotPath) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(configuredUrl(snapshotPath), {
          signal: controller.signal,
          credentials: "same-origin",
          cache: "no-store",
          mode: "same-origin",
          redirect: "error",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Источник недоступен");
        const value = parseSnapshot(await response.json());
        if (!controller.signal.aborted) setSource({ ...value, demo: false });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => controller.abort();
  }, [attempt]);

  if (!source)
    return (
      <main className="wf-source-state">
        <section
          className="wf-panel wf-empty"
          role={failed ? "alert" : "status"}
        >
          <strong>Кадры SAQ</strong>
          <h1>
            {failed
              ? "Не удалось получить кадровые сведения"
              : "Загружаем реестр аудиторов…"}
          </h1>
          {failed && (
            <>
              <p>
                Проверьте доступ к внутреннему источнику SAQ и повторите запрос.
              </p>
              <button
                className="wf-btn wf-primary"
                onClick={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
              >
                Повторить
              </button>
            </>
          )}
        </section>
      </main>
    );
  return <Context.Provider value={source}>{children}</Context.Provider>;
}

export function useWorkforce() {
  const source = useContext(Context);
  if (!source) throw new Error("Рабочее место кадровой службы недоступно.");
  return source;
}
