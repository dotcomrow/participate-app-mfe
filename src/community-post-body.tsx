import { DomUtils, parseDocument } from "htmlparser2";
import { createElement, useMemo, type ReactNode } from "react";

type PostNode = ReturnType<typeof parseDocument>["children"][number];

const FORMATTING = new Set([
  "b", "blockquote", "code", "dd", "del", "details", "div", "dl", "dt", "em", "h1", "h2", "h3",
  "h4", "h5", "h6", "i", "kbd", "li", "mark", "ol", "p", "pre", "s", "span", "strong",
  "sub", "summary", "sup", "table", "tbody", "td", "th", "thead", "tr", "u", "ul",
]);
const NON_CONTENT = new Set(["embed", "iframe", "math", "object", "script", "style", "svg", "template"]);

function safePostUrl(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value, "https://relative.invalid");
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return value;
  } catch {
    return undefined;
  }
}

function renderNode(node: PostNode, key: number): ReactNode {
  if (DomUtils.isText(node)) return node.data;
  if (!DomUtils.isTag(node) || NON_CONTENT.has(node.name)) return null;
  const { name, attribs } = node;
  if (name === "br" || name === "hr") return createElement(name, { key });
  if (name === "img") {
    const src = safePostUrl(attribs.src);
    return src ? <img key={key} src={src} alt={attribs.alt ?? ""} loading="lazy" /> : null;
  }

  const children = node.children.map(renderNode);
  if (name === "a") {
    const href = safePostUrl(attribs.href);
    return href
      ? <a key={key} href={href} rel="noopener noreferrer" target={attribs.target === "_blank" ? "_blank" : undefined}>{children}</a>
      : <span key={key}>{children}</span>;
  }
  return createElement(FORMATTING.has(name) ? name : "span", { key }, children);
}

export function CommunityPostBody({ html }: { html: string }) {
  const content = useMemo(() => parseDocument(html).children.map(renderNode), [html]);
  return <div className="post-body">{content}</div>;
}
