"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { formatDuration, revealHidden, type JsonValue } from "../core/format";
import {
  argumentsFromValues,
  callKey,
  defaultValues,
  fieldsFromSchema,
  McpCaller,
  readForm,
  readRawArguments,
  resultText,
  SERVER_STATUS,
  toolHints,
  valuesFromArguments,
  type FormField,
  type McpCall,
  type McpServer,
  type McpTool,
  type SendCall,
} from "../core/mcp";
import { mcpClass } from "../core/mcp-styles";
import { cx, errorClass, hintClass, labelClass } from "../core/styles";
import { Button } from "./button";
import { Checkbox, Segmented, Select } from "./choice";
import { Input, Textarea } from "./input";
import { Loading, Notice } from "./notice";
import { Status } from "./status";
import { TextBlock } from "./text-block";
import { useNow } from "./use-now";

export type McpSelection = { serverId: string; toolName: string };

export type McpInspectorProps = {
  /** Null while the list loads. */
  servers: readonly McpServer[] | null;
  /** Calls a tool. It rejects when no answer came back. */
  onCall: SendCall;
  /** Adds a button to connect to a server that is down or failed. */
  onConnect?: ((serverId: string) => void) | undefined;
  /** Adds a button to disconnect. */
  onDisconnect?: ((serverId: string) => void) | undefined;
  /** Adds a button to sign in to a server that asks for it. */
  onAuthorize?: ((serverId: string) => void) | undefined;
  /** Says why the list could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** The tool that is open at first. */
  defaultSelection?: McpSelection | null | undefined;
  /** Shows this call for the selected tool instead of the last one made here. */
  call?: McpCall | undefined;
};

