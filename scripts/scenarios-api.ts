import type { Page } from "playwright";
import type { Scenario } from "./scenarios";

/* What people do with the API items, beside `scenarios.ts`. */

const item = (name: string, state: string) => ({ item: name, state });
const away = (page: Page) => page.mouse.move(2, 2);

const parts = (page: Page) => {
  const list = page.locator("[data-brick=endpoint-list]");
  const form = page.locator("[data-brick=request-form]");
  const answer = page.locator("[data-brick=response-viewer]");
  return {
    list,
    search: list.getByRole("searchbox", { name: "Find an endpoint" }),
    endpoints: list.locator("[data-endpoint]"),
    form,
    field: (name: string) => form.getByLabel(name, { exact: true }),
    send: form.getByRole("button", { name: "Send", exact: true }),
    code: page.locator("[data-brick=code-samples] pre"),
    answer,
    focused: () =>
      page.evaluate(
        () =>
          document.activeElement?.getAttribute("aria-label") ??
          document.activeElement?.textContent ??
          "",
      ),
  };
};

const types = (page: Page, name: string) => ({
  copy: page.getByRole("button", { name: `Copy type ${name}`, exact: true }),
  kind: page.getByRole("combobox", {
    name: `Kind of type for ${name}`,
    exact: true,
  }),
  copied: () => page.evaluate(() => navigator.clipboard.readText()),
});

