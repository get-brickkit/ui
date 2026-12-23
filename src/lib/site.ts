import { REGISTRY_ORIGIN } from "~registry/origin";

export const site = {
  name: "Brick UI",
  url: REGISTRY_ORIGIN,
  repo: "https://github.com/get-brickkit/ui",
  sponsor: "https://github.com/sponsors/Chandraprakash-Darji",
  title: "Brick UI: React components for the screens you open at 3am",
  description:
    "React components for observability, devops and internal tools, installed with the shadcn CLI. Open source, and the code is yours to change.",
};

/** Marks the page that a static host answers with for every unknown address. */
export const ANY_ADDRESS = { name: "any-address", content: "/404" };
