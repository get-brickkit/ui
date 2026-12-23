import { useState } from "react";
import type { LogLine } from "../registry/core/logs";
import { LogStream } from "../registry/react/log-stream";
import { defineExample } from "./define";
import { LINES } from "./logs";

type Props = {
  lines: LogLine[];
  search?: string;
  firstOpen?: string;
  /** For the state that has a search which leaves nothing. */
  searched?: boolean;
  /** For a check. */
  resetKey?: string;
  loading?: boolean;
  error?: string;
};

const nothing = () => {};

function View({ firstOpen, searched, ...props }: Props) {
  const [openId, setOpenId] = useState<string | null>(firstOpen ?? null);
  return (
    <LogStream
      {...props}
      allLines={LINES}
      openId={openId}
      onOpenChange={setOpenId}
      onPick={nothing}
      actions={
        <a
          href="#trace"
          className="text-xs text-muted-foreground underline underline-offset-4"
        >
          Open the trace
        </a>
      }
      onClearSearch={searched ? nothing : undefined}
      onRetry={props.error ? nothing : undefined}
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "live",
      title: "Live",
      meaning:
        "The newest line is on top. An error that repeats is one row, and says how often.",
      cause: "`lines` has lines",
      props: { lines: LINES },
      shows: [
        "stock is low",
        "sku=PLT-024",
        "payments took too long to answer",
        "4 times",
        "1.10s",
      ],
    },
    {
      id: "open",
      title: "Line open",
      meaning:
        "The line opens in its place, with its fields and what was said just before and after.",
      cause: "`openId` is its id. You press a line, or Enter on it",
      props: { lines: LINES, firstOpen: "line_12" },
      shows: [
        "Payments took too long to answer",
        "PaymentTimeout",
        "Just before and after",
        "here",
        "+3.4s",
        "Open the trace",
      ],
      buttons: ["Copy as JSON"],
    },
    {
      id: "search",
      title: "Searched",
      meaning: "What was searched for is marked.",
      cause: "`search` is the search that picked the lines",
      props: {
        lines: LINES.filter(({ message }) => /stripe/.test(message)),
        search: "stripe",
        searched: true,
      },
      shows: ["no answer from stripe, trying again", "2 times"],
      hides: ["order placed"],
    },
    {
      id: "no-match",
      title: "No match",
      meaning: "There are lines, and none of them fits the search.",
      cause: "`lines` is empty, and there is a search to clear",
      props: { lines: [], search: "refund", searched: true },
      shows: ["No line matches"],
      buttons: ["Clear the search"],
    },
    {
      id: "empty",
      title: "No lines",
      meaning: "Nobody has logged anything yet.",
      cause: "`lines` is empty",
      props: { lines: [] },
      shows: ["No lines yet"],
      hides: ["Clear the search"],
    },
    {
      id: "stale",
      title: "Not up to date",
      meaning: "New lines do not arrive, and the ones you have stay.",
      cause: "`error` is set and `lines` is not empty",
      props: { lines: LINES, error: "the connection is lost" },
      shows: ["Not up to date: the connection is lost", "order placed"],
      buttons: ["Try again"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The lines are not here yet.",
      cause: "`loading` is set",
      props: { lines: [], loading: true },
      shows: ["Loading the lines"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The lines could not be read.",
      cause: "`error` is set and `lines` is empty",
      props: { lines: [], error: "The server answered 500." },
      shows: ["Could not load the lines"],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { LogStream } from "@/components/brick/log-stream";`,
    data: { lines: ["LogLine[]", "core/logs"] },
    body: (props) => {
      const [open = "", first = "null"] =
        /firstOpen=("[^"]*")/.exec(props) ?? [];
      return `const [openId, setOpenId] = useState<string | null>(${first});
return <LogStream ${props.replace(open, "").replace(" searched", " onClearSearch={() => {}}")}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} openId={openId} onOpenChange={setOpenId} />`;
    },
  },
});
