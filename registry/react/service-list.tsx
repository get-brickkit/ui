"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { plural, revealHidden } from "../core/format";
import { walkServices } from "../core/service-list";
import {
  DENSE_DAYS,
  serviceClass,
  STATE_NAME,
  STATE_SQUARE,
  STATE_TEXT,
} from "../core/service-list-styles";
import { cx } from "../core/styles";
import {
  dayForKey,
  dayText,
  downShare,
  keepOrder,
  sortServices,
  stateAt,
  stateWord,
  uptimeText,
  type KnownState,
  type Service,
} from "../core/uptime";
import { bucketAt, placeIn } from "../core/window";
import { Button } from "./button";
import { Notice } from "./notice";
import { useNow } from "./use-now";

export type ServiceListProps = {
  /** The services, in your order. The ones in trouble come first by themselves. */
  services: readonly Service[];
  /** The service that is open. */
  openId?: string | null | undefined;
  /** Runs when somebody opens a service, and with null when they close it. Without it the list only shows. */
  onOpenChange?: ((id: string | null) => void) | undefined;
  /** What to show under the service that is open, such as its response chart. */
  detail?: ReactNode;
  /** The heading. */
  title?: string | undefined;
  /** Shows a placeholder while the services load. */
  loading?: boolean | undefined;
  /** Says why the services could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

type Reading = { id: string; day: number };

/** The services with their last days, uptime and state. */
export function ServiceList({
  services,
  openId = null,
  onOpenChange,
  detail,
  title = "Services",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: ServiceListProps) {
  const now = useNow(true, fixedNow);
  const root = useRef<HTMLElement>(null);
  useEffect(() => walkServices(root.current!), []);
  const [reading, setReading] = useState<Reading | null>(null);

  const [pointer, setPointer] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const sorted = sortServices(services, now);
  // What somebody is about to press stays where it is.
  const [held, setHeld] = useState<readonly string[] | null>(null);
  const isIn = pointer || keyboard;
  if (isIn !== (held !== null)) {
    setHeld(isIn ? sorted.map(({ id }) => id) : null);
  }
  const shown = held ? keepOrder(sorted, held) : sorted;

  const read = shown.find(({ id }) => id === reading?.id);
  const day = read?.days[reading!.day];
  const count = Math.max(0, ...services.map(({ days }) => days.length));

  return (
    <section
      ref={root}
      className={cx(serviceClass.root, className)}
      data-brick="service-list"
      aria-label={title}
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && setPointer(true)
      }
      onPointerLeave={() => setPointer(false)}
      onFocus={(event) =>
        event.target.matches(":focus-visible") && setKeyboard(true)
      }
      onBlur={(event) =>
        !event.currentTarget.contains(event.relatedTarget) && setKeyboard(false)
      }
    >
      <header className={serviceClass.head}>
        <h2 className={serviceClass.title}>{title}</h2>
        {count > 0 && !loading && !error ? (
          <p
            className={serviceClass.reads}
            aria-hidden={day ? true : undefined}
          >
            {day
              ? dayText(day, reading!.day === read!.days.length - 1)
              : `The last ${plural(count, "day")}`}
          </p>
        ) : null}
      </header>
      {error ? (
        <Notice
          alert
          title="Could not load the services"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : shown.length === 0 ? (
        <Notice title="No services yet" text="Add one, and its days fill up." />
      ) : (
        <ul>
          {shown.map((service) => {
            const isOpen = service.id === openId;
            return (
              <li
                key={service.id}
                className={cx(serviceClass.item, isOpen && serviceClass.opened)}
              >
                <Row
                  service={service}
                  state={stateAt(service, now)}
                  open={isOpen}
                  canOpen={onOpenChange !== undefined}
                  day={
                    // Fewer days can come in while one is read.
                    reading?.id === service.id &&
                    reading.day < service.days.length
                      ? reading.day
                      : null
                  }
                  onRead={setReading}
                  onPress={() => onOpenChange?.(isOpen ? null : service.id)}
                />
                {isOpen && detail ? (
                  <div className={serviceClass.detail}>{detail}</div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Row({
  service,
  state,
  open,
  canOpen,
  day,
  onRead,
  onPress,
}: {
  service: Service;
  state: KnownState;
  open: boolean;
  canOpen: boolean;
  /** The day that is read out. */
  day: number | null;
  onRead: (reading: Reading | null) => void;
  onPress: () => void;
}) {
  const { id, days } = service;
  const name = revealHidden(service.name);
  const uptime = uptimeText(days);
  const last = days.length - 1;
  const shown = day === null ? undefined : days[day];

  const point = (event: PointerEvent<HTMLElement>) => {
    if (days.length === 0) return;
    // A finger that only touches reads a day. Moving up or down scrolls.
    if (event.pointerType !== "mouse" && event.type === "pointerleave") return;
    if (/leave|cancel/.test(event.type)) return onRead(null);
    const box = event.currentTarget.getBoundingClientRect();
    const at = placeIn(box, event.clientX, days.length);
    onRead({ id, day: bucketAt(at, days.length) });
  };
  const step = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      return onPress();
    }
    const to = dayForKey(event.key, day ?? last, days.length);
    if (to === null) return;
    event.preventDefault();
    onRead({ id, day: to });
  };

  return (
    <div
      className={serviceClass.row}
      data-open={open || undefined}
      data-reading={day !== null || undefined}
    >
      <div className={serviceClass.names}>
        <h3 className={cx(serviceClass.name, STATE_NAME[state])}>
          {canOpen ? (
            <button
              type="button"
              data-service=""
              className={serviceClass.open}
              aria-expanded={open}
              onClick={onPress}
            >
              <Name state={state} name={name} />
            </button>
          ) : (
            <span className="flex items-center gap-2.25">
              <Name state={state} name={name} />
            </span>
          )}
        </h3>
        <span className={cx(serviceClass.address, serviceClass.addressWide)}>
          {revealHidden(service.address ?? "")}
        </span>
        <span
          aria-hidden="true"
          className={cx(serviceClass.address, serviceClass.dayNarrow)}
        >
          {shown ? dayText(shown, day === last) : null}
        </span>
      </div>
      {days.length > 0 ? (
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Days of ${name}`}
          aria-valuemin={1}
          aria-valuemax={days.length}
          aria-valuenow={(day ?? last) + 1}
          aria-valuetext={dayText(days[day ?? last]!, (day ?? last) === last)}
          className={serviceClass.days}
          data-dense={days.length > DENSE_DAYS || undefined}
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={point}
          onPointerCancel={point}
          onKeyDown={step}
          onFocus={(event) =>
            event.currentTarget.matches(":focus-visible") &&
            onRead({ id, day: last })
          }
          onBlur={() => onRead(null)}
          // A finger is here for the days. A mouse has read them already.
          onClick={(event) =>
            (event.nativeEvent as globalThis.PointerEvent).pointerType ===
              "mouse" && onPress()
          }
        >
          <Days days={days} active={day} />
        </div>
      ) : (
        <span />
      )}
      <div className={serviceClass.numbers}>
        <span className={serviceClass.uptime}>
          {uptime === null ? (
            <>
              <span aria-hidden="true">–</span>
              <span className="sr-only">Uptime not known</span>
            </>
          ) : (
            uptime
          )}
        </span>{" "}
        <span className={cx(serviceClass.state, STATE_TEXT[state])}>
          {stateWord(state, service.durationMs)}
        </span>
      </div>
    </div>
  );
}

function Name({ state, name }: { state: KnownState; name: string }) {
  return (
    <>
      <i
        aria-hidden="true"
        className={cx(serviceClass.square, STATE_SQUARE[state])}
      />
      <span className={serviceClass.nameText}>{name}</span>
    </>
  );
}

const Days = memo(function Days({
  days,
  active,
}: {
  days: Service["days"];
  active: number | null;
}) {
  return days.map((day, index) => {
    const down = downShare(day);
    return (
      <i
        key={day.at}
        aria-hidden="true"
        className={serviceClass.day}
        data-active={index === active || undefined}
      >
        {down === null ? (
          <u className={serviceClass.notChecked} />
        ) : (
          <>
            {down > 0 ? (
              <u
                className={serviceClass.downPart}
                style={{ height: `${down * 100}%` }}
              />
            ) : null}
            <u className={serviceClass.upPart} />
          </>
        )}
      </i>
    );
  });
});

function Placeholder() {
  return (
    <div role="status">
      <span className="sr-only">Loading the services</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className={serviceClass.waiting}>
          <span className={serviceClass.loadingName} />
          <span className={serviceClass.loading} />
        </div>
      ))}
    </div>
  );
}
