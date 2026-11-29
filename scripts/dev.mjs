import fs from "node:fs/promises";
import { context } from "esbuild";

await fs.mkdir("dev-dist", { recursive: true });
const build = await context({
  entryPoints: ["preview/main.tsx"],
  bundle: true,
  platform: "browser",
  target: "es2020",
  format: "esm",
  outfile: "dev-dist/preview.js",
  sourcemap: true,
  loader: { ".css": "css" },
});
await build.watch();
const server = await build.serve({ servedir: ".", host: "127.0.0.1", port: 4173 });
console.log(`Participate preview: http://${server.host}:${server.port}/preview/`);
