import { Moon, Sun } from "lucide-react";
import { Button } from "~registry/react/button";

/** Dark unless light was chosen. In the head, so the first paint is right. */
export const themeScript = `try{if(localStorage.getItem("theme")==="light")
document.documentElement.classList.remove("dark")}catch{}`;

export function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // Private windows can refuse storage. The page still changes.
    }
  };
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Switch between light and dark"
      onClick={toggle}
    >
      {/* Chosen by CSS, which knows the theme before React does. */}
      <Sun aria-hidden="true" className="dark:hidden" />
      <Moon aria-hidden="true" className="hidden dark:block" />
    </Button>
  );
}