/** MCP servers, their tools, and a form to call each one. */
export function McpInspector({
  servers,
  onCall,
  onConnect,
  onDisconnect,
  onAuthorize,
  error,
  onRetry,
  defaultSelection = null,
  call: givenCall,
}: McpInspectorProps) {
  const [selection, setSelection] = useState(defaultSelection);
  const [caller] = useState(() => new McpCaller());
  const calls = useSyncExternalStore(
    caller.subscribe,
    caller.getSnapshot,
    caller.getSnapshot,
  );

  if (error || !servers || servers.length === 0) {
    return (
      <div className={mcpClass.root} data-brick="mcp-inspector">
        {error ? (
          <Notice
            alert
            title="Could not load the servers"
            text={error}
            action={
              onRetry ? <Button onClick={onRetry}>Try again</Button> : null
            }
          />
        ) : servers ? (
          <Notice
            title="No MCP servers"
            text="Servers show up here once your app is set up to use one."
          />
        ) : (
          <Loading label="Loading the MCP servers" rows={5} />
        )}
      </div>
    );
  }

  const server = servers.find((each) => each.id === selection?.serverId);
  const tool = server?.tools.find((each) => each.name === selection?.toolName);
  return (
    <div className={mcpClass.root} data-brick="mcp-inspector">
      <div className={mcpClass.layout}>
        <nav aria-label="MCP servers and tools" className={mcpClass.servers}>
          {servers.map((each) => (
            <ServerSection
              key={each.id}
              server={each}
              selected={each === server ? (selection?.toolName ?? null) : null}
              onSelect={(toolName) =>
                setSelection({ serverId: each.id, toolName })
              }
              onConnect={onConnect}
              onDisconnect={onDisconnect}
              onAuthorize={onAuthorize}
            />
          ))}
        </nav>
        <div className={mcpClass.panel}>
          {server && tool ? (
            <ToolPanel
              // Typed values stay while the server lists the same tool again.
              key={JSON.stringify([server.id, tool.name, tool.inputSchema])}
              tool={tool}
              connected={server.status.type === "connected"}
              call={givenCall ?? calls.get(callKey(server.id, tool.name))}
              onCall={(args) => caller.call(onCall, server.id, tool.name, args)}
            />
          ) : (
            <Notice
              title={selection ? "This tool is gone" : "No tool selected"}
              text={
                selection
                  ? "The server does not list it any more."
                  : "Choose a tool to see its input and call it."
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ServerSection({
  server,
  selected,
  onSelect,
  onConnect,
  onDisconnect,
  onAuthorize,
}: {
  server: McpServer;
  selected: string | null;
  onSelect: (toolName: string) => void;
} & Pick<McpInspectorProps, "onConnect" | "onDisconnect" | "onAuthorize">) {
  const headingId = useId();
  const { status } = server;
  const view = SERVER_STATUS[status.type];
  const message =
    status.type === "failed"
      ? status.error
      : status.type === "auth-required"
        ? (status.message ?? "Sign in to use its tools.")
        : null;
  const action =
    status.type === "auth-required"
      ? { label: "Sign in", run: onAuthorize }
      : status.type === "failed"
        ? { label: "Try again", run: onConnect }
        : status.type === "disconnected"
          ? { label: "Connect", run: onConnect }
          : { label: "Disconnect", run: onDisconnect };
  return (
    <section
      aria-labelledby={headingId}
      className={mcpClass.server}
      data-server={status.type}
    >
      <div className={mcpClass.serverHead}>
        <h3 id={headingId} className={mcpClass.serverName}>
          {revealHidden(server.name)}
        </h3>
        <span role="status">
          <Status tone={view.tone} label={view.label} />
        </span>
      </div>
      {message ? (
        <p className={mcpClass.serverMessage}>{revealHidden(message)}</p>
      ) : null}
      {server.tools.length > 0 ? (
        <ul className={mcpClass.tools}>
          {server.tools.map((tool) => (
            <li key={tool.name}>
              <button
                type="button"
                className={mcpClass.tool}
                aria-current={tool.name === selected}
                onClick={() => onSelect(tool.name)}
              >
                {revealHidden(tool.name)}
              </button>
            </li>
          ))}
        </ul>
      ) : status.type === "connected" ? (
        <p className={mcpClass.serverMessage}>This server has no tools.</p>
      ) : null}
      {action.run ? (
        <div className={mcpClass.serverActions}>
          <Button
            variant={action.label === "Disconnect" ? "ghost" : "outline"}
            aria-label={`${action.label}: ${revealHidden(server.name)}`}
            onClick={() => action.run?.(server.id)}
          >
            {action.label}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ToolPanel({
  tool,
  connected,
  call,
  onCall,
}: {
  tool: McpTool;
  connected: boolean;
  call: McpCall | undefined;
  onCall: (args: JsonValue) => void;
}) {
  const id = useId();
  const [fields] = useState(() => fieldsFromSchema(tool.inputSchema));
  const [values, setValues] = useState(() =>
    defaultValues(fields ?? [], tool.inputSchema),
  );
  const [errors, setErrors] = useState<Array<string | null>>([]);
  const [mode, setMode] = useState<"form" | "json">(fields ? "form" : "json");
  const [source, setSource] = useState("{}");
  const [sourceError, setSourceError] = useState<string | null>(null);
  const busy = call?.status === "calling";
  const hints = toolHints(tool);

  const changeMode = (next: "form" | "json") => {
    if (!fields || next === mode) return;
    if (next === "json") {
      setSource(argumentsFromValues(fields, values));
    } else {
      const read = valuesFromArguments(fields, source);
      // Going on would lose what was typed.
      if ("error" in read) return setSourceError(read.error);
      setValues(read.values);
      setErrors([]);
    }
    setSourceError(null);
    setMode(next);
  };

  const submit = () => {
    if (busy || !connected) return;
    if (mode === "json" || !fields) {
      const read = readRawArguments(source);
      setSourceError("error" in read ? read.error : null);
      if ("value" in read) onCall(read.value);
      return;
    }
    const read = readForm(fields, values);
    setErrors(read.ok ? [] : read.errors);
    if (read.ok) return onCall(read.args);
    const first = read.errors.findIndex((error) => error !== null);
    document.getElementById(`${id}-${first}`)?.focus();
  };

  return (
    <>
      <div className={mcpClass.toolHead}>
        <h3 className={mcpClass.toolName}>{revealHidden(tool.name)}</h3>
        {tool.title ? <p>{revealHidden(tool.title)}</p> : null}
        {tool.description ? (
          <p className={mcpClass.description} tabIndex={0}>
            {revealHidden(tool.description)}
          </p>
        ) : null}
        {hints.length > 0 ? (
          <p className={mcpClass.hints}>
            {hints.map((hint) => (
              <span key={hint}>{hint}</span>
            ))}
          </p>
        ) : null}
      </div>

      <form
        noValidate
        className={mcpClass.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className={mcpClass.modeRow}>
          <span className={labelClass}>Arguments</span>
          {fields && fields.length > 0 ? (
            <Segmented
              label="Write arguments as"
              value={mode}
              onValueChange={changeMode}
              options={[
                ["form", "Form"],
                ["json", "JSON"],
              ]}
            />
          ) : null}
        </div>
        {mode === "form" && fields ? (
          fields.length === 0 ? (
            <p className={hintClass}>This tool takes no arguments.</p>
          ) : (
            fields.map((field, index) => (
              <Field
                key={field.name}
                id={`${id}-${index}`}
                field={field}
                value={values[index]}
                error={errors[index] ?? null}
                onChange={(value) => {
                  setValues(values.with(index, value));
                  // It is checked again with the next call.
                  if (errors[index]) setErrors(errors.with(index, null));
                }}
              />
            ))
          )
        ) : (
          <div className={mcpClass.field}>
            {fields ? null : (
              <p className={hintClass}>
                A form cannot show this tool&apos;s input, so write it as JSON.
              </p>
            )}
            <Textarea
              className={mcpClass.json}
              aria-label="Arguments as JSON"
              aria-invalid={sourceError !== null}
              aria-describedby={`${id}-json-error`}
              spellCheck={false}
              value={source}
              onValueChange={setSource}
            />
            <p id={`${id}-json-error`} role="alert" className={errorClass}>
              {sourceError && revealHidden(sourceError)}
            </p>
          </div>
        )}
        <div className={mcpClass.submitRow}>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={busy || !connected}
            focusableWhenDisabled
          >
            {busy ? "Calling" : "Call tool"}
          </Button>
          {connected ? null : (
            <span className={hintClass}>The server is not connected.</span>
          )}
        </div>
      </form>
      {call ? <CallResult call={call} /> : null}
    </>
  );
}

function CallResult({ call }: { call: McpCall }) {
  const now = useNow(call.status === "calling");
  const bad =
    call.status === "failed" ||
    (call.status === "done" && call.result.isError === true);
  const elapsed =
    call.status === "calling"
      ? now === null
        ? null
        : now - call.startedAt
      : call.durationMs;
  return (
    <div className={mcpClass.result} data-call={bad ? "error" : call.status}>
      <div className={mcpClass.resultHead}>
        <span role="status">
          <Status
            tone={call.status === "calling" ? "running" : bad ? "bad" : "good"}
            label={
              call.status === "calling"
                ? "Waiting for the server"
                : call.status === "failed"
                  ? "No answer"
                  : bad
                    ? "The tool reported an error"
                    : "Done"
            }
          />
        </span>
        <span className={cx(hintClass, "tabular-nums")}>
          {elapsed === null ? null : formatDuration(elapsed)}
        </span>
      </div>
      {call.status === "failed" ? (
        <TextBlock title="Error" tone="error" text={call.error} />
      ) : null}
      {call.status === "done" ? (
        <TextBlock
          title="Result"
          tone={bad ? "error" : "plain"}
          text={resultText(call.result)}
        />
      ) : null}
    </div>
  );
}

function Field({
  id,
  field,
  value,
  error,
  onChange,
}: {
  id: string;
  field: FormField;
  value: string | boolean | undefined;
  error: string | null;
  onChange: (value: string | boolean | undefined) => void;
}) {
  const hintId = `${id}-hint`;
  const label = revealHidden(field.label);
  const shared = {
    id,
    "aria-describedby": hintId,
    "aria-invalid": error !== null,
    "aria-required": field.required,
  };
  const words = typeof value === "string" ? value : "";
  const labelText = (
    <label htmlFor={id} className={labelClass}>
      {label}
      {field.required ? null : (
        <span className="font-normal text-muted-foreground"> (optional)</span>
      )}
    </label>
  );
  return (
    <div className={mcpClass.field}>
      {field.kind === "boolean" ? (
        <div className={mcpClass.checkRow}>
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={onChange}
            describedBy={hintId}
          />
          {labelText}
        </div>
      ) : (
        labelText
      )}
      {field.kind === "choice" ? (
        <Select
          wide
          id={id}
          label={label}
          placeholder="Choose one"
          describedBy={hintId}
          invalid={error !== null}
          value={value === undefined ? null : words}
          onValueChange={onChange}
          options={[
            ...(field.required ? [] : [{ value: "", label: "Leave out" }]),
            ...field.options.map((option, index) => ({
              value: String(index),
              label: revealHidden(option.label),
            })),
          ]}
        />
      ) : null}
      {field.kind === "json" || (field.kind === "text" && field.multiline) ? (
        <Textarea
          {...shared}
          className={field.kind === "json" ? mcpClass.json : ""}
          placeholder={field.kind === "json" ? "JSON" : undefined}
          value={words}
          onValueChange={onChange}
        />
      ) : null}
      {field.kind === "number" ||
      (field.kind === "text" && !field.multiline) ? (
        <Input
          {...shared}
          inputMode={field.kind === "number" ? "decimal" : undefined}
          value={words}
          onValueChange={onChange}
        />
      ) : null}
      <p id={hintId} className={error ? errorClass : hintClass}>
        {error ?? (field.description ? revealHidden(field.description) : null)}
      </p>
    </div>
  );
}
