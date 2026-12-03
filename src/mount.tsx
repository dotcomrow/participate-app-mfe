import { createRoot, type Root } from "react-dom/client";
import type { ParticipateApi } from "./api";
import type { ParticipateConfig } from "./config";
import { ParticipateApp, type ParticipationNotifications } from "./participate-app";
import styles from "./participate.css";

export type MountOptions = {
  config: ParticipateConfig;
  api: ParticipateApi;
  notifications: ParticipationNotifications | null;
  authenticated: boolean;
  onRequestSignIn(): Promise<void>;
  onNotify(message: string): void;
};

export type ParticipateHandle = { update(options: MountOptions): void; unmount(): void };

type StyleGlobals = typeof globalThis & { __SUNCOAST_CSP_NONCE__?: string; __webpack_nonce__?: string };

export function mountParticipateApp(element: HTMLElement, initialOptions: MountOptions): ParticipateHandle {
  const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" });
  shadow.replaceChildren();
  const style = element.ownerDocument.createElement("style");
  const globals = globalThis as StyleGlobals;
  const nonce = globals.__SUNCOAST_CSP_NONCE__ ?? globals.__webpack_nonce__;
  if (typeof nonce === "string" && nonce.trim()) style.nonce = nonce.trim();
  style.textContent = styles;
  const container = element.ownerDocument.createElement("div");
  shadow.append(style, container);
  const root: Root = createRoot(container);
  const render = (options: MountOptions) => root.render(<ParticipateApp {...options} />);
  render(initialOptions);
  return { update: render, unmount() { root.unmount(); shadow.replaceChildren(); } };
}
