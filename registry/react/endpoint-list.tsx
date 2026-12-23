"use client";

import { useEffect, useRef, useState } from "react";
import type { ApiGroup } from "../core/api";
import { methodClass } from "../core/api-styles";
import { findEndpoints, markFound, walkEndpoints } from "../core/endpoint-list";
import { endpointClass } from "../core/endpoint-list-styles";
import { formatCount, revealHidden } from "../core/format";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Kbd } from "./kbd";
import { Notice } from "./notice";

export type EndpointListProps = {
  /** The endpoints in their groups. `readEndpoints` makes them from an OpenAPI document. */
  groups: readonly ApiGroup[];
  /** The id of the endpoint that is open. */
  selectedId?: string | null | undefined;
  /** Runs when somebody opens an endpoint. */
  onSelect: (id: string) => void;
  /** Shows a placeholder while the document loads. */
  loading?: boolean | undefined;
  /** Says why the document could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** The endpoints of an API, with a search. */
export function EndpointList({
  groups,
  selectedId = null,
  onSelect,
  loading = false,
  error,
  onRetry,
  className,
}: EndpointListProps) {
  const [query, setQuery] = useState("");
  const root = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => walkEndpoints(root.current!), []);
  useEffect(() => {
    const input = search.current!;
    return onShortcut(input, "find", () => {
      input.focus();
      input.select();
    });
  }, []);
  const retry = () => {
    onRetry?.();
    // The button goes away, and the focus would go with it.
    search.current?.focus({ preventScroll: true });
  };
  const found = findEndpoints(groups, query);
  return (
    <section
      ref={root}
      className={cx(endpointClass.root, className)}
      data-brick="endpoint-list"
      aria-label="Endpoints"
    >
      <div className={endpointClass.find}>
        <input
          ref={search}
          type="search"
          className={cx("peer", endpointClass.search)}
          placeholder="Find an endpoint"
          aria-label="Find an endpoint"
          aria-keyshortcuts={SHORTCUTS.find.aria}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Kbd name="/" silent className={endpointClass.key} />
      </div>
      <div className={endpointClass.list}>
        {error ? (
          <Notice
            alert
            title="Could not load the endpoints"
            text={error}
            action={onRetry ? <Button onClick={retry}>Try again</Button> : null}
          />
        ) : loading ? (
          <Placeholder />
        ) : groups.length === 0 ? (
          <Notice
            title="No endpoints yet"
            text="This API does not describe any."
          />
        ) : found.length === 0 ? (
          <Notice title="No endpoint matches" />
        ) : (
          found.map((group) => (
            <div key={group.title}>
              <h2 className={endpointClass.group}>
                <span>{revealHidden(group.title) || "Other"}</span>
                <span>{formatCount(group.endpoints.length)}</span>
              </h2>
              {group.endpoints.map((endpoint) => (
                <button
                  key={endpoint.id}
                  type="button"
                  data-endpoint=""
                  className={endpointClass.endpoint}
                  title={revealHidden(endpoint.title)}
                  aria-current={endpoint.id === selectedId || undefined}
                  onClick={() => onSelect(endpoint.id)}
                >
                  <span className={methodClass(endpoint.method)}>
                    {revealHidden(endpoint.method)}
                  </span>
                  <span className={endpointClass.path}>
                    <span
                      className={endpoint.deprecated ? endpointClass.old : ""}
                    >
                      <Found text={endpoint.path} query={query} />
                    </span>
                    {endpoint.deprecated ? (
                      <span className="sr-only"> (deprecated)</span>
                    ) : null}
                    {query.trim() && endpoint.title !== endpoint.path ? (
                      <span className={endpointClass.title}>
                        {"  "}
                        <Found text={endpoint.title} query={query} />
                      </span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function Found({ text, query }: { text: string; query: string }) {
  return markFound(revealHidden(text), query).map((piece, index) =>
    piece.found ? (
      <mark key={index} className={endpointClass.found}>
        {piece.text}
      </mark>
    ) : (
      piece.text
    ),
  );
}

const WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5", "w-1/2"];

function Placeholder() {
  return (
    <div role="status" className="pt-4">
      <span className="sr-only">Loading the endpoints</span>
      {WIDTHS.map((width, index) => (
        <div key={index} className="flex h-8 items-center px-5">
          <span className={cx(endpointClass.loading, width)} />
        </div>
      ))}
    </div>
  );
}
