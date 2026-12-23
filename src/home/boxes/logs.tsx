import { useMemo, useState, useSyncExternalStore } from "react";
import {
  bucketLines,
  foldLines,
  newestFirst,
  showLines,
  type LogLevel,
} from "~registry/core/logs";
import { logFeed } from "~registry/core/logs-example";
import { chartRange, type ChosenWindow } from "~registry/core/window";
import { LogStream } from "~registry/react/log-stream";
import { LogVolume } from "~registry/react/log-volume";
import { BARE } from "../bare";

const BUCKET_MS = 15_000;
const ROWS = 6;

export default function LogsBox() {
  const { now, lines } = useSyncExternalStore(
    logFeed.subscribe,
    logFeed.get,
    () => logFeed.first,
  );
  const [hidden, setHidden] = useState<LogLevel[]>(["debug", "info"]);
  const [window, setWindow] = useState<ChosenWindow | null>(null);
  const { buckets, shown } = useMemo(() => {
    const range = chartRange(now, BUCKET_MS, 60, window);
    const newest = newestFirst(showLines(lines, window ?? range, hidden));
    const last = foldLines(newest)[ROWS - 1]?.firstAt ?? 0;
    return {
      buckets: bucketLines(lines, range, BUCKET_MS),
      shown: newest.filter(({ at }) => at >= last),
    };
  }, [now, lines, hidden, window]);
  return (
    <>
      <LogVolume
        buckets={buckets}
        bucketMs={BUCKET_MS}
        hidden={hidden}
        onHiddenChange={setHidden}
        window={window}
        onWindowChange={setWindow}
        live
        className={BARE}
      />
      <LogStream lines={shown} allLines={lines} className={BARE} />
    </>
  );
}
