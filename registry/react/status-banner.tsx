"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { thresholdAt } from "@/lib/dither";
import { runDotField } from "../core/dot-field";
import { bannerClass, longestWord } from "../core/status-banner-styles";
import { cx } from "../core/styles";
import type { Tone } from "../core/tone";
import { passingText, statusOf, type Service } from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { useNow } from "./use-now";

export type StatusBannerProps = {
  /** Every service there is, in any order. */
  services: readonly Service[];
  /** When the last outage ended, to say how long ago that was. Epoch milliseconds. */
  lastOutageAt?: number | null | undefined;
  /** Shows a placeholder while the services load. */
  loading?: boolean | undefined;
  /** Says why the services could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. The dots stand still then. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** One sentence that says how all the services are, and since when. */
export function StatusBanner({
  services,
  lastOutageAt = null,
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: StatusBannerProps) {
  const now = useNow(true, fixedNow);
  const { tone, headline, before, since, after } = statusOf(
    services,
    now,
    lastOutageAt,
  );
  const root = {
    className: cx(bannerClass.root, className),
    "data-brick": "status-banner",
    "aria-label": "Status",
  };
  if (error) {
    return (
      <section {...root}>
        <div className={bannerClass.words}>
          <Notice
            alert
            title="Could not load the status"
            text={error}
            action={
              onRetry ? <Button onClick={onRetry}>Try again</Button> : null
            }
          />
        </div>
      </section>
    );
  }
  if (loading) {
    return (
      <section {...root}>
        <div role="status" className={bannerClass.words}>
          <span className="sr-only">Loading the status</span>
          <div className={bannerClass.headline}>
            <div className={bannerClass.loadingHeadline} />
          </div>
          <div className={bannerClass.after}>
            <div className={bannerClass.loadingAfter} />
          </div>
        </div>
      </section>
    );
  }
  return (
    <section {...root}>
      <Field tone={tone} still={fixedNow !== undefined} />
      <div className={bannerClass.words}>
        {/* It speaks when the sentence changes, and not when the time does. */}
        <div role="status">
          <h2
            data-words=""
            className={bannerClass.headline}
            style={{ "--longest": longestWord(headline) } as CSSProperties}
          >
            {headline}
          </h2>
        </div>
        <p data-words="" className={bannerClass.after}>
          {before}
          {since === null ? null : (
            <b className={cx(bannerClass.since, now === null && "invisible")}>
              {passingText((now ?? since) - since)}
            </b>
          )}
          {after}
        </p>
      </div>
    </section>
  );
}

const threshold = (column: number, row: number) =>
  thresholdAt("bayer8", column, row);

/** Dots beside the words, in the colour of the state. */
function Field({ tone, still }: { tone: Tone; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ tone, still });
  useEffect(() => {
    latest.current = { tone, still };
  }, [tone, still]);
  useEffect(() => {
    const field = canvas.current!;
    return runDotField(field, {
      words: () => field.closest("section")!.querySelectorAll("[data-words]"),
      tone: () => latest.current.tone,
      still: () => latest.current.still,
      threshold,
    });
  }, []);
  return (
    <div aria-hidden="true" className={bannerClass.field}>
      <canvas ref={canvas} className={bannerClass.dots(tone)} />
    </div>
  );
}
