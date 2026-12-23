import type { Page } from "playwright";
import {
  away,
  item,
  redraw,
  settle,
  swipeFrom as swipe,
  type Scenario,
} from "./scenarios";

/* What people do with the uptime items and their kit, beside `scenarios.ts`. */

const parts = (page: Page) => {
  const list = page.locator("[data-brick=service-list]");
  return {
    banner: page.locator("[data-brick=status-banner]"),
    list,
    services: list.locator("[data-service]"),
    names: async () =>
      (await list.locator("[data-service]").allInnerTexts()).join(", "),
    days: (name: string) =>
      list.getByRole("slider", { name: `Days of ${name}` }),
    chart: page.locator("[data-brick=response-chart]"),
    focused: () =>
      page.evaluate(
        () =>
          document.activeElement?.getAttribute("aria-label") ??
          (document.activeElement as HTMLElement).innerText,
      ),
  };
};
type Props = { services: Array<{ id: string } & Record<string, unknown>> };
const change = async (
  page: Page,
  changes: Record<string, Record<string, unknown>>,
  more: Record<string, unknown> = {},
) => {
  await page.evaluate(
    ([all, others]) => {
      const props = window.initialProps as Props;
      window.redraw({
        ...props,
        ...others,
        services: props.services.map((each) => ({ ...each, ...all[each.id] })),
      });
    },
    [changes, more] as const,
  );
  await settle(page);
};
const dots = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector("canvas")!;
    const { width, height } = canvas;
    // From a copy, because reading the canvas itself changes how it is drawn.
    const copy = new OffscreenCanvas(width, height).getContext("2d")!;
    copy.drawImage(canvas, 0, 0);
    const { data } = copy.getImageData(0, 0, width, height);
    const box = canvas.getBoundingClientRect();
    const range = document.createRange();
    const words = [...document.querySelectorAll("[data-words]")].flatMap(
      (each) => {
        range.selectNodeContents(each);
        return [...range.getClientRects()];
      },
    );
    let all = 0;
    let behind = 0;
    for (let index = 0; index < width * height; index++) {
      if (data[index * 4 + 3]! === 0) continue;
      all++;
      const x = box.left + ((index % width) + 0.5) * 4;
      const y = box.top + (Math.floor(index / width) + 0.5) * 4;
      if (
        words.some(
          (each) =>
            x > each.left && x < each.right && y > each.top && y < each.bottom,
        )
      ) {
        behind++;
      }
    }
    return { all, behind, colour: getComputedStyle(canvas).color };
  });

