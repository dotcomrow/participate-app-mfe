import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { JsonObject } from "@dotcomrow/shell-contract";
import type { ExperienceKind } from "../src/config";
import { parseParticipateConfig } from "../src/config";
import { ParticipateApp } from "../src/participate-app";
import "../src/participate.css";
import "./preview.css";

const sampleTopics = [
  { id: "1", title: "What should we build next?", excerpt: "Share the workflows that would save you the most time.", categoryId: "ideas", replyCount: 12, updatedAt: "2026-11-28T16:00:00Z" },
  { id: "2", title: "Welcome to the Suncoast community", excerpt: "Introductions, community expectations, and where to begin.", categoryId: "general", replyCount: 4, updatedAt: "2026-11-27T13:20:00Z" },
];

const samplePosts = [
  { id: "11", authorName: "Suncoast member", bodyHtml: "<p>Share the workflows that would save you the most time.</p>", createdAt: "2026-11-28T16:00:00Z", updatedAt: null },
];

const api = {
  async submit(_kind: Exclude<ExperienceKind, "community">, _payload: JsonObject) { await new Promise((resolve) => setTimeout(resolve, 500)); return { submissionId: "preview", status: "accepted" as const }; },
  async listCommunityCategories() { return { categories: [{ id: "general", name: "General", description: null, topicCount: 1 }, { id: "ideas", name: "Ideas", description: null, topicCount: 1 }] }; },
  async listCommunityTopics(categoryId?: string) { return { topics: categoryId ? sampleTopics.filter((topic) => topic.categoryId === categoryId) : sampleTopics }; },
  async getCommunityTopic(topicId: string) { const topic = sampleTopics.find((item) => item.id === topicId) ?? sampleTopics[0]; return { topic: { ...topic, posts: samplePosts } }; },
  async createCommunityTopic(input: { categoryId: string; title: string; body: string }) { return { topic: { id: "3", title: input.title, excerpt: input.body, categoryId: input.categoryId, replyCount: 0, updatedAt: new Date().toISOString() } }; },
  async replyToCommunityTopic(_topicId: string, body: string) { return { post: { id: String(Date.now()), authorName: "Suncoast member", bodyHtml: `<p>${body}</p>`, createdAt: new Date().toISOString(), updatedAt: null } }; },
};

function Preview() {
  const [experience, setExperience] = useState<ExperienceKind>("waitlist");
  const [authenticated, setAuthenticated] = useState(true);
  const config = parseParticipateConfig({ experience });
  return <>
    <nav aria-label="Preview controls">
      <div className="preview-brand"><span className="preview-mark" aria-hidden="true"><span>S</span></span><strong>Suncoast Systems</strong><small>Module preview</small></div>
      <div className="preview-pages">{(["waitlist", "subscribe", "feedback", "contact", "community"] as ExperienceKind[]).map((item) => <button key={item} className={item === experience ? "active" : ""} onClick={() => setExperience(item)}>{item}</button>)}</div>
      <label className="preview-identity"><input type="checkbox" checked={authenticated} onChange={(event) => setAuthenticated(event.target.checked)} /> Signed in</label>
    </nav>
    <ParticipateApp config={config} api={api} notifications={null} authenticated={authenticated} onRequestSignIn={async () => setAuthenticated(true)} onNotify={() => undefined} />
  </>;
}

createRoot(document.getElementById("root")!).render(<Preview />);
