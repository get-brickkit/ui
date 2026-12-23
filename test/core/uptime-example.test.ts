import { expect, it } from "vitest";
import { DAY, statusOf, uptimeText } from "~registry/core/uptime";
import { FIRST_UPTIME_AT, uptimeAt } from "~registry/core/uptime-example";

const MINUTE = 60_000;
const origin = 1_798_000_123_456;
const after = (minutes: number) => uptimeAt(origin + minutes * MINUTE, origin);
const headline = (minutes: number) => {
  const { services, now } = after(minutes);
  return statusOf(services, now).headline;
};

it("begins with payments that do not answer, comes back, and fails again", () => {
  expect(headline(0)).toBe("Payments is down");
  expect(headline(5)).toBe("Payments is down");
  expect(headline(6)).toBe("Everything is up");
  expect(headline(40)).toBe("Payments is down");
});

it("ends an incident with the outage, and adds the next one", () => {
  expect(after(0).incidents[0]).toMatchObject({ endedAt: null });
  expect(after(0).incidents[0]!.steps).toHaveLength(4);
  const [over] = after(6).incidents;
  expect(over!.endedAt! - over!.startedAt).toBe(10 * MINUTE);
  expect(over!.steps.at(-1)).toMatchObject({ text: "Up again" });
  expect(after(40).incidents).toHaveLength(3);
});

it("has no step and no check from later, and downtime that adds up", () => {
  for (const minutes of [0, 1, 7, 39, 50, 700]) {
    const { now, services, incidents } = after(minutes);
    for (const each of services) {
      expect(each.checkedAt!).toBeLessThanOrEqual(now);
      expect(now - each.checkedAt!).toBeLessThan(each.everyMs);
      expect(each.days).toHaveLength(90);
    }
    for (const { at } of incidents.flatMap(({ steps }) => steps)) {
      expect(at).toBeLessThanOrEqual(now);
    }
  }
  const { services } = uptimeAt(FIRST_UPTIME_AT, FIRST_UPTIME_AT);
  expect(services.map(({ days }) => uptimeText(days))).toEqual([
    "99.96%",
    "99.98%",
    "99.97%",
    "99.99%",
    "100%",
    "100%",
  ]);
});

it("puts an outage into the day that it was in, also over midnight", () => {
  const midnight = Math.ceil(origin / DAY) * DAY;
  const looked = midnight - 5 * MINUTE;
  const bars = (now: number) =>
    uptimeAt(now, looked)
      .services[0]!.days.slice(-2)
      .map(({ downMs }) => downMs / MINUTE);
  expect(bars(looked)).toEqual([0, 4.2]);
  // Down from 23:50:48 to 00:00:48.
  expect(bars(midnight + 30_000)).toEqual([9.2, 0.5]);
  expect(bars(midnight + 10 * MINUTE)).toEqual([9.2, 0.8]);
});