export const UPTIME_SCENARIOS: Scenario[] = [
  {
    name: "a service opens in its place, and the keys walk through them",
    at: item("uptime-kit", "paused"),
    async run({ page, expect }) {
      const { services, list, chart, focused } = parts(page);
      const labels = async () => chart.getAttribute("aria-label");
      expect((await labels()) === "Response time of Payments", "not Payments");
      await services.first().focus();
      await page.keyboard.press("ArrowDown");
      expect((await focused()) === "Search", `Down goes to ${await focused()}`);
      await page.keyboard.press("Enter");
      await settle(page);
      expect((await labels()) === "Response time of Search", "not Search");
      expect((await chart.count()) === 1, "two services are open");
      await chart.getByText("to answer, which is slow").waitFor();
      await page.keyboard.press("Escape");
      await settle(page);
      expect((await chart.count()) === 0, "Escape did not close it");
      expect((await focused()) === "Search", "the focus went away");
      // All of the row can be pressed, and not only the name.
      const box = (await list.getByText("100%").first().boundingBox())!;
      await page.mouse.click(box.x + 4, box.y + 4);
      await settle(page);
      expect((await labels()) === "Response time of Sign in", "the number");
      await away(page);
    },
  },
  {
    name: "services keep their places while the keys go through them",
    at: item("service-list", "trouble"),
    async run({ page, expect }) {
      const { services, names } = parts(page);
      await services.first().focus();
      await page.keyboard.press("Tab");
      const before = await names();
      await change(page, { images: { state: "down" } });
      await page.keyboard.press("Tab");
      await settle(page);
      expect((await names()) === before, `they moved: ${await names()}`);
      await services.first().evaluate(() => {
        (document.activeElement as HTMLElement).blur();
      });
      await settle(page);
      expect((await names()) !== before, "they never move");
    },
  },
  {
    name: "fewer days come in while one is read",
    at: item("service-list", "trouble"),
    async run({ page, expect }) {
      const payments = parts(page).days("Payments");
      await payments.focus();
      await page.keyboard.press("PageDown");
      const { days } = await page.evaluate(
        () => (window.initialProps as Props).services[0]!,
      );
      await change(page, { payments: { days: (days as unknown[]).slice(-7) } });
      expect(
        (await payments.getAttribute("aria-valuenow")) === "7",
        "it does not go to the last day",
      );
    },
  },
  {
    name: "a day is read out by the pointer, the keys and a screen reader",
    at: item("service-list", "trouble"),
    async run({ page, expect }) {
      const { list, days } = parts(page);
      const payments = days("Payments");
      const box = (await payments.boundingBox())!;
      // 55 days ago is the 35th of 90.
      await page.mouse.move(box.x + (box.width * 34.5) / 90, box.y + 10);
      await list
        .getByText(/: down for 38 minutes$/)
        .first()
        .waitFor();
      await away(page);
      await list.getByText("The last 90 days").waitFor();
      const says = () => payments.getAttribute("aria-valuetext");
      await payments.focus();
      await page.keyboard.press("End");
      expect(/down for 4 minutes/.test((await says())!), (await says())!);
      for (let week = 0; week < 4; week++)
        await page.keyboard.press("PageDown");
      await settle(page);
      expect(/down for 2 minutes/.test((await says())!), (await says())!);
      await list
        .getByText((await says())!)
        .first()
        .waitFor();
      await days("Images").focus();
      await page.keyboard.press("Home");
      await settle(page);
      expect(
        (await days("Images").getAttribute("aria-valuetext"))!.endsWith(
          ": not checked",
        ),
        "a day that nobody checked has another text",
      );
      await page.keyboard.press("Tab");
      await page.evaluate(() => (document.activeElement as HTMLElement).blur());
      await list.getByText("The last 90 days").waitFor();
    },
  },
  {
    name: "a finger reads the days beside the service, and still scrolls",
    at: item("uptime-kit", "paused"),
    phone: true,
    async run({ page, expect }) {
      const { list, days, services, chart } = parts(page);
      await days("Orders API").scrollIntoViewIfNeeded();
      const box = (await days("Orders API").boundingBox())!;
      const x = box.x + (box.width * 72.5) / 90;
      await page.touchscreen.tap(x, box.y + 12);
      // In the row, because the head of the list can be out of view.
      const read = list.getByText(/: down for 4 minutes$/);
      await read.last().waitFor();
      expect(await read.last().isVisible(), "the day is not shown in the row");
      expect(
        (await services.nth(3).getAttribute("aria-expanded")) === "false",
        "reading a day opened the service",
      );
      const before = await page.evaluate(() => scrollY);
      await swipe(page, x, box.y + 12, -200);
      await page.waitForTimeout(700);
      expect(
        (await page.evaluate(() => scrollY)) > before + 60,
        "a finger on the days does not move the page",
      );
      await page.evaluate(() => scrollTo(0, 0));
      await services.nth(3).tap();
      await settle(page);
      expect(
        (await chart.getAttribute("aria-label")) ===
          "Response time of Orders API",
        "a tap on the name did not open the service",
      );
    },
  },
  {
    name: "the order holds still while somebody is in the list",
    at: item("service-list", "up"),
    async run({ page, expect }) {
      const { services, names } = parts(page);
      const before = await names();
      expect(before.startsWith("Storefront"), before);
      await services.nth(2).hover();
      await page.waitForTimeout(150);
      await change(page, { images: { state: "down" } });
      expect((await names()) === before, `it became ${await names()}`);
      await away(page);
      await settle(page);
      expect((await names()).startsWith("Images"), `then ${await names()}`);
    },
  },
  {
    name: "a sentence that changes is said once, and the time goes on in silence",
    at: item("status-banner", "up"),
    clock: true,
    async run({ page, expect }) {
      const { banner } = parts(page);
      await page.evaluate(() => {
        const said: string[] = [];
        (window as unknown as { said: string[] }).said = said;
        const live = document.querySelector("[role=status]")!;
        new MutationObserver(() => said.push(live.textContent!)).observe(live, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      });
      const now = await page.evaluate(() => Date.now());
      const fresh = { checkedAt: now + 60_000 };
      await change(
        page,
        {
          ...Object.fromEntries(
            ["storefront", "orders", "search", "sign-in", "images"].map(
              (id) => [id, fresh],
            ),
          ),
          payments: { ...fresh, state: "down", since: now - 5000 },
        },
        { now: undefined, lastOutageAt: null },
      );
      await page.clock.runFor(100);
      await banner.getByText("For 5s.").waitFor();
      await page.clock.runFor(10_000);
      await banner.getByText("For 15s.").waitFor();
      const said = await page.evaluate(
        () => (window as unknown as { said: string[] }).said,
      );
      expect(
        said.length > 0 && said.every((each) => each === "Payments is down"),
        `it said ${said.join(" / ")}`,
      );
      expect(said.length < 3, `it said it ${said.length} times`);
    },
  },
  {
    name: "nobody hears that everything is up once the checks stop",
    at: item("status-banner", "up"),
    clock: true,
    async run({ page }) {
      const { banner } = parts(page);
      const now = await page.evaluate(() => Date.now());
      const all = ["storefront", "orders", "payments", "search", "sign-in"];
      await change(
        page,
        Object.fromEntries(
          [...all, "images"].map((id) => [id, { checkedAt: now }]),
        ),
        { now: undefined },
      );
      await page.clock.runFor(1000);
      await banner.getByText("Everything is up").waitFor();
      await page.clock.runFor(92_000);
      await banner.getByText("We cannot tell right now").waitFor();
      await banner.getByText("The last check was 1m 33s ago.").waitFor();
    },
  },
  {
    name: "the dots are beside the words, in the colour of the state",
    at: item("status-banner", "down"),
    async run({ page, expect }) {
      await page.waitForTimeout(300);
      const down = await dots(page);
      expect(down.all > 200, `${down.all} dots`);
      expect(down.behind === 0, `${down.behind} dots are behind the words`);
      // On a phone the words are nearly as wide as the banner.
      await page.setViewportSize({ width: 390, height: 900 });
      await page.waitForTimeout(300);
      const narrow = await dots(page);
      expect(narrow.all > 20, `${narrow.all} dots on a phone`);
      expect(narrow.behind === 0, `${narrow.behind} are behind the words`);
      await page.setViewportSize({ width: 1280, height: 1500 });
      await change(page, {
        payments: { state: "up" },
        search: { state: "up" },
      });
      await page.waitForTimeout(300);
      const up = await dots(page);
      expect(up.colour !== down.colour, "the colour is the same");
      expect(up.all > 20 && up.all < down.all, `${up.all} dots when all is up`);
      expect(up.behind === 0, `${up.behind} are behind the words`);
      await redraw(page, {});
      await page.waitForTimeout(300);
    },
  },
];