export const API_SCENARIOS: Scenario[] = [
  {
    name: "an endpoint is found and opened with the keys alone",
    at: item("endpoint-list", "open"),
    async run({ page, expect }) {
      const { search, endpoints, list, focused } = parts(page);
      await page.keyboard.press("/");
      expect((await focused()) === "Find an endpoint", "/ did not go there");
      expect((await search.inputValue()) === "", "the / was typed as well");
      await page.keyboard.type("order get");
      expect(
        (await endpoints.count()) === 2,
        `${await endpoints.count()} endpoints are left`,
      );
      expect(
        (await list.locator("mark").count()) > 0,
        "nothing that was found is marked",
      );
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      expect(
        (await list.locator("[aria-current]").innerText()).includes(
          "/orders/{id}",
        ),
        "the second one did not open",
      );
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowUp");
      expect((await focused()) === "Find an endpoint", "Up does not go back");
      // Enter opens the only one that is left, and none of several.
      const open = () => list.locator("[aria-current]");
      await search.fill("order");
      await search.press("Enter");
      await search.fill("");
      expect(
        (await open().innerText()).includes("/orders/{id}"),
        "Enter opened one of several",
      );
      await search.fill("refund");
      await search.press("Enter");
      expect(
        (await open().innerText()).includes("/refund"),
        "Enter did not open the only one",
      );
      expect((await focused()) === "Find an endpoint", "the search lost focus");
      await search.fill("nothing like this");
      await search.press("Enter");
      await list.getByText("No endpoint matches").waitFor();
      // A slash in a field is a slash.
      await search.fill("");
      await page.keyboard.type("/ref");
      expect((await search.inputValue()) === "/ref", "the slash is missing");
      await away(page);
    },
  },
  {
    name: "a mistake is named, gets the focus, and goes when it is fixed",
    at: item("request-form", "wrong"),
    async run({ page, expect }) {
      const { form, field, send, focused } = parts(page);
      const mistakes = form.locator("[id$=-error]");
      expect((await mistakes.count()) === 0, "it complains before a try");
      await send.click();
      expect((await mistakes.count()) === 2, "there are not two mistakes");
      expect((await focused()) === "customerId", `it is at ${await focused()}`);
      expect(
        (await field("items 1 quantity").getAttribute("aria-invalid")) ===
          "true",
        "the wrong field is not marked as such",
      );
      await field("customerId").fill("cus_1");
      await field("items 1 quantity").fill("3");
      expect((await mistakes.count()) === 0, "a fixed mistake is still there");
      await field("customerId").fill("");
      await page.keyboard.press("ControlOrMeta+Enter");
      await form.getByText("This is required.").waitFor();
      expect((await focused()) === "customerId", "the keys did not send");
      await away(page);
    },
  },
  {
    name: "items are added and removed, and a field is left out",
    at: item("request-form", "ready"),
    async run({ page, expect }) {
      const { form, field, focused } = parts(page);
      await form.getByRole("button", { name: "Add another: items" }).click();
      await field("items 2 sku").fill("CUP-1");
      await form
        .getByRole("button", { name: "Remove item 1 of items" })
        .click();
      expect(
        (await focused()) === "Add another: items",
        `the focus went to ${await focused()}`,
      );
      expect(
        (await field("items 1 sku").inputValue()) === "CUP-1",
        "the wrong item went away",
      );
      const express = form.getByRole("switch", { name: "express" });
      await form.getByRole("button", { name: "Leave out: express" }).click();
      await form.getByText("Left out").waitFor();
      await express.press("Space");
      expect(
        (await express.getAttribute("aria-checked")) === "true",
        "the switch is not on",
      );
      await field("currency").selectOption("INR");
      await away(page);
    },
  },
  {
    name: "the body goes to JSON and back, and never gets lost",
    at: item("request-form", "ready"),
    async run({ page, expect }) {
      const { form, field } = parts(page);
      const way = (name: string) => form.getByRole("radio", { name }).click();
      await field("note").fill('say "hi"');
      await way("JSON");
      const text = form.getByRole("textbox", { name: "Body" });
      const written = JSON.parse(await text.inputValue()) as { note: string };
      expect(written.note === 'say "hi"', "the note is another one");
      await text.fill('{"customerId": 3, "more": true}');
      await way("Form");
      await form.getByText("The form has no fields for all of this.").waitFor();
      expect(
        (await text.inputValue()).includes("more"),
        "what was written is gone",
      );
      await text.fill(JSON.stringify({ ...written, note: "back" }));
      await way("Form");
      expect((await field("note").inputValue()) === "back", "it is not back");
      await away(page);
    },
  },
  {
    name: "a field that is pointed at is marked, and nothing moves",
    at: item("request-form", "ready"),
    async run({ page, expect }) {
      const { form, field } = parts(page);
      const marked = form.locator("[data-marked]");
      const height = () => form.evaluate((each) => each.clientHeight);
      const before = await height();
      await form.getByText("Who the order is for.").hover();
      expect((await marked.count()) === 1, "it is not marked");
      await away(page);
      expect((await marked.count()) === 0, "it stays marked");
      await field("note").focus();
      expect((await marked.count()) === 1, "the focus does not mark it");
      expect((await height()) === before, "the form changed its height");
    },
  },
  {
    name: "a form on a phone, with a finger",
    at: item("request-form", "items"),
    phone: true,
    async run({ page, expect }) {
      const { form, field } = parts(page);
      await form.getByRole("button", { name: "Remove item 2 of items" }).tap();
      await form.getByRole("switch", { name: "express" }).tap();
      await field("note").fill("by hand");
      const wide = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(wide <= 0, `the page is ${wide}px too wide`);
      await page.evaluate(() => scrollTo(0, 0));
    },
  },
  {
    name: "a language is found with the keys alone, and its code is copied as it is",
    at: item("code-samples", "curl"),
    async run({ page, expect }) {
      const { code } = parts(page);
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      const language = page.getByRole("combobox", {
        name: "Language",
        exact: true,
      });
      const copy = page.getByRole("button", { name: "Copy the code" });
      const places = async () => [
        await language.boundingBox(),
        await copy.boundingBox(),
      ];
      const before = JSON.stringify(await places());
      await language.focus();
      await page.keyboard.press("Enter");
      const options = page.getByRole("option");
      await options.first().waitFor();
      expect((await options.count()) === 10, `${await options.count()} there`);
      const { focused } = parts(page);
      expect(
        (await focused()) === "Find a language",
        `the focus is at ${await focused()}`,
      );
      await page.keyboard.type("nothing like this");
      await page.getByText("Nothing found").waitFor();
      // The name that people know it by is found too.
      await page
        .getByRole("combobox", { name: "Find a language" })
        .fill("node");
      await page.getByRole("option", { name: "TypeScript" }).waitFor();
      expect((await options.count()) === 1, "others are there as well");
      await page
        .getByRole("combobox", { name: "Find a language" })
        .fill("PYTH");
      await page.getByRole("option", { name: "Python" }).waitFor();
      await page.keyboard.press("Enter");
      await code.getByText("requests").first().waitFor();
      await options.first().waitFor({ state: "detached" });
      expect((await focused()) === "Language", "the focus did not go back");
      expect(
        JSON.stringify(await places()) === before,
        "something moved with the language",
      );
      await copy.click();
      await page
        .getByRole("status")
        .getByText("Copied", { exact: true })
        .waitFor({ state: "attached" });
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied === (await code.innerText()), "it copied something else");
      await page
        .getByRole("status")
        .getByText("Copied", { exact: true })
        .waitFor({ state: "detached", timeout: 3000 });
      await away(page);
    },
  },
  {
    name: "a body folds and opens, and its headers too",
    at: item("response-viewer", "answer"),
    async run({ page, expect }) {
      const { answer } = parts(page);
      const items = answer.getByRole("button", { name: /^items/ });
      await items.click();
      expect(
        (await answer.getByText("PLT-024").count()) === 0,
        "the items are still open",
      );
      await answer.getByText('"EUR"').waitFor();
      await items.press("Enter");
      await answer.getByText("PLT-024").waitFor();
      await answer.getByText("Headers 3").click();
      await answer.getByText("req_58232").waitFor();
      await answer.getByText("customerId").hover();
      expect(
        (await answer.locator("[data-marked]").count()) === 1,
        "the field is not marked",
      );
    },
  },
  {
    name: "a large body comes in parts",
    at: { item: "response-viewer", worst: "20000 values" },
    async run({ page, expect }) {
      const { answer } = parts(page);
      const rows = answer
        .getByRole("group", { name: "Body" })
        .locator("> div > div");
      expect((await rows.count()) === 300, `${await rows.count()} rows`);
      await answer.getByRole("button", { name: "Show more" }).click();
      expect((await rows.count()) === 1800, `${await rows.count()} rows`);
      // With the last rows the button goes, and the body takes the focus.
      await page.evaluate(() => {
        const props = window.initialProps as { response: object };
        const body = JSON.stringify(Array.from({ length: 400 }, () => 1));
        window.redraw({ response: { ...props.response, body } });
      });
      expect((await rows.count()) === 300, "another answer shows all of it");
      await answer.getByRole("button", { name: "Show more" }).click();
      expect((await rows.count()) === 401, `${await rows.count()} rows`);
      const { focused } = parts(page);
      expect((await focused()) === "Body", `it is at ${await focused()}`);
      await page.evaluate(() => scrollTo(0, 0));
    },
  },
  {
    name: "a schema opens level by level",
    at: item("schema-viewer", "object"),
    async run({ page, expect }) {
      const card = page.getByRole("button", { name: /Card/ });
      expect((await page.getByText("last4").count()) === 0, "it starts open");
      await card.click();
      await page.getByText("last4").waitFor();
      expect(
        (await card.getAttribute("aria-expanded")) === "true",
        "it does not say that it is open",
      );
      await card.press("Enter");
      await page.getByRole("button", { name: /^items/ }).press("Enter");
      expect((await page.getByText("For one").count()) === 0, "items is open");
      await away(page);
    },
  },
  {
    name: "a type is copied with one step, for the kind that is chosen",
    at: item("copy-type", "one"),
    async run({ page, expect }) {
      const { copied, kind, copy } = types(page, "Order");
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      const place = async () => JSON.stringify(await copy.boundingBox());
      const before = await place();
      await copy.click();
      expect(
        (await copied()).startsWith("export type Order = {"),
        `it copied ${await copied()}`,
      );
      expect((await place()) === before, "the button moved");
      // Choosing another kind copies it as well.
      await kind.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("option", { name: "Zod" }).waitFor();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes(
          "z.infer<typeof Order>",
        ),
      );
      expect((await kind.innerText()) === "Zod", "it does not say Zod");
      expect((await place()) === before, "the button moved with the kind");
      await kind.click();
      await page.getByRole("option", { name: "TypeBox" }).click();
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes("Static<typeof Order>"),
      );
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await copy.press("Enter");
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes("Static<typeof Order>"),
      );
      await page.getByRole("option").first().waitFor({ state: "detached" });
      await page
        .getByRole("status")
        .getByText("Copied", { exact: true })
        .waitFor({ state: "detached", timeout: 5000 });
      await away(page);
    },
  },
  {
    name: "the kind of type is the same for what goes in and what comes out",
    at: item("api-kit", "ready"),
    async run({ page, expect }) {
      const { list, answer } = parts(page);
      const input = types(page, "NewOrder");
      const output = types(page, "Order");
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await output.kind.click();
      await page.getByRole("option", { name: "Effect Schema" }).click();
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes("const Order = Schema"),
      );
      expect(
        (await input.kind.innerText()) === "Effect Schema",
        "the input has another kind",
      );
      await input.copy.click();
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes(
          "const NewOrder = Schema",
        ),
      );
      // It answers with nothing when all is well.
      await list
        .getByRole("button", { name: "DELETE /orders/{id}", exact: true })
        .click();
      const params = types(page, "CancelOrderParams");
      expect(
        (await params.kind.innerText()) === "Effect Schema",
        "another endpoint has another kind",
      );
      expect(
        (await answer.locator("[data-brick=copy-type]").count()) === 0,
        "there is a button for an answer without a body",
      );
      await page.getByRole("option").first().waitFor({ state: "detached" });
      await away(page);
    },
  },
  {
    name: "a request goes out once, and its answer lands on its endpoint",
    at: item("api-kit", "ready"),
    clock: true,
    async run({ page, expect }) {
      const { form, answer, code, list } = parts(page);
      const open = (path: string) =>
        list.getByRole("button", { name: path, exact: true }).click();
      await form.getByLabel("customerId", { exact: true }).fill("cus_9");
      await code.getByText('"cus_9"').waitFor();
      const send = form.getByRole("button", { name: /^Send/ });
      await send.click();
      await answer.getByRole("status").getByText("Waiting").waitFor({
        state: "attached",
      });
      expect(
        (await send.getAttribute("aria-disabled")) === "true",
        "it can be sent again",
      );
      // Somebody goes on while the server thinks.
      await open("GET /products");
      await answer.getByText("Send the request to see the answer").waitFor();
      await page.clock.runFor(2000);
      expect(
        (await answer.getByText("201").count()) === 0,
        "the answer of another endpoint shows",
      );
      await open("POST /orders");
      await answer.getByText("201", { exact: true }).waitFor();
      await answer.getByText('"cus_9"').waitFor();
      expect(
        (await form.getByLabel("customerId", { exact: true }).inputValue()) ===
          "cus_9",
        "what was typed is gone",
      );
      await form.getByText("Who the order is for.").hover();
      expect(
        (await page.locator("[data-marked]").count()) === 3,
        "the field is not marked in the form, the code and the answer",
      );
    },
  },
  {
    name: "a server that refuses says why, in the kit",
    at: item("api-kit", "ready"),
    clock: true,
    async run({ page }) {
      const { form, answer, list } = parts(page);
      await list
        .getByRole("button", { name: "GET /orders/{id}", exact: true })
        .click();
      await form.getByLabel("id", { exact: true }).fill("../../x");
      await page.keyboard.press("ControlOrMeta+Enter");
      await page.clock.runFor(2000);
      await answer.getByText("404", { exact: true }).waitFor();
      await answer.getByText("There is no order ../../x.").waitFor();
      await away(page);
    },
  },
  {
    name: "a filter and a request change every panel of the requests kit",
    at: item("requests-kit", "paused"),
    async run({ page, expect }) {
      const log = page.locator("[data-brick=request-log]");
      const filters = page.locator("[data-brick=filter-panel]");
      await filters.getByRole("checkbox", { name: /Server error/ }).click();
      await page
        .locator("[data-brick=metric-card]")
        .first()
        .getByText("100.0%", { exact: true })
        .waitFor();
      const row = log.getByRole("option").nth(2);
      const route = (await row.innerText()).split("\n")[3]!;
      await row.click();
      await page
        .locator("[data-brick=trace-waterfall] h2")
        .getByText(route)
        .waitFor();
      await page
        .locator("[data-brick=request-details]")
        .getByText("Logs", { exact: true })
        .waitFor();
      await log.getByRole("button", { name: "Clear filters" }).click();
      const title = await log.getByRole("heading").innerText();
      expect(/ (\d+) of \1$/.test(title), title);
      await away(page);
    },
  },
  {
    name: "the requests kit moves on, and stops when it is paused",
    at: item("requests-kit", "paused"),
    async run({ page, expect }) {
      const title = () =>
        page
          .locator("[data-brick=request-log] [role=option]")
          .first()
          .innerText();
      const before = await title();
      await page.evaluate(() => window.redraw({}));
      await page.waitForFunction(
        (was) =>
          document.querySelector<HTMLElement>(
            "[data-brick=request-log] [role=option]",
          )?.innerText !== was,
        before,
      );
      await page.evaluate(() => window.redraw({ paused: true }));
      await page.waitForTimeout(700);
      const held = await title();
      await page.waitForTimeout(3500);
      expect((await title()) === held, "it went on");
      // The two versions did not run at the same time of day.
      await page.evaluate(() =>
        document.getElementById("root")!.replaceChildren(),
      );
    },
  },
  {
    name: "Ctrl stands where ⌘ would",
    at: item("kbd", "group"),
    async run({ page, expect }) {
      const key = page.locator("#root kbd").first();
      const apple = await page.evaluate(() =>
        /Mac|iPhone|iPad/.test(navigator.platform),
      );
      const says = (await key.innerText()).trim();
      expect(says === (apple ? "Command" : "Ctrl"), `it says ${says}`);
    },
  },
];
