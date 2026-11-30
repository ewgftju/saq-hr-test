import { useEffect, useState, type PropsWithChildren } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  CalendarRange,
  ChartColumn,
  ContactRound,
  ChevronLeft,
  ChevronRight,
  House,
  ChartNoAxesCombined,
  Users,
} from "lucide-react";
import saqMark from "../../assets/saq-mark.svg";
import { formatDay } from "./domain";
import { useWorkforce } from "./context";
import ProfileMenu from "./ProfileMenu";

const menu = [
  {
    to: "/workforce",
    label: "Занятость аудиторов",
    short: "Занятость",
    Icon: Users,
  },
  {
    to: "/workforce/analytics",
    label: "Кадровая аналитика",
    short: "Аналитика",
    Icon: ChartNoAxesCombined,
  },
  {
    to: "/workforce/selection",
    label: "Подбор на период",
    short: "Подбор",
    Icon: CalendarRange,
  },
  {
    to: "/workforce/reports",
    label: "Отчёт об участии",
    short: "Отчёт",
    Icon: ChartColumn,
  },
];
function titleFor(path: string) {
  if (path.startsWith("/workforce/auditors/")) return "Карточка аудитора";
  if (path.startsWith("/workforce/cases/")) return "Карточка дела";
  return menu.find((item) => item.to === path)?.label || menu[0].label;
}
export default function WorkforceShell({
  children,
  learningEnabled,
}: PropsWithChildren<{ learningEnabled: boolean }>) {
  const { pathname } = useLocation();
  const { asOf, demo } = useWorkforce();
  const title = titleFor(pathname);
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem("saq.sidebar.expanded.v1") === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.title = title + " · Кадры SAQ";
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [title, pathname]);
  function toggle() {
    setExpanded(!expanded);
    try {
      localStorage.setItem("saq.sidebar.expanded.v1", String(!expanded));
    } catch {
      /* This preference is optional. */
    }
  }
  const current = (to: string) =>
    pathname === to ||
    (to === "/workforce" && /^\/workforce\/(auditors|cases)\//.test(pathname));
  return (
    <div className={expanded ? "wf-shell" : "wf-shell wf-rail"}>
      <a className="wf-skip" href="#wf-main">
        Перейти к содержимому
      </a>
      <aside className="wf-sidebar" id="wf-nav" aria-label="Меню модуля">
        <div className="wf-brand-row">
          <a
            href="https://smartaudit.kz/"
            className="wf-brand"
            aria-label="Главная SAQ"
          >
            <img alt="" src={saqMark} />
            <span>
              <strong>SAQ</strong>
              <small>Система государственного аудита</small>
            </span>
          </a>
          <button
            type="button"
            className="wf-rail-toggle"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? "Свернуть меню" : "Развернуть меню"}
            title={expanded ? "Свернуть меню" : "Развернуть меню"}
          >
            {expanded ? <ChevronLeft /> : <ChevronRight />}
          </button>
        </div>
        <nav className="wf-nav" aria-label="Кадры">
          <p className="wf-caption">Модули системы</p>
          <div className="wf-nav-group">
            <Link
              className="wf-module"
              to="/workforce"
              aria-label="Кадры"
              title="Кадры"
            >
              <strong aria-hidden="true">
                <ContactRound size={19} />
              </strong>
              <span>Кадры</span>
            </Link>
            <div className="wf-nav-items">
              {menu.map(({ to, label, short, Icon }) => (
                <Link
                  key={to}
                  to={to}
                  aria-label={label}
                  title={label}
                  data-short={short}
                  aria-current={current(to) ? "page" : undefined}
                >
                  <Icon aria-hidden="true" size={20} />
                  <span>{label}</span>
                </Link>
              ))}
              {learningEnabled && (
                <a
                  href="/learning/"
                  aria-label="Обучение"
                  title="Обучение"
                  data-short="Обучение"
                >
                  <BookOpen size={20} />
                  <span>Обучение</span>
                </a>
              )}
            </div>
          </div>
        </nav>
        <div className="wf-side-foot">
          <a
            href="https://smartaudit.kz/"
            title="Главное меню SAQ"
            aria-label="Главное меню SAQ"
          >
            <House size={18} />
            <span>Главное меню SAQ</span>
          </a>
        </div>
      </aside>
      <header className="wf-topbar">
        <div className="wf-top-title">
          <span>Smart Audit Qazaqstan</span>
          <strong>Кадры</strong>
          <small>Участие сотрудников в мероприятиях</small>
        </div>
        <div className="wf-account">
          <span className="wf-lang">RU</span>
          <ProfileMenu />
        </div>
      </header>
      <main id="wf-main" tabIndex={-1} className="wf-content">
        <div className="wf-meta">
          <div className="wf-crumb">
            <Link to="/workforce">Кадры</Link>
            <ChevronRight size={13} />
            <span>{title}</span>
          </div>
          <span
            className="wf-source-label"
            title={
              demo
                ? "На стенде показаны вымышленные сотрудники и дела."
                : undefined
            }
          >
            {demo && (
              <>
                <i />
                Демонстрационные данные<span aria-hidden="true"> · </span>
              </>
            )}
            На {formatDay(asOf)}
          </span>
        </div>
        {children}
      </main>
    </div>
  );
}
