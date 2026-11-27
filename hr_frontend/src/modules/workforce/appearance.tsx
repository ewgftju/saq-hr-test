import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import "./appearance.css";
import "@fontsource/montserrat/cyrillic-600.css";
import "@fontsource/montserrat/cyrillic-ext-600.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/inter/cyrillic-ext-400.css";
import "@fontsource/inter/cyrillic-ext-500.css";
import "@fontsource/inter/cyrillic-ext-600.css";
import "@fontsource/inter/cyrillic-ext-700.css";

type Theme = "light" | "dark";
const preference = "saq.workforce.theme.v1";
const Appearance = createContext<{
  theme: Theme;
  choose: (value: Theme) => void;
} | null>(null);

export function WorkforceAppearance({ children }: PropsWithChildren) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem(preference) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  function choose(value: Theme) {
    setTheme(value);
    try {
      localStorage.setItem(preference, value);
    } catch {
      // The selected theme still works when browser storage is unavailable.
    }
  }

  return (
    <Appearance.Provider value={{ theme, choose }}>
      <div className="wf-appearance" data-theme={theme}>
        {children}
      </div>
    </Appearance.Provider>
  );
}

export function useAppearance() {
  const value = useContext(Appearance);
  if (!value) throw new Error("Тема не задана для рабочего места.");
  return value;
}
