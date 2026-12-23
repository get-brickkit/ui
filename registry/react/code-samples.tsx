"use client";

import { useMemo, useState } from "react";
import type { ApiOperation } from "../core/api";
import type { ApiCall } from "../core/api-draft";
import {
  languagesOf,
  sampleText,
  sampleTokens,
  tokenRuns,
  type SampleLanguage,
} from "../core/api-samples";
import { barClass, markedClass, TOKEN } from "../core/api-styles";
import { sampleClass } from "../core/code-samples-styles";
import { revealHidden } from "../core/format";
import { cx } from "../core/styles";
import { Select } from "./choice";
import { CopyButton } from "./text-block";

export type CodeSamplesProps = {
  /** The endpoint that is called. */
  operation: ApiOperation;
  /** The values of the request. `readDraft` makes them from what is in the form. */
  call: ApiCall;
  /** The address of the API, in place of the one in the document. */
  server?: string | undefined;
  /** The language that shows first. Left out, it is the first in the list. */
  defaultLanguage?: SampleLanguage | undefined;
  /** The languages to choose from, in this order. Left out, it is all ten. */
  languages?: readonly SampleLanguage[] | undefined;
  /** The field that is marked here, in the form and in the answer, such as `items.sku`. */
  marked?: string | null | undefined;
  /** Runs when somebody points at a field, and with null when they leave it. */
  onMark?: ((field: string | null) => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** The code that makes a request, in ten languages. */
export function CodeSamples({
  operation,
  call,
  server,
  defaultLanguage,
  languages,
  marked = null,
  onMark,
  className,
}: CodeSamplesProps) {
  const [picked, setPicked] = useState(defaultLanguage);
  const options = useMemo(() => languagesOf(languages), [languages]);
  const { value: language } =
    options.find(({ value }) => value === picked) ?? options[0]!;
  const tokens = sampleTokens(language, operation, call, server);
  return (
    <section
      className={cx(sampleClass.root, className)}
      data-brick="code-samples"
      aria-label="Code"
    >
      <header className={barClass}>
        <span className={sampleClass.language}>
          <Select
            label="Language"
            search="Find a language"
            value={language}
            onValueChange={setPicked}
            options={options}
          />
        </span>
        <CopyButton word text={sampleText(tokens)} label="Copy the code" />
      </header>
      <pre
        // A box that scrolls has to be reachable with the keyboard.
        tabIndex={0}
        role="group"
        aria-label={revealHidden(`${operation.method} request`)}
        className={sampleClass.code}
      >
        {tokenRuns(tokens).map((run, index) => {
          const text = run.tokens.map((token, place) => (
            <span key={place} className={token.kind && TOKEN[token.kind]}>
              {revealHidden(token.text)}
            </span>
          ));
          return run.mark === null ? (
            <span key={index}>{text}</span>
          ) : (
            <span
              key={index}
              className={markedClass}
              data-marked={run.mark === marked || undefined}
              onPointerEnter={() => onMark?.(run.mark)}
              onPointerLeave={() => onMark?.(null)}
            >
              {text}
            </span>
          );
        })}
      </pre>
    </section>
  );
}
