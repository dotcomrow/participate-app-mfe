import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

test("contract, definition, and Directus seed share one reusable module identity", async () => {
  const [manifest, definition, seed] = await Promise.all([readJson("module.contract.json"), readJson("module.definition.json"), readJson("directus/cms-module.seed.json")]);
  assert.equal(manifest.identity.moduleKey, "mfe-participate");
  assert.equal(definition.module_key, manifest.identity.moduleKey);
  assert.equal(seed.module_key, manifest.identity.moduleKey);
  assert.equal(manifest.metadata.ownsPages, false);
  assert.equal(manifest.contract.supported.minimum, "1.8.0");
  assert.ok(manifest.capabilities.some((capability) => capability.name === "notifications"));
  assert.deepEqual(definition.io.props_schema.properties.experience.enum, ["waitlist", "subscribe", "feedback", "contact", "community"]);
  assert.deepEqual(definition.io.props_schema.properties.presentation.enum, ["page", "inline"]);
  assert.equal(definition.contract_version, "1.8.0");
});

test("the browser uses shell-owned identity and GraphQL only", async () => {
  const source = `${await readFile("src/index.ts", "utf8")}\n${await readFile("src/api.ts", "utf8")}`;
  assert.match(source, /runtime\.services\.graphql\.execute/);
  assert.match(source, /runtime\.services\.auth\.requestSignIn/);
  assert.match(source, /target:\s*"platform-graphql"/);
  assert.match(source, /transport:\s*"websocket"/);
  assert.match(source, /"X-Suncoast-Release-Channel": runtime\.app\.releaseChannel/);
  assert.doesNotMatch(source, /service\s*===\s*"community"/);
  assert.doesNotMatch(source, /\bfetch\s*\(/);
  assert.doesNotMatch(source, /new\s+WebSocket/);
});

test("the module inherits the external CMS visual system", async () => {
  const styles = await readFile("src/participate.css", "utf8");
  assert.match(styles, /var\(--cms-bg/);
  assert.match(styles, /var\(--cms-surface/);
  assert.match(styles, /var\(--cms-border/);
  assert.match(styles, /var\(--cms-text/);
  assert.match(styles, /var\(--cms-muted/);
  assert.match(styles, /var\(--cms-accent/);
  assert.match(styles, /"IBM Plex Sans", "Segoe UI", sans-serif/);
  assert.doesNotMatch(styles, /#126c70|border-radius:\s*999px|0 18px 60px/);
});
