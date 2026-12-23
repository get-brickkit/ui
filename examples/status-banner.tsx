import {
  StatusBanner,
  type StatusBannerProps,
} from "../registry/react/status-banner";
import { defineExample } from "./define";
import { change, DOWN, NOW, STOPPED, TWO_DOWN, UP } from "./uptime";
import { DAY } from "../registry/core/uptime";

type Props = Omit<StatusBannerProps, "onRetry">;
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "down",
      title: "One is down",
      meaning: "The sentence names it, and says for how long.",
      cause: "One service has the state `down`",
      props: { services: DOWN, now: NOW },
      shows: [
        "Payments is down",
        "For 4m 12s. The other five services answer.",
      ],
    },
    {
      id: "up",
      title: "All up",
      meaning: "Nobody has to do anything.",
      cause: "Every service has the state `up`",
      props: {
        services: UP,
        lastOutageAt: NOW - 55 * DAY,
        now: NOW,
      },
      shows: [
        "Everything is up",
        "All six services answer. The last outage ended 55 days ago.",
      ],
    },
    {
      id: "two",
      title: "Two are down",
      meaning: "Both are named, with the time of the one that is down longest.",
      cause: "Two services have the state `down`",
      props: { services: TWO_DOWN, now: NOW },
      shows: ["Orders API and Payments are down", "For 4m 12s."],
    },
    {
      id: "slow",
      title: "One is slow",
      meaning: "It answers, and needs longer than it should.",
      cause: "A service has the state `slow`, and none is down",
      props: {
        services: change({
          search: { state: "slow", since: NOW - 720_000, durationMs: 960 },
        }),
        now: NOW,
      },
      shows: ["Search is slow", "For 12m 00s. All six services answer."],
    },
    {
      id: "stopped",
      title: "Checks stopped",
      meaning:
        "Nobody has checked for a while, so the last state is not true any more.",
      cause: "Three checks in a row are missing, after the last `checkedAt`",
      props: { services: STOPPED, now: NOW },
      shows: ["We cannot tell right now", "The last check was 12m 00s ago."],
      hides: ["Everything is up"],
    },
    {
      id: "empty",
      title: "No services",
      meaning: "There is nothing to check yet.",
      cause: "`services` is empty",
      props: { services: [], now: NOW },
      shows: ["Nothing is checked yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The services are not here yet.",
      cause: "`loading` is set",
      props: { services: [], loading: true },
      shows: ["Loading the status"],
      hides: ["Nothing is checked yet"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The services could not be read.",
      cause: "`error` is set",
      props: { services: [], error: "The server answered 500." },
      shows: ["Could not load the status", "The server answered 500."],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <StatusBanner {...props} onRetry={props.error ? nothing : undefined} />
  ),
  code: {
    imports: `import { StatusBanner } from "@/components/brick/status-banner";`,
    data: { services: ["Service[]", "core/uptime"] },
    body: (props) =>
      `return <StatusBanner ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} />;`,
  },
});
