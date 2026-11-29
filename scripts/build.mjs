import fs from "node:fs";
import { execSync } from "node:child_process";
import { build } from "esbuild";

const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));
const commit = (() => { try { return execSync("git rev-parse --short=12 HEAD", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } })();
const moduleVersion = process.env.MFE_MODULE_VERSION || packageJson.version || "0.0.0";
const buildVersion = process.env.MFE_BUILD_VERSION || `${moduleVersion}${commit ? `+${commit}` : "+local"}`;

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "browser",
  target: "es2020",
  format: "iife",
  globalName: "ParticipateAppMfeBundle",
  outfile: "dist/mfe-participate.js",
  sourcemap: "external",
  minify: process.env.NODE_ENV !== "development",
  loader: { ".css": "text" },
  define: {
    __MFE_BUILD_VERSION__: JSON.stringify(buildVersion),
    __MFE_BUILD_COMMIT__: JSON.stringify(commit),
    __MFE_MODULE_VERSION__: JSON.stringify(moduleVersion),
  },
});
