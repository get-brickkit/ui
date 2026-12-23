"use client";

import { useState } from "react";
import type { ApiSchema } from "../core/api";
import {
  namedTypes,
  TYPE_KINDS,
  typeName,
  typesText,
  type NamedSchema,
  type TypeKind,
} from "../core/api-types";
import { copyTypeClass } from "../core/copy-type-styles";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Select } from "./choice";
import { COPY_WORD, useCopy } from "./text-block";

export type CopyTypeProps = {
  /** What to copy. `readSchema` makes one, and `inputTypes` and `outputTypes` make named ones from an endpoint. Nothing is drawn for null or an empty list. */
  schema: ApiSchema | readonly NamedSchema[] | null;
  /** What to call the type. Left out, it is the name in the document. */
  name?: string | undefined;
  /** The kind that is chosen, when you hold it yourself. */
  kind?: TypeKind | undefined;
  /** Runs when somebody chooses a kind. */
  onKindChange?: ((kind: TypeKind) => void) | undefined;
  /** The kind that is chosen at first. */
  defaultKind?: TypeKind | undefined;
  /** Classes for the outer box. */
  className?: string | undefined;
};

/** Copies the type of a value, for TypeScript alone or for a library. */
export function CopyType({
  schema,
  name,
  kind,
  onKindChange,
  defaultKind = "typescript",
  className,
}: CopyTypeProps) {
  const [picked, setPicked] = useState(defaultKind);
  const { result, copy, says } = useCopy();
  const types = namedTypes(schema, name);
  if (types.length === 0) return null;
  const chosen = kind ?? picked;
  const choose = (next: TypeKind) => {
    setPicked(next);
    onKindChange?.(next);
    copy(typesText(types, next));
  };
  const names = types.map((each) => typeName(each.name)).join(" and ");
  return (
    <span className={cx(copyTypeClass.root, className)} data-brick="copy-type">
      <span className={copyTypeClass.kind}>
        <Select
          quiet
          label={`Kind of type for ${names}`}
          value={chosen}
          onValueChange={choose}
          options={TYPE_KINDS}
        />
      </span>
      <Button
        variant="ghost"
        size="text"
        className={copyTypeClass.copy}
        aria-label={`Copy type ${names}`}
        onClick={() => copy(typesText(types, chosen))}
      >
        {result === null ? "Copy type" : COPY_WORD[result]}
      </Button>
      {says}
    </span>
  );
}
