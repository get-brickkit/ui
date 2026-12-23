import { useState } from "react";
import type { Service } from "../registry/core/uptime";
import { ServiceList } from "../registry/react/service-list";
import { defineExample } from "./define";
import { DOWN, NOW, STOPPED, UP } from "./uptime";

type Props = {
  services: Service[];
  firstOpen?: string;
  now?: number;
  loading?: boolean;
  error?: string;
};
const nothing = () => {};

function View({ firstOpen, ...props }: Props) {
  const [openId, setOpenId] = useState<string | null>(firstOpen ?? null);
  return (
    <ServiceList
      {...props}
      openId={openId}
      onOpenChange={setOpenId}
      detail={
        <p className="px-4 pt-1 pb-6 text-sm text-muted-foreground @3xl:px-8">
          What you put here opens in its place.
        </p>
      }
      onRetry={props.error ? nothing : undefined}
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "trouble",
      title: "One is down",
      meaning:
        "What needs somebody comes first. A day that nobody checked is empty, and is not counted.",
      cause: "A service has the state `down` or `slow`",
      props: { services: DOWN, now: NOW },
      shows: ["Payments", "Down", "Search", "Slow", "The last 90 days", "100%"],
    },
    {
      id: "open",
      title: "Service open",
      meaning: "A service opens in its place, for whatever you show about it.",
      cause: "`openId` is its id. You press a service, or Enter on it",
      props: { services: DOWN, now: NOW, firstOpen: "payments" },
      shows: ["What you put here opens in its place.", "99.96%"],
    },
    {
      id: "up",
      title: "All up",
      meaning: "Each service says how long its last answer took.",
      cause: "Every service has the state `up`",
      props: { services: UP, now: NOW },
      shows: ["89ms", "99.98%"],
      hides: ["Down", "Slow"],
    },
    {
      id: "stopped",
      title: "Checks stopped",
      meaning: "The last state is not shown as if it were true now.",
      cause: "Three checks in a row are missing, after the last `checkedAt`",
      props: { services: STOPPED, now: NOW },
      shows: ["No checks"],
      hides: ["89ms"],
    },
    {
      id: "empty",
      title: "No services",
      meaning: "There is nothing to check yet.",
      cause: "`services` is empty",
      props: { services: [], now: NOW },
      shows: ["No services yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The services are not here yet.",
      cause: "`loading` is set",
      props: { services: [], loading: true },
      shows: ["Loading the services"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The services could not be read.",
      cause: "`error` is set",
      props: { services: [], error: "The server answered 500." },
      shows: ["Could not load the services"],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { ServiceList } from "@/components/brick/service-list";`,
    data: { services: ["Service[]", "core/uptime"] },
    body: (props) => {
      const [open = "", first = "null"] =
        /firstOpen=("[^"]*")/.exec(props) ?? [];
      return `const [openId, setOpenId] = useState<string | null>(${first});
return <ServiceList ${props.replace(open, "")}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} openId={openId} onOpenChange={setOpenId} detail={<p>More about it</p>} />`;
    },
  },
});
