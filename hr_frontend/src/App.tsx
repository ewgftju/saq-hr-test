import { Component, Suspense, lazy, type ReactNode } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { WorkforceProvider } from "./modules/workforce/context";
import WorkforceShell from "./modules/workforce/WorkforceShell";
import { WorkforceAppearance } from "./modules/workforce/appearance";
import Registry from "./modules/workforce/Registry";
import "./modules/workforce/workforce.css";

const AuditorCard = lazy(() => import("./modules/workforce/AuditorCard"));
const Selection = lazy(() => import("./modules/workforce/Selection"));
const Reports = lazy(() => import("./modules/workforce/Reports"));
const PersonnelAnalytics = lazy(
  () => import("./modules/workforce/PersonnelAnalyticsPage"),
);
const CaseCard = lazy(() => import("./modules/workforce/CaseCard"));
// Vite removes the legacy import and its asset graph entirely in the default build.
const LearningApp =
  import.meta.env.VITE_ENABLE_LEARNING === "true"
    ? lazy(() => import("./LearningApp"))
    : null;

function Pending() {
  return (
    <p role="status" className="wf-empty">
      Открываем раздел…
    </p>
  );
}

class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="wf-panel wf-empty" role="alert">
        <h2>Не удалось открыть страницу</h2>
        <p>Перейдите в реестр или обновите страницу.</p>
        <Link to="/workforce" className="wf-link">
          Реестр аудиторов
        </Link>
      </section>
    );
  }
}

function Workspace() {
  const { pathname } = useLocation();
  return (
    <WorkforceProvider>
      <WorkforceShell learningEnabled={Boolean(LearningApp)}>
        <PageBoundary key={pathname}>
          <Suspense fallback={<Pending />}>
            <Routes>
              <Route path="/workforce" element={<Registry />} />
              <Route path="/workforce/selection" element={<Selection />} />
              <Route path="/workforce/reports" element={<Reports />} />
              <Route
                path="/workforce/analytics"
                element={<PersonnelAnalytics />}
              />
              <Route path="/workforce/auditors/:id" element={<AuditorCard />} />
              <Route path="/workforce/cases/:id" element={<CaseCard />} />
              <Route
                path="/workforce/*"
                element={
                  <section className="wf-panel wf-empty">
                    <h2>Раздел не найден</h2>
                    <Link className="wf-link" to="/workforce">
                      Вернуться в реестр
                    </Link>
                  </section>
                }
              />
              <Route path="*" element={<Navigate replace to="/workforce" />} />
            </Routes>
          </Suspense>
        </PageBoundary>
      </WorkforceShell>
    </WorkforceProvider>
  );
}

export default function App() {
  if (LearningApp && /^\/learning(?:\/|$)/.test(window.location.pathname)) {
    return (
      <Suspense fallback={<Pending />}>
        <LearningApp basename="/learning" />
      </Suspense>
    );
  }
  return (
    <BrowserRouter>
      <WorkforceAppearance>
        <Workspace />
      </WorkforceAppearance>
    </BrowserRouter>
  );
}
