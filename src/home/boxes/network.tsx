import { useEffect, useRef, useState } from "react";
import { Button } from "~registry/react/button";
import { LogStream } from "~registry/react/log-stream";
import { BARE } from "../bare";
import { useRunning } from "../use-running";
import { begin, drop, hear, reconnect } from "../connection";

export default function NetworkBox() {
  const root = useRef<HTMLDivElement>(null);
  // Also under reduced motion, or its button would do nothing.
  const { seen } = useRunning(root);
  const [state, setState] = useState(() => begin(Date.now()));
  useEffect(() => {
    if (!seen) return;
    const timer = setInterval(
      () => setState((was) => hear(was, Date.now())),
      400,
    );
    return () => clearInterval(timer);
  }, [seen]);
  const { connected } = state;
  const again = () => setState(reconnect);
  return (
    <div ref={root} className="network">
      <div>
        <dl>
          <div>
            <dt>Sent by the server</dt>
            <dd>{state.sent.length}</dd>
          </div>
          <div>
            <dt>Sent twice</dt>
            <dd>{state.twice}</dd>
          </div>
          <div>
            <dt>On the screen</dt>
            <dd>{new Set(state.heard.map(({ id }) => id)).size}</dd>
          </div>
        </dl>
        <Button
          variant={connected ? "outline" : "primary"}
          onClick={connected ? () => setState(drop) : again}
        >
          {connected ? "Drop the connection" : "Connect again"}
        </Button>
      </div>
      <LogStream
        label="Lines over a connection that can drop"
        lines={state.heard}
        error={connected ? null : "the connection is gone."}
        onRetry={again}
        className={BARE}
      />
    </div>
  );
}
