/** Serves the JSON files kept in one file. Used by check-install.ts. */
const [file, port] = process.argv.slice(2);
const site = (await Bun.file(file!).json()) as Record<string, unknown>;
Bun.serve({
  hostname: "127.0.0.1",
  port: Number(port),
  fetch(request) {
    const value = site[new URL(request.url).pathname.replace("/r/", "")];
    return value === undefined
      ? new Response("Not found", { status: 404 })
      : Response.json(value);
  },
});
console.log("ready");
export {};
