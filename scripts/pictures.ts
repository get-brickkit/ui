import type { Page } from "playwright";

/** How many pixels of two screenshots are not the same. `page` does the work. */
export async function differingPixels(
  page: Page,
  one: Buffer,
  other: Buffer,
): Promise<number> {
  if (one.equals(other)) return 0;
  return page.evaluate(
    async (files) => {
      const [a, b] = await Promise.all(
        files.map(async (file) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${file}`)).blob(),
          );
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      if (a!.width !== b!.width || a!.height !== b!.height) return Infinity;
      const [left, right] = [a!, b!].map(
        ({ data }) => new Uint32Array(data.buffer),
      );
      return left!.reduce(
        (count, pixel, index) => count + (pixel === right![index] ? 0 : 1),
        0,
      );
    },
    [one, other].map((each) => each.toString("base64")),
  );
}
