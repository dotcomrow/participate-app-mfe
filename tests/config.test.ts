import assert from "node:assert/strict";
import test from "node:test";
import { parseParticipateConfig } from "../src/config";

test("defaults to the waitlist experience", () => {
  const config = parseParticipateConfig({});
  assert.equal(config.experience, "waitlist");
  assert.equal(config.heading, "Join the waitlist");
});

test("accepts Directus content without accepting arbitrary properties", () => {
  const config = parseParticipateConfig({ experience: "feedback", heading: "Help us improve", feedbackCategories: ["Idea", "Problem"] });
  assert.equal(config.experience, "feedback");
  assert.equal(config.heading, "Help us improve");
  assert.deepEqual(config.feedbackCategories, ["Idea", "Problem"]);
});

test("falls back from an unsupported experience", () => {
  assert.equal(parseParticipateConfig({ experience: "admin" }).experience, "waitlist");
});
