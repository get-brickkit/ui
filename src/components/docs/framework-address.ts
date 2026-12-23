import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { framework } from "@/lib/choice";
import type { Framework } from "@/lib/docs-types";

/** Changes the version that the docs show, in the address too. */
export function useSetFramework() {
  const navigate = useNavigate();
  return useCallback(
    (value: Framework) => {
      framework.set(value);
      void navigate({
        to: ".",
        search: (was) => ({ ...was, framework: value }),
        // The same place on the same page, also when a heading is in the address.
        hash: true,
        replace: true,
        resetScroll: false,
        hashScrollIntoView: false,
      });
    },
    [navigate],
  );
}

/** For each new address: takes the version it has, or gives it the one there is. */
export function useFrameworkAddress() {
  const setFramework = useSetFramework();
  const { href, pathname, search } = useLocation();
  const given = (search as { framework?: Framework }).framework;
  useEffect(() => {
    // On the way out of these pages, the new address is there before they go.
    if (!/^\/(docs|kits)(\/|$)/.test(pathname)) return;
    const value = given ?? framework.get();
    if (value === (given ?? "react")) framework.set(value);
    else setFramework(value);
  }, [href, pathname, given, setFramework]);
}
