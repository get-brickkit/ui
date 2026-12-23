"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ApiOperation } from "../core/api";
import {
  addToDraft,
  backToForm,
  editDraft,
  firstWrong,
  formSections,
  inputId,
  listOf,
  readDraft,
  removeFromDraft,
  writeByHand,
  type ApiCall,
  type DraftValue,
  type FormField,
  type RequestDraft,
} from "../core/api-draft";
import { methodClass } from "../core/api-styles";
import { revealHidden } from "../core/format";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { formClass } from "../core/request-form-styles";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Segmented } from "./choice";
import { KbdGroup } from "./kbd";

export type RequestFormProps = {
  /** The endpoint to call. `readOperation` makes it from an OpenAPI document. */
  operation: ApiOperation;
  /** What is typed so far, held by you. `startDraft` makes the first one. */
  draft: RequestDraft;
  /** Runs with the new draft on every change. */
  onDraftChange: (draft: RequestDraft) => void;
  /** Runs with the values of the request when nothing is wrong with them. The form sends nothing itself. */
  onSend: (call: ApiCall) => void;
  /** A request is on its way, so another one has to wait. */
  sending?: boolean | undefined;
  /** The field that is marked here, in the code and in the answer, such as `items.sku`. */
  marked?: string | null | undefined;
  /** Runs when somebody points at a field, and with null when they leave it. */
  onMark?: ((field: string | null) => void) | undefined;
  /** More controls, at the right of the method and the path. */
  actions?: ReactNode;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** A form for one endpoint, made from what its document says. */
export function RequestForm({
  operation,
  draft,
  onDraftChange,
  onSend,
  sending = false,
  marked = null,
  onMark,
  actions,
  className,
}: RequestFormProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  // Mistakes show from the first try to send on, and go as they are fixed.
  const [tried, setTried] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { errors } = readDraft(operation, draft);
  const sections = formSections(
    operation,
    draft,
    tried === operation.id ? errors : new Map(),
  );
  const change = (next: RequestDraft) => {
    setProblem(null);
    onDraftChange(next);
  };

  useEffect(
    () =>
      onShortcut(form.current!, "send", () => form.current!.requestSubmit()),
    [],
  );
  const send = () => {
    if (sending) return;
    const read = readDraft(operation, draft);
    if (read.errors.size === 0) {
      setTried(null);
      return onSend(read.call);
    }
    setTried(operation.id);
    const first = firstWrong(formSections(operation, draft, read.errors));
    if (first) document.getElementById(`${id}-${first}`)?.focus();
  };
  const changeWay = (way: "form" | "json") => {
    if (way === "json") return change(writeByHand(operation, draft));
    const next = backToForm(operation, draft);
    // Going on would lose what was written.
    if ("problem" in next) setProblem(next.problem);
    else change(next);
  };

  return (
    <form
      ref={form}
      noValidate
      className={cx(formClass.root, className)}
      data-brick="request-form"
      aria-label="Request"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <header className={formClass.head}>
        <h2 className={formClass.title}>{revealHidden(operation.title)}</h2>
        {operation.description ? (
          <p className={formClass.about}>
            {revealHidden(operation.description)}
          </p>
        ) : null}
        <div className={formClass.addressLine}>
          <p className={formClass.address}>
            <span className={methodClass(operation.method)}>
              {revealHidden(operation.method)}
            </span>
            <span className={formClass.path}>
              {operation.path.split(/(\{[^{}]+\})/).map((piece, index) => (
                <span key={index} className={index % 2 ? formClass.slot : ""}>
                  {revealHidden(piece)}
                </span>
              ))}
            </span>
          </p>
          {actions}
        </div>
      </header>
      {sections.map((section) => {
        const wrong =
          problem && section.json !== null ? problem : section.error;
        return (
          <section
            key={section.id}
            className={formClass.section}
            aria-labelledby={`${id}-${section.id}-title`}
          >
            <header className={formClass.sectionHead}>
              <h3
                id={`${id}-${section.id}-title`}
                className={formClass.sectionTitle}
              >
                {section.title}
              </h3>
              {section.ways ? (
                <Segmented
                  label="Write the body as"
                  value={section.json === null ? "form" : "json"}
                  onValueChange={changeWay}
                  options={[
                    ["form", "Form"],
                    ["json", "JSON"],
                  ]}
                />
              ) : null}
            </header>
            {section.note ? (
              <p
                id={`${id}-${section.id}-note`}
                className={cx(formClass.hint, "mb-2")}
              >
                {revealHidden(section.note)}
              </p>
            ) : null}
            {section.json === null ? null : (
              <textarea
                id={`${id}-${inputId(section)}`}
                className={formClass.json}
                aria-label={section.title}
                aria-invalid={wrong !== null}
                aria-describedby={`${id}-${section.id}-error`}
                spellCheck={false}
                value={section.json}
                onChange={(event) =>
                  change({ ...draft, json: event.target.value })
                }
              />
            )}
            {section.rows.map((row, index) =>
              row.kind === "remove" ? (
                <button
                  key={row.key}
                  type="button"
                  className={cx(formClass.link, "mb-3 block")}
                  style={formClass.nested(row.depth + 0.7)}
                  aria-label={revealHidden(row.label)}
                  onClick={() => {
                    change(removeFromDraft(draft, row.path));
                    // This button goes away, and the focus would go with it.
                    const next = `${id}-${listOf(section, row.path)}`;
                    document
                      .getElementById(next)
                      ?.focus({ preventScroll: true });
                  }}
                >
                  {row.says}
                </button>
              ) : (
                <Row
                  key={row.key}
                  id={`${id}-${inputId(section, index)}`}
                  row={row}
                  marked={marked === row.mark}
                  onMark={onMark}
                  onChange={(value) =>
                    change(editDraft(draft, row.path, value))
                  }
                  onAdd={() => change(addToDraft(operation, draft, row.path))}
                />
              ),
            )}
            {wrong ? (
              <p
                id={`${id}-${section.id}-error`}
                role="alert"
                className={formClass.error}
              >
                {revealHidden(wrong)}
              </p>
            ) : null}
          </section>
        );
      })}
      <footer className={formClass.foot}>
        <Button
          type="submit"
          variant="primary"
          size="md"
          className={formClass.send}
          aria-keyshortcuts={SHORTCUTS.send.aria}
          aria-disabled={sending || undefined}
        >
          {sending ? "Sending" : "Send"}
          <KbdGroup keys={SHORTCUTS.send.keys} tone="inherit" silent />
        </Button>
      </footer>
    </form>
  );
}

function Row({
  id,
  row,
  marked,
  onMark,
  onChange,
  onAdd,
}: {
  id: string;
  row: FormField;
  marked: boolean;
  onMark: ((field: string | null) => void) | undefined;
  onChange: (value: DraftValue) => void;
  onAdd: () => void;
}) {
  const { control, action, error } = row;
  const hint = row.description ? `${id}-hint` : undefined;
  const Name = control === "list" || control === "group" ? "span" : "label";
  const button = action ? (
    <button
      id={control === "switch" ? undefined : id}
      type="button"
      className={formClass.link}
      aria-label={`${action.says}: ${revealHidden(row.label)}`}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-disabled={action.full}
      onClick={() => {
        if (action.full) return;
        if (action.does === "add") onAdd();
        else onChange(null);
      }}
    >
      {action.says}
    </button>
  ) : null;
  return (
    <div
      className={formClass.row}
      style={formClass.nested(row.depth)}
      data-marked={marked || undefined}
      onPointerEnter={() => onMark?.(row.mark)}
      onPointerLeave={() => onMark?.(null)}
      onFocus={() => onMark?.(row.mark)}
      onBlur={() => onMark?.(null)}
    >
      <div>
        <Name
          {...(Name === "label" ? { htmlFor: id } : {})}
          className={formClass.names}
        >
          <span
            className={cx(formClass.name, row.deprecated && "line-through")}
          >
            {revealHidden(row.name)}
          </span>
          <span className={formClass.type}>{revealHidden(row.type)}</span>
          {row.required ? (
            <span className={formClass.required}>required</span>
          ) : null}
          {row.deprecated ? (
            <span className={formClass.type}>deprecated</span>
          ) : null}
        </Name>
        {row.description ? (
          <p id={hint} className={formClass.hint}>
            {revealHidden(row.description)}
          </p>
        ) : null}
      </div>
      <div className={formClass.value}>
        <div className={formClass.line}>
          <Control
            id={id}
            row={row}
            describedBy={
              [hint, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
              undefined
            }
            onChange={onChange}
          />
          {button}
        </div>
        {error ? (
          <p id={`${id}-error`} className={formClass.error}>
            {revealHidden(error)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Control({
  id,
  row,
  describedBy,
  onChange,
}: {
  id: string;
  row: FormField;
  describedBy: string | undefined;
  onChange: (value: DraftValue) => void;
}) {
  const { control, value, required } = row;
  if (control === "list" || control === "group") return null;
  const shared = {
    id,
    "aria-label": revealHidden(row.label),
    "aria-describedby": describedBy,
  };
  if (control === "switch") {
    return (
      <button
        {...shared}
        type="button"
        role="switch"
        aria-checked={value === true}
        className={formClass.switch}
        onClick={() => onChange(value !== true)}
      >
        <span className={formClass.thumb} />
      </button>
    );
  }
  const text = typeof value === "string" ? value : "";
  const input = {
    ...shared,
    "aria-invalid": row.error !== null,
    "aria-required": required,
    value: text,
    onChange: (event: { target: { value: string } }) =>
      onChange(event.target.value),
  };
  if (control === "choice") {
    return (
      <span className={formClass.pick}>
        <select
          {...input}
          className={formClass.select}
          data-empty={text === "" || undefined}
        >
          <option value="" disabled={required}>
            {required ? "Choose one" : "Leave out"}
          </option>
          {row.options.map((option) => (
            <option key={option.value} value={option.value}>
              {revealHidden(option.label)}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    );
  }
  const placeholder = required ? undefined : "Leave out";
  if (control === "json" || control === "area") {
    return (
      <textarea
        {...input}
        className={formClass.area}
        spellCheck={control === "area"}
        placeholder={
          control === "json"
            ? `JSON${required ? "" : ", or leave out"}`
            : placeholder
        }
      />
    );
  }
  return (
    <input
      {...input}
      type={control === "password" ? "password" : "text"}
      inputMode={control === "number" ? "decimal" : undefined}
      autoComplete="off"
      spellCheck={false}
      className={formClass.input}
      placeholder={placeholder}
    />
  );
}
