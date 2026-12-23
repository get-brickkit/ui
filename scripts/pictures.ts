import type { Page } from "playwright";

/** What somebody can see is different in two screenshots, or null. `page` does the work. */
export async function pictureDifference(
  page: Page,
  one: Buffer,
  other: Buffer,
): Promise<string | null> {
  if (one.equals(other)) return null;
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
      if (a!.width !== b!.width || a!.height !== b!.height) {
        return "in size";
      }
      const [left, right] = [a!.data, b!.data];
      const places: number[] = [];
      for (let index = 0; index < left.length; index += 4) {
        // Linux smooths the edge of a letter by up to 3 of 255 more or less.
        const seen = [0, 1, 2].some(
          (part) => Math.abs(left[index + part]! - right[index + part]!) > 4,
        );
        if (seen) places.push(index / 4);
      }
      const [first] = places;
      if (first === undefined) return null;
      const [was, is] = [a!, b!].map(({ data }) =>
        data.slice(first * 4, first * 4 + 3).join(),
      );
      return `by ${places.length} pixels, the first at ${first % a!.width},${Math.floor(first / a!.width)}: rgb(${was}) and rgb(${is})`;
    },
    [one, other].map((each) => each.toString("base64")),
  );
}
