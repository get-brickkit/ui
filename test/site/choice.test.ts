import { afterEach, expect, it, vi } from "vitest";
import { headingScript } from "@/lib/choice";

afterEach(() => {
  document.documentElement.removeAttribute("data-framework");
  document.body.innerHTML = "";
  location.hash = "";
});

const both = `<article data-version="react"><h2 id="add">React</h2></article>
<article data-version="effect"><h2 id="add">Effect</h2></article>`;

// Chromium also follows the late font by itself here, so a browser check
// would not notice when the script does nothing.
it.each([
  ["a page with versions", "effect", both, "Effect"],
  ["a visitor without a choice", null, both, "React"],
  [
    "a page that is the same in both",
    "effect",
    '<h2 id="add">Both</h2>',
    "Both",
  ],
])(
  "goes to the heading, and again after the font, for %s",
  async (_, chosen, html, to) => {
    if (chosen) document.documentElement.dataset.framework = chosen;
    document.body.innerHTML = html;
    location.hash = "#add";
    let loaded = () => {};
    const ready = new Promise<void>((done) => (loaded = done));
    Object.defineProperty(document, "fonts", {
      value: { ready },
      configurable: true,
    });
    const seen: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      seen.push(this.textContent!);
    });
    new Function(headingScript)();
    expect(seen).toEqual([to]);
    loaded();
    await ready;
    await Promise.resolve();
    expect(seen).toEqual([to, to]);
  },
);
