import assert from "node:assert/strict";
import test from "node:test";
import {
  parseInitialEnrollment,
  parseParticipateConfig,
  shouldApplyClientEnrollmentSnapshot,
} from "../src/config";

test("defaults to the waitlist experience", () => {
  const config = parseParticipateConfig({});
  assert.equal(config.experience, "waitlist");
  assert.equal(config.presentation, "page");
  assert.equal(config.heading, "Join the waitlist");
});

test("accepts Directus-managed inline enrollment labels", () => {
  const config = parseParticipateConfig({
    experience: "waitlist",
    presentation: "inline",
    eyebrow: "Stay in the loop",
    emailLabel: "Work email",
    emailPlaceholder: "you@example.com",
  });
  assert.equal(config.presentation, "inline");
  assert.equal(config.eyebrow, "Stay in the loop");
  assert.equal(config.emailLabel, "Work email");
  assert.equal(config.emailPlaceholder, "you@example.com");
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

test("accepts a bounded server-resolved enrollment state", () => {
  const enrollment = parseInitialEnrollment({
    available: true,
    permission: "granted",
    email: " PERSON@EXAMPLE.COM ",
    emailValidationStatus: "validated",
    routineNotificationsEnabled: true,
  });
  assert.deepEqual(enrollment, {
    available: true,
    permission: "granted",
    email: "PERSON@EXAMPLE.COM",
    emailValidationStatus: "validated",
    routineNotificationsEnabled: true,
  });
});

test("rejects malformed server enrollment state", () => {
  assert.equal(parseInitialEnrollment({ available: "yes", permission: "granted" }), null);
  assert.equal(parseInitialEnrollment({ available: true, permission: "prompt" }), null);
});

test("keeps server enrollment authoritative until the client refresh settles", () => {
  const initialEnrollment = parseInitialEnrollment({
    available: true,
    permission: "granted",
    email: "person@example.com",
    emailValidationStatus: "validated",
    routineNotificationsEnabled: true,
  });
  assert.equal(shouldApplyClientEnrollmentSnapshot(initialEnrollment, false), false);
  assert.equal(shouldApplyClientEnrollmentSnapshot(initialEnrollment, true), true);
  assert.equal(shouldApplyClientEnrollmentSnapshot(null, false), true);
});
