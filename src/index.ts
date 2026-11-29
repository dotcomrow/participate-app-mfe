import { assertValidModuleManifest, contractFailure } from "@dotcomrow/shell-contract";
import type { ContractResult, JsonObject, JsonValue, ModuleCommand, ModuleDefinitionV1, ModuleInstance, ModuleManifestV1, ShellRuntimeV1 } from "@dotcomrow/shell-contract";
import { createParticipateApiClient } from "./api";
import { buildEnv } from "./build-env";
import { parseParticipateConfig } from "./config";
import { MODULE_KEY, MODULE_VERSION } from "./constants";
import { contractModuleManifest } from "./manifest";
import { mountParticipateApp, type MountOptions, type ParticipateHandle } from "./mount";

function hasCapability(runtime: ShellRuntimeV1, name: string): boolean {
  return runtime.capabilities.some((capability) => capability.name === name && capability.available !== false);
}

function resolvedManifest(): ModuleManifestV1 {
  return {
    ...contractModuleManifest,
    identity: {
      ...contractModuleManifest.identity,
      version: buildEnv.moduleVersion || MODULE_VERSION,
      buildId: buildEnv.version || buildEnv.commit || MODULE_VERSION,
    },
  };
}

function unsupported(command: ModuleCommand): ContractResult<JsonValue | void> {
  return contractFailure({ code: "INVALID_INPUT", message: `Unsupported participation command: ${command.name}`, retryable: false });
}

export function createContractModuleDefinition(): ModuleDefinitionV1 {
  const manifest = resolvedManifest();
  assertValidModuleManifest(manifest);
  return {
    manifest,
    create({ runtime, props }): ModuleInstance {
      let currentProps: JsonObject = props;
      let host: HTMLElement | null = null;
      let mounted: ParticipateHandle | null = null;
      let unsubscribeAuth: (() => void) | null = null;
      let abortListener: (() => void) | null = null;
      const api = createParticipateApiClient(runtime);

      const options = (): MountOptions => ({
        config: parseParticipateConfig(currentProps),
        api,
        authenticated: hasCapability(runtime, "auth") && runtime.services.auth.getSnapshot().status === "authenticated",
        async onRequestSignIn() {
          const result = await runtime.services.auth.requestSignIn({ prompt: "login" });
          if (!result.ok) throw new Error(result.error.message);
        },
        onNotify(message) {
          if (!hasCapability(runtime, "toasts")) return;
          void runtime.services.toasts.show({ tone: "success", subject: "Suncoast Systems", body: message, durationMs: 4200, dedupeKey: `participate:${message}` });
        },
      });

      const render = () => {
        if (!host) return;
        if (mounted) mounted.update(options());
        else mounted = mountParticipateApp(host, options());
      };

      const unmount = () => {
        unsubscribeAuth?.();
        unsubscribeAuth = null;
        if (abortListener) runtime.signal.removeEventListener("abort", abortListener);
        abortListener = null;
        mounted?.unmount();
        mounted = null;
        host = null;
      };

      return {
        mount({ element }) {
          unmount();
          host = element;
          runtime.services.navigation.setTitle(parseParticipateConfig(currentProps).heading);
          render();
          if (hasCapability(runtime, "auth")) unsubscribeAuth = runtime.services.auth.subscribe(render);
          abortListener = unmount;
          runtime.signal.addEventListener("abort", abortListener, { once: true });
        },
        update(nextProps) {
          currentProps = nextProps;
          runtime.services.navigation.setTitle(parseParticipateConfig(currentProps).heading);
          render();
        },
        handleCommand: unsupported,
        suspend() { host?.setAttribute("aria-hidden", "true"); },
        resume() { host?.removeAttribute("aria-hidden"); },
        health() {
          return {
            status: mounted ? "healthy" : "degraded",
            message: mounted ? "Participation module is mounted." : "Participation module is not mounted.",
            details: {
              moduleKey: MODULE_KEY,
              contract: "@dotcomrow/shell-contract",
              contractVersion: runtime.contract.version,
              pageOwner: "directus",
              graphqlTarget: "platform-graphql",
              graphqlTransport: "shell-shared-websocket",
              credentialOwner: "shell",
              communityRequiresAuthentication: true,
              styleBoundary: "shadow-dom",
            },
          };
        },
        unmount,
      };
    },
  };
}

export const contractModuleDefinition = createContractModuleDefinition();
export { MODULE_KEY, contractModuleManifest, mountParticipateApp };
