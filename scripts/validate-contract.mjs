import { readFile } from "node:fs/promises";
import { assertValidModuleManifest } from "@dotcomrow/shell-contract";

const manifest = JSON.parse(await readFile("module.contract.json", "utf8"));
const definition = JSON.parse(await readFile("module.definition.json", "utf8"));
const seed = JSON.parse(await readFile("directus/cms-module.seed.json", "utf8"));
const runtime = [await readFile("src/index.ts", "utf8"), await readFile("src/api.ts", "utf8"), await readFile("src/mount.tsx", "utf8")].join("\n");
assertValidModuleManifest(manifest);
if (manifest.identity.moduleKey !== definition.module_key || manifest.identity.moduleKey !== seed.module_key) throw new Error("Module identity must match contract, definition, and Directus seed.");
if (manifest.metadata.ownsPages !== false) throw new Error("The reusable module must never claim ownership of Directus pages.");
if (manifest.contract.supported.minimum !== "1.8.0") throw new Error("The module must require shell contract 1.8.0.");
const graphql = manifest.capabilities.find((capability) => capability.name === "graphql");
if (graphql?.level !== "required" || !graphql.configuration?.targets?.includes("platform-graphql")) throw new Error("The module must use shell-owned platform GraphQL.");
if (manifest.capabilities.some((capability) => capability.name === "http")) throw new Error("The module must not own a browser HTTP client.");
for (const forbidden of ["localStorage", "sessionStorage", "serviceWorker.register", "new WebSocket", "new EventSource"]) {
  if (runtime.includes(forbidden)) throw new Error(`Contract runtime contains forbidden browser ownership marker: ${forbidden}`);
}
if (/\bfetch\s*\(/.test(runtime)) throw new Error("Contract runtime must not issue direct fetch requests.");
if (!runtime.includes("runtime.services.graphql.execute") || !runtime.includes("runtime.services.auth.requestSignIn")) throw new Error("The module must use shell-owned GraphQL and sign-in services.");
console.log("Validated participation module ownership and shell contract boundaries.");
