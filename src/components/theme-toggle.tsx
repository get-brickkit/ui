import { Moon, Sun } from "lucide-react";
import { Button } from "~registry/react/button";

/** Runs in the head, so the first paint already has the right colours. */
export const themeScript = `(()=>{let t;try{t=localStorage.getItem("theme")}catch{}
const d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;
document.documentElement.classList.toggle("dark",d)})()`;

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
