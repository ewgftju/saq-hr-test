import { useEffect, useRef } from "react";
import { ChevronDown, House, Moon, Sun } from "lucide-react";
import { useAppearance } from "./appearance";

export default function ProfileMenu() {
  const { theme, choose } = useAppearance();
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const element = disclosure.current;
      if (
        element?.open &&
        event.target instanceof Node &&
        !element.contains(event.target)
      ) {
        element.open = false;
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  return (
    <details
      className="wf-profile"
      ref={disclosure}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          event.currentTarget.open = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label="Меню профиля кадровой службы">
        <span className="wf-profile-text">
          <strong>Кадровая служба</strong>
          <small>Рабочее место</small>
        </span>
        <b aria-hidden="true">КС</b>
        <ChevronDown
          className="wf-profile-chevron"
          size={14}
          aria-hidden="true"
        />
      </summary>
      <div className="wf-profile-popover">
        <fieldset>
          <legend>Оформление</legend>
          <div>
            <button
              type="button"
              aria-pressed={theme === "light"}
              onClick={() => choose("light")}
            >
              <Sun size={16} />
              Светлая
            </button>
            <button
              type="button"
              aria-pressed={theme === "dark"}
              onClick={() => choose("dark")}
            >
              <Moon size={16} />
              Тёмная
            </button>
          </div>
        </fieldset>
        <a href="https://smartaudit.kz/">
          <House size={16} />
          Главное меню SAQ
        </a>
      </div>
    </details>
  );
}
