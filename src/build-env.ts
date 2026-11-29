declare const __MFE_BUILD_VERSION__: string | undefined;
declare const __MFE_BUILD_COMMIT__: string | undefined;
declare const __MFE_MODULE_VERSION__: string | undefined;

export const buildEnv = {
  version: typeof __MFE_BUILD_VERSION__ === "string" ? __MFE_BUILD_VERSION__ : "local",
  commit: typeof __MFE_BUILD_COMMIT__ === "string" ? __MFE_BUILD_COMMIT__ : "",
  moduleVersion: typeof __MFE_MODULE_VERSION__ === "string" ? __MFE_MODULE_VERSION__ : "0.1.0",
};
