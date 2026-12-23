/*
 * The complete screen of the Requests guide, in React or in Effect, on one
 * request a second. `goTo` moves the time on:  ?screen&framework=effect
 */
import { Effect, Scope } from "effect";
import type { Component } from "effect/ui";
import { BrowserHost, type Html } from "effect/ui/html";
import { useSyncExternalStore, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { AT, LOGS, SPANS } from "../../examples/requests";
import type { ApiRequest } from "../../registry/core/requests";

const SECOND = 1000;
const ROUTES = ["/api/orders", "/api/cart", "/api/products", "/api/exports"];
const SERVICES = ["orders", "cart", "catalog", "reports"];
const requests = Array.from({ length: 6000 }, (_, index): ApiRequest => {
  const kind = index % ROUTES.length;
  const failed = (index * index) % 23 < 3;
  return {
    id: `req_${index}`,
    startedAt: AT + (index - 3000) * SECOND,
    durationMs: 5 + ((index * 37) % 400),
    method: index % 3 ? "GET" : "POST",
    route: ROUTES[kind]!,
    status: failed ? 500 : 200,
    service: SERVICES[kind]!,
    ...(failed ? { error: { message: `request ${index} failed` } } : {}),
  };
});

type Props = {
  now: number;
  requests: ApiRequest[];
  selectedId: string | null;
  trace: { spans: typeof SPANS; logs: typeof LOGS } | null;
};
const propsAt = (now: number, selectedId: string | null): Props => ({
  now,
  requests: requests.filter(({ startedAt }) => startedAt <= now),
  selectedId,
  trace: selectedId === null ? null : { spans: SPANS, logs: LOGS },
});

let props = propsAt(AT, null);
const listeners = new Set<() => void>();
const change = (next: Props) => {
  props = next;
  for (const each of listeners) each();
};
const select = (id: string) => change(propsAt(props.now, id));

// Typed where they are installed, by `scripts/check-install.ts`.
const screens = import.meta.glob("../../content/snippets/*/requests-screen.*", {
  import: "RequestsScreen",
});

export async function mountScreen(element: Element, framework: string) {
  window.goTo = (seconds) =>
    change(propsAt(AT + seconds * SECOND, props.selectedId));
  if (framework === "effect") {
    const Screen = (await screens[
      "../../content/snippets/effect/requests-screen.ts"
    ]!()) as Component.Component<
      string,
      Props,
      unknown,
      unknown,
      { id: string },
      never,
      Html.Elements
    >;
    const root = Effect.runSync(
      BrowserHost.mountEffect(Screen, Effect.succeed(props), element, {
        onEmit: ({ id }) => select(id),
      }).pipe(Scope.provide(Scope.makeUnsafe())),
    );
    listeners.add(() => root.setProps(props));
    return;
  }
  const Screen = (await screens[
    "../../content/snippets/react/requests-screen.tsx"
  ]!()) as ComponentType<Props & { onSelect: (id: string) => void }>;
  function Held() {
    const held = useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => props,
    );
    return <Screen {...held} onSelect={select} />;
  }
  createRoot(element).render(<Held />);
}
