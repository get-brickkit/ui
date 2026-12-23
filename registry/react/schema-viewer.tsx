"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { ApiSchema } from "../core/api";
import { revealHidden } from "../core/format";
import { schemaRows, type SchemaRow } from "../core/schema-rows";
import { schemaClass } from "../core/schema-viewer-styles";
import { cx, panelHead } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";

export type SchemaViewerProps = {
  /** What to show. `readSchema` makes it from an OpenAPI document. Null when there is none. */
  schema: ApiSchema | null;
  /** What the value is, such as "Order". Left out, it is the name in the document. */
  title?: string | undefined;
  /** Shows a placeholder while the document loads. */
  loading?: boolean | undefined;
  /** Says why the document could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** More controls, at the right of the title. */
  actions?: ReactNode;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** The fields of a value: what each one has to be and what it is for. */
export function SchemaViewer({
  schema,
  title,
  loading = false,
  error,
  onRetry,
  actions,
  className,
}: SchemaViewerProps) {
  const [turned, setTurned] = useState<string[]>([]);
  const top = useRef<HTMLHeadingElement>(null);
  const retry = () => {
    onRetry?.();
    // The button goes away, and the focus would go with it.
    top.current?.focus({ preventScroll: true });
  };
  const heading = revealHidden(title ?? schema?.name ?? "") || "Schema";
  return (
    <section
      className={cx(schemaClass.root, className)}
      data-brick="schema-viewer"
      aria-label={heading}
    >
      <header className={panelHead.root}>
        <h2 ref={top} tabIndex={-1} className={panelHead.title}>
          {heading}
        </h2>
        {actions}
      </header>
      {error ? (
        <Notice
          alert
          title="Could not load the schema"
          text={error}
          action={onRetry ? <Button onClick={retry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : schema ? (
        <>
          {schema.description ? (
            <p className={schemaClass.about}>
              {revealHidden(schema.description)}
            </p>
          ) : null}
          <div className={schemaClass.rows} role="list">
            {schemaRows(schema, turned).map((row) => (
              <Row
                key={row.key}
                row={row}
                onTurn={() =>
                  setTurned(
                    turned.includes(row.key)
                      ? turned.filter((key) => key !== row.key)
                      : [...turned, row.key],
                  )
                }
              />
            ))}
          </div>
        </>
      ) : (
        <Notice
          title="No schema"
          text="The document does not describe this value."
        />
      )}
    </section>
  );
}

function Row({ row, onTurn }: { row: SchemaRow; onTurn: () => void }) {
  const { open } = row;
  const Arrow = open ? ChevronDown : ChevronRight;
  const names = (
    <>
      {row.alternative ? (
        <span className={schemaClass.type}>{row.alternative}</span>
      ) : null}
      {row.name === null ? null : (
        <span
          className={cx(schemaClass.name, row.deprecated && "line-through")}
        >
          {revealHidden(row.name)}
        </span>
      )}
      <span className={schemaClass.type}>{revealHidden(row.type)}</span>
      {row.required ? (
        <span className={schemaClass.required}>required</span>
      ) : null}
      {row.deprecated ? (
        <span className={schemaClass.type}>deprecated</span>
      ) : null}
    </>
  );
  return (
    <div
      role="listitem"
      className={schemaClass.row}
      style={schemaClass.inside(row.depth)}
    >
      {open === null ? (
        <div className={schemaClass.names}>{names}</div>
      ) : (
        <button
          type="button"
          className={schemaClass.fold}
          aria-expanded={open}
          onClick={onTurn}
        >
          <span className={schemaClass.names}>{names}</span>
          <Arrow aria-hidden="true" />
        </button>
      )}
      {row.description ? (
        <p className={schemaClass.about}>{revealHidden(row.description)}</p>
      ) : null}
      {row.facts.length > 0 ? (
        <p className={schemaClass.facts}>
          {revealHidden(row.facts.join(", "))}
        </p>
      ) : null}
    </div>
  );
}

const WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5"];

function Placeholder() {
  return (
    <div role="status">
      <span className="sr-only">Loading the schema</span>
      {WIDTHS.map((width, index) => (
        <div key={index} className="flex h-12 items-center">
          <span className={cx(schemaClass.loading, width)} />
        </div>
      ))}
    </div>
  );
}
