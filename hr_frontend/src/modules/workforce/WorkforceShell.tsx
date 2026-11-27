import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  CalendarRange,
  ChartColumn,
  ContactRound,
  ChevronLeft,
  ChevronRight,
  House,
  Menu,
  Users,
  X,
} from "lucide-react";
import saqMark from "../../assets/saq-mark.svg";
import { formatDay } from "./domain";
import { useWorkforce } from "./context";

const menu = [
  { to: "/workforce", label: "Занятость аудиторов", Icon: Users },
  {
    to: "/workforce/selection",
    label: "Подбор на период",
    Icon: CalendarRange,
  },
  { to: "/workforce/reports", label: "Отчёт об участии", Icon: ChartColumn },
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
      return localStorage.getItem("saq.sidebar.expanded.v1") !== "false";
    } catch {
      return true;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = title + " · Кадры SAQ";
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [title, pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement;
    sidebar.current
      ?.querySelector<HTMLElement>("button.wf-mobile-close")
      ?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileButton.current?.focus();
      }
      if (event.key !== "Tab") return;
      const items = Array.from(
        sidebar.current?.querySelectorAll<HTMLElement>(
          "a[href],button:not(:disabled)",
        ) ?? [],
      ).filter((el) => el.getClientRects().length);
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      }
      if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [mobileOpen]);
  function toggle() {
    setExpanded(!expanded);
    try {
      localStorage.setItem("saq.sidebar.expanded.v1", String(!expanded));
    } catch {
      /* This preference is optional. */
    }
  }
  const current = (to: string) =>
    to === "/workforce"
      ? !["/workforce/selection", "/workforce/reports"].includes(pathname)
      : pathname === to;
  return (
    <div
      className={
        "wf-shell" +
        (expanded ? "" : " wf-rail") +
        (mobileOpen ? " wf-drawer-open" : "")
      }
    >
      <a className="wf-skip" href="#wf-main">
        Перейти к содержимому
      </a>
      {mobileOpen && (
        <button
          className="wf-backdrop"
          type="button"
          aria-label="Закрыть навигацию"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className="wf-sidebar"
        id="wf-nav"
        ref={sidebar}
        aria-label="Меню модуля"
      >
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
          <button
            type="button"
            className="wf-mobile-close"
            aria-label="Закрыть меню"
            onClick={() => setMobileOpen(false)}
          >
            <X />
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
              onClick={() => setMobileOpen(false)}
            >
              <strong aria-hidden="true">
                <ContactRound size={19} />
              </strong>
              <span>Кадры</span>
            </Link>
            <div className="wf-nav-items">
              {menu.map(({ to, label, Icon }) => (
                <Link
                  key={to}
                  to={to}
                  aria-label={label}
                  title={label}
                  aria-current={current(to) ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon aria-hidden="true" size={20} />
                  <span>{label}</span>
                </Link>
              ))}
              {learningEnabled && (
                <a href="/learning/" aria-label="Обучение" title="Обучение">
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
        <button
          ref={mobileButton}
          type="button"
          className="wf-mobile-menu"
          aria-expanded={mobileOpen}
          aria-controls="wf-nav"
          aria-label="Открыть меню"
          onClick={() => setMobileOpen(true)}
        >
          <Menu />
        </button>
        <div className="wf-top-title">
          <span>Smart Audit Qazaqstan</span>
          <strong>Кадры</strong>
          <small>Участие сотрудников в мероприятиях</small>
        </div>
        <div className="wf-account">
          <span className="wf-lang">RU</span>
          <div>
            <strong>Кадровая служба</strong>
            <small>Рабочее место</small>
          </div>
          <b aria-hidden="true">КС</b>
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
