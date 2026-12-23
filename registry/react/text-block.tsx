"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  clipText,
  formatCount,
  formatJson,
  PREVIEW_CHARS,
  revealHidden,
  type JsonValue,
} from "../core/format";
import { cx, textBlockClass } from "../core/styles";
import { argumentRows } from "../core/arguments";
import { Button } from "./button";

/** So nothing moves when it says that it is done. */
const copyWidth = (word: boolean | string) =>
  typeof word === "string" ? "min-w-24" : word ? "min-w-12" : "";
export const COPY_WORD = { idle: "Copy", copied: "Copied", failed: "Failed" };

/** Copies a text, and says for a moment whether it could. */
export function useCopy() {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = (text: string) => {
    const done = (next: "copied" | "failed") => {
      setResult(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setResult(null), 1500);
    };
    // Missing on pages served over plain http.
    if (!navigator.clipboard) return done("failed");
    navigator.clipboard.writeText(text).then(
      () => done("copied"),
      () => done("failed"),
    );
  };
  const says = (
    <span role="status" className="sr-only">
      {result === "copied" ? "Copied" : null}
      {result === "failed" ? "Could not copy" : null}
    </span>
  );
  return { result, copy, says };
}

export function CopyButton({
  text,
  label,
  word = false,
}: {
  text: string;
  label: string;
  /** Says "Copy" in place of the icon, or these words. */
  word?: boolean | string;
}) {
  const { result, copy, says } = useCopy();

  return (
    <>
      <Button
        variant="ghost"
        size={word ? "text" : "icon"}
        className={copyWidth(word)}
        // Words of your own are its name.
        aria-label={typeof word === "string" ? undefined : label}
        onClick={() => copy(text)}
      >
        {word ? (
          result === null && typeof word === "string" ? (
            word
          ) : (
            COPY_WORD[result ?? "idle"]
          )
        ) : result === "copied" ? (
          <Check aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
      </Button>
      {says}
    </>
  );
}

/**
 * Plain text in a box that scrolls. A long text is put in the page piece by
 * piece, because the browser lays out all of it at once. Copy takes all of it.
 */
export function TextBlock({
  title,
  text,
  tone = "plain",
  streaming = false,
  bare = false,
}: {
  title: string;
  text: string;
  tone?: "plain" | "error";
  /** Shows a caret after the text and hides the copy button. */
  streaming?: boolean;
  /** Leaves out the title row. The title still names the box. */
  bare?: boolean;
}) {
  const [limit, setLimit] = useState(PREVIEW_CHARS);
  const shown = clipText(text, limit);
  return (
    <div className={textBlockClass.root}>
      {bare ? null : (
        <div className={textBlockClass.header}>
          <span className={textBlockClass.title}>{title}</span>
          {streaming ? null : (
            <CopyButton text={text} label={`Copy ${title.toLowerCase()}`} />
          )}
        </div>
      )}
      <pre
        // A box that scrolls has to be reachable with the keyboard.
        tabIndex={0}
        role="group"
        aria-label={revealHidden(title)}
        className={cx(
          textBlockClass.body,
          tone === "error" && textBlockClass.error,
        )}
      >
        {revealHidden(shown.text) || (streaming ? null : "Empty")}
        {streaming ? (
          <span aria-hidden="true" className={textBlockClass.caret} />
        ) : null}
      </pre>
      {shown.hidden > 0 ? (
        <div className={textBlockClass.more}>
          <span>{formatCount(shown.hidden)} more characters</span>
          <Button onClick={() => setLimit(limit + PREVIEW_CHARS * 5)}>
            Show more
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The arguments of a call, or other named values, one per row. `partial` is the JSON text while the
 * model is still writing it.
 */
export function ArgumentList({
  title = "Arguments",
  value,
  partial,
  className,
}: {
  title?: string | undefined;
  value?: JsonValue | undefined;
  partial?: string | undefined;
  /** For the rows, to limit how tall they get. */
  className?: string | undefined;
}) {
  const streaming = partial !== undefined;
  const rows = argumentRows(value, partial);
  if (rows === null) {
    return (
      <TextBlock
        title={title}
        text={streaming ? partial : formatJson(value ?? null)}
        streaming={streaming}
      />
    );
  }
  return (
    <div>
      <div className={textBlockClass.header}>
        <span className={textBlockClass.title}>{title}</span>
        {streaming ? null : (
          <CopyButton
            text={formatJson(value ?? null)}
            label={`Copy ${title.toLowerCase()}`}
          />
        )}
      </div>
      {rows.length === 0 ? (
        <p className={textBlockClass.empty}>
          {streaming
            ? "Waiting for the first argument"
            : `No ${title.toLowerCase()}`}
        </p>
      ) : (
        <dl
          className={cx(textBlockClass.list, className)}
          // It may scroll, and then the keyboard has to reach it.
          tabIndex={className ? 0 : undefined}
          aria-label={title}
        >
          {rows.map((row) => (
            <div
              key={row.name}
              className={row.wide ? textBlockClass.wideRow : textBlockClass.row}
            >
              <dt className={textBlockClass.key}>{revealHidden(row.name)}</dt>
              <dd className={textBlockClass.value}>
                {row.long ? (
                  <TextBlock
                    bare
                    title={row.name}
                    text={row.text}
                    streaming={row.streaming}
                  />
                ) : (
                  <>
                    {revealHidden(row.text)}
                    {row.streaming ? (
                      <span
                        aria-hidden="true"
                        className={textBlockClass.caret}
                      />
                    ) : null}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
