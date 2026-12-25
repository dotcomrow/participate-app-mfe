import fs from "node:fs/promises";
import { createHash, createSign } from "node:crypto";

const GOOGLE_OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

function asString(value, fallback = "") {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
}

function ensureRequired(value, name) {
  const normalized = asString(value);
  if (!normalized) throw new Error(`Missing required environment variable: ${name}`);
  return normalized;
}

function ensureObject(value, fallback = {}) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : fallback;
}

function normalizePath(pathValue, fallback) {
  const raw = asString(pathValue, fallback);
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function normalizePrivateKey(privateKey) {
  const raw = asString(privateKey);
  return raw.includes("\\n") ? raw.replace(/\\n/g, "\n") : raw;
}

function toBase64Url(value) {
  return (Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8"))
    .toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function requestGoogleServiceAccountIdToken(serviceAccountEmail, serviceAccountPrivateKey, tokenAudience) {
  const issuedAtEpoch = Math.floor(Date.now() / 1000);
  const encodedHeader = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const encodedClaims = toBase64Url(JSON.stringify({
    iss: serviceAccountEmail,
    aud: GOOGLE_OAUTH_TOKEN_ENDPOINT,
    iat: issuedAtEpoch,
    exp: issuedAtEpoch + 3600,
    target_audience: tokenAudience,
  }));
  const unsignedAssertion = `${encodedHeader}.${encodedClaims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsignedAssertion);
  signer.end();
  const assertion = `${unsignedAssertion}.${toBase64Url(signer.sign(serviceAccountPrivateKey))}`;
  const response = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const responseText = await response.text();
  let payload = {};
  try { payload = JSON.parse(responseText); } catch { payload = {}; }
  if (!response.ok || !payload?.id_token) {
    throw new Error(`Unable to mint Google service-account id_token (${response.status}): ${responseText || "empty response"}`);
  }
  return payload.id_token;
}

async function postWithRetry(url, body, headers, retries = 4) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, { method: "POST", redirect: "error", headers, body });
    const responseBody = await response.text();
    if (response.ok) {
      if (!responseBody) return {};
      try { return JSON.parse(responseBody); } catch { return { raw: responseBody }; }
    }
    const retryable = response.status >= 500 || response.status === 429;
    if (!retryable || attempt > retries) {
      throw new Error(`Module registry publish failed (${response.status}) after ${attempt} attempt(s): ${responseBody || "empty response"}`);
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(5000, 300 * 2 ** (attempt - 1))));
  }
}

function resolveRegistryServiceBaseUrl() {
  const productionOrigin = "https://cloudflare-mfe-module-registry-service.suncoast.systems";
  for (const name of ["MODULE_REGISTRY_SERVICE_URL", "MODULE_REGISTRY_SERVICE_URL_PREVIEW", "MODULE_REGISTRY_SERVICE_URL_PROD"]) {
    const configured = asString(process.env[name]).replace(/\/+$/g, "");
    if (configured && configured !== productionOrigin) {
      throw new Error(`${name} must use the production MFE registry origin`);
    }
  }
  return productionOrigin;
}

async function main() {
  const registryServiceBaseUrl = resolveRegistryServiceBaseUrl();
  const serviceAccountEmail = ensureRequired(
    process.env.MODULE_REGISTRY_SERVICE_GOOGLE_SERVICE_ACCOUNT_EMAIL,
    "MODULE_REGISTRY_SERVICE_GOOGLE_SERVICE_ACCOUNT_EMAIL",
  );
  const serviceAccountPrivateKey = normalizePrivateKey(ensureRequired(
    process.env.MODULE_REGISTRY_SERVICE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
    "MODULE_REGISTRY_SERVICE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
  ));
  const tokenAudience = ensureRequired(
    process.env.MODULE_REGISTRY_SERVICE_GOOGLE_TOKEN_AUDIENCE,
    "MODULE_REGISTRY_SERVICE_GOOGLE_TOKEN_AUDIENCE",
  );
  const authToken = await requestGoogleServiceAccountIdToken(serviceAccountEmail, serviceAccountPrivateKey, tokenAudience);
  const bundlePath = asString(process.env.MODULE_PUBLISH_BUNDLE_PATH, "dist/mfe-participate.js");
  const manifestPath = asString(process.env.MODULE_PUBLISH_MANIFEST_PATH, "dist/module.publish.json");
  const bundleBytes = await fs.readFile(bundlePath);
  const manifestBytes = await fs.readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const moduleKey = ensureRequired(manifest.module_key, "module.publish.module_key");
  const moduleVersion = ensureRequired(manifest.module_version, "module.publish.module_version");
  const moduleSha = asString(manifest?.bundle?.sha256, createHash("sha256").update(bundleBytes).digest("hex"));
  const bundleFileName = asString(manifest?.bundle?.file_name, "bundle.js");
  const contractEntry = ensureRequired(manifest?.contract_manifest?.execution?.entry, "module.publish.contract_manifest.execution.entry");
  if (asString(manifest.bundle_url)) throw new Error("module.publish.bundle_url must be assigned by the registry after upload.");
  if (bundleFileName !== "bundle.js" || contractEntry !== "./bundle.js") {
    throw new Error("Published bundle filename and contract entry must resolve to ./bundle.js.");
  }
  const payload = {
    module_key: moduleKey,
    module_version: moduleVersion,
    channel: "preview",
    published_at: asString(manifest.published_at),
    provider: asString(manifest.provider),
    component_type: asString(manifest.component_type),
    release: ensureObject(manifest.release),
    definition: ensureObject(manifest.definition),
    seed: ensureObject(manifest.seed),
    checksums: { ...ensureObject(manifest.checksums), bundle_sha256: moduleSha },
  };
  const body = new FormData();
  body.set("payload", JSON.stringify(payload));
  body.set("bundle_file", new Blob([bundleBytes], { type: "application/javascript" }), bundleFileName);
  body.set("manifest_file", new Blob([manifestBytes], { type: "application/json" }), "module.publish.json");
  const targetUrl = `${registryServiceBaseUrl.replace(/\/+$/g, "")}${normalizePath(process.env.MODULE_REGISTRY_SERVICE_PUBLISH_PATH, "/v1/modules/publish")}`;
  const idempotencyKey = createHash("sha256").update(`${moduleKey}:${moduleVersion}:${moduleSha}`).digest("hex");
  const result = await postWithRetry(targetUrl, body, {
    "x-idempotency-key": idempotencyKey,
    authorization: `Bearer ${authToken}`,
  });
  console.log("[notify-catalog-service] success", JSON.stringify({
    url: targetUrl,
    module_key: moduleKey,
    module_version: moduleVersion,
    channel: "preview",
    auth_mode: "google-service-account-id-token",
    result,
  }));
}

main().catch((error) => {
  console.error("[notify-catalog-service] failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
