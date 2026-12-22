import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const doc = (path: string, text: string) => (
  <Link to="/docs/$" params={{ _splat: path }} className="link">
    {text}
  </Link>
);

const QUESTIONS: Array<[question: string, answer: ReactNode]> = [
  [
    "What does it cost?",
    "Nothing. It is open source under the MIT license, for commercial work too.",
  ],
  [
    "Do I need shadcn?",
    <>
      You need its CLI and a <code>components.json</code>, which the CLI writes
      for you. You do not need any of its components. If you prefer to copy the
      files by hand, every component page has them under Manual.
    </>,
  ],
  [
    "Does it replace my own button?",
    <>
      No. Everything goes into a <code>brick</code> folder, with a button of its
      own. Outside that folder the command adds the npm packages it needs and
      two colours in your stylesheet.
    </>,
  ],
  [
    "How do I update a component?",
    <>
      It is your copy, so nothing changes by itself. Run the same command with{" "}
      <code>--diff</code> to see what is new, and take the parts you want.{" "}
      {doc("installation", "Installation")} has the details.
    </>,
  ],
  [
    "Which versions of React and Tailwind?",
    <>
      React 19 and Tailwind CSS 4. The components are built on UI SDK, which is
      in beta, so they ask for one exact version of it.
    </>,
  ],
  [
    "Does it work with my backend?",
    <>
      Yes. The components take plain props. To follow a live run, you give{" "}
      <code>useAgentRun</code> one function that opens a stream of numbered
      events. Server-sent events, a WebSocket and polling all work.{" "}
      {doc("event-stream", "Event stream")} shows a server for it.
    </>,
  ],
];

export function Questions() {
  return (
    <section className="section questions" aria-labelledby="questions">
      <h2 id="questions">Questions</h2>
      <div>
        {QUESTIONS.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
