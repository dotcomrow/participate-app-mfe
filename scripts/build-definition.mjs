import fs from "node:fs/promises";

const packageJson = JSON.parse(await fs.readFile("package.json", "utf8"));
const manifest = JSON.parse(await fs.readFile("module.contract.json", "utf8"));
const moduleVersion = process.env.MFE_MODULE_VERSION || packageJson.version || "0.0.0";
const buildId = process.env.MFE_BUILD_VERSION || process.env.GITHUB_SHA || moduleVersion;
await fs.mkdir("dist/directus", { recursive: true });
await fs.copyFile("module.definition.json", "dist/module.definition.json");
await fs.copyFile("directus/cms-module.seed.json", "dist/directus/cms-module.seed.json");
await fs.writeFile("dist/module.contract.json", `${JSON.stringify({ ...manifest, identity: { ...manifest.identity, version: moduleVersion, buildId } }, null, 2)}\n`);
