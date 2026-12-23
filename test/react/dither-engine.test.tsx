import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useFrameLoop } from "@/lib/dither/motion";
import { DitherShader } from "@/lib/dither/shader";

// What we changed in our copy of dithercn's engine. See src/lib/dither/README.md.

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    () =>
      ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function everythingIsInView() {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      tell: IntersectionObserverCallback;
      constructor(tell: IntersectionObserverCallback) {
        this.tell = tell;
      }
      observe() {
        this.tell(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
}

it("starts and resumes with the time that has passed, and no jump", () => {
  let now = 1000;
  let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    tick = next;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const deltas: number[] = [];
  renderHook(() => useFrameLoop((_, delta) => void deltas.push(delta)));
  for (let frame = 0; frame < 4; frame++) act(() => tick((now += 16)));
  expect(deltas).toEqual([0.032, 0.032]);
});

it("leaves nothing behind when a field does not compile", () => {
  everythingIsInView();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const left = new Set<object>();
  const made = (kind: string) => {
    const object = { kind };
    left.add(object);
    return object;
  };
  const gl = {
    FRAGMENT_SHADER: "fragment",
    VERTEX_SHADER: "vertex",
    createShader: (kind: string) => made(kind),
    createProgram: () => made("program"),
    deleteShader: (each: object | null) => each && left.delete(each),
    deleteProgram: (each: object | null) => each && left.delete(each),
    getShaderParameter: (each: { kind: string }) => each.kind === "vertex",
    getShaderInfoLog: () => "syntax error",
    isContextLost: () => false,
    getExtension: () => null,
    shaderSource() {},
    compileShader() {},
  };
  const create = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(gl as never);
  render(<DitherShader field="not a field" animate={false} />);
  expect(create).toHaveBeenCalled();
  expect([...left]).toEqual([]);
});

it("draws every tone of its pattern, and blue noise has 257", () => {
  everythingIsInView();
  const sent = new Map<string, number>();
  const known: Record<string, unknown> = {
    getUniformLocation: (_: object, name: string) => name,
    uniform1f: (name: string, value: number) => sent.set(name, value),
    getExtension: () => null,
    isContextLost: () => false,
    // The engine paints a colour to read it.
    getImageData: () => ({ data: [0, 0, 0, 255] }),
  };
  const gl = new Proxy(known, {
    get: (all, name: string) => all[name] ?? (() => ({})),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    gl as never,
  );
  const field = "float field(vec2 uv, vec2 size, float time) { return uv.x; }";
  const drawn = (["blue-noise", "bayer8"] as const).map((matrix) => {
    const { unmount } = render(
      <DitherShader field={field} matrix={matrix} animate={false} />,
    );
    const levels = sent.get("u_levels");
    unmount();
    return levels;
  });
  expect(drawn).toEqual([257, 65]);
});
