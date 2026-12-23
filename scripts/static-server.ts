/*
 * Serves a folder the way static hosts do: `/docs/x` answers with
 * `docs/x.html`, and an unknown address with `404.html` and status 404.
 *
 *   bun scripts/static-server.ts dist/client 5291
 */
import { existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";

/** Null for an address like `/%E0`, which stands for no text. */
function decoded(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return null;
  }
}

/**
 * On any free port, unless you name one. The address is a number and not
 * `localhost`, which can lead to somebody else's server on the same port.
 */
export function serveStatic(dir: string, port = 0) {
  const file = (path: string) => {
    const full = join(dir, normalize(path));
    return full.startsWith(dir) && existsSync(full) && statSync(full).isFile()
      ? Bun.file(full)
      : null;
  };
  return Bun.serve({
    hostname: "127.0.0.1",
    port,
    fetch(request) {
      const path = decoded(new URL(request.url).pathname);
      const found =
        path === null
          ? null
          : (file(path === "/" ? "/index.html" : path) ?? file(`${path}.html`));
      if (found) return new Response(found);
      const missing = file("/404.html");
      return new Response(missing ?? "Not found", {
        status: 404,
        headers: missing ? { "content-type": "text/html" } : {},
      });
    },
  });
}

if (import.meta.main) {
  const [dir = "dist/client", port = "5291"] = process.argv.slice(2);
  const server = serveStatic(join(process.cwd(), dir), Number(port));
  console.log(server.url.origin);
}
