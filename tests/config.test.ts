import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  parseInitialEnrollment,
  parseParticipateConfig,
  shouldApplyClientEnrollmentSnapshot,
} from "../src/config";
import { ParticipateApp, type ParticipateAppProps } from "../src/participate-app";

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

test("shared subscription markup waits for live enrollment before showing the form", () => {
  const notCalled = async () => assert.fail("static markup must not make a network request");
  const props: ParticipateAppProps = {
    config: parseParticipateConfig({ experience: "subscribe", presentation: "inline" }),
    api: {
      submit: notCalled,
      listCommunityCategories: notCalled,
      listCommunityTopics: notCalled,
      getCommunityTopic: notCalled,
      createCommunityTopic: notCalled,
      replyToCommunityTopic: notCalled,
    },
    notifications: {
      getContext: notCalled,
      refresh: notCalled,
      enroll: notCalled,
      setRoutineNotificationsEnabled: notCalled,
      subscribe: () => assert.fail("static markup must not subscribe"),
    },
    authenticated: false,
    onRequestSignIn: notCalled,
    onNotify: () => undefined,
  };

  const pending = renderToStaticMarkup(createElement(ParticipateApp, props));
  assert.match(pending, /Checking your subscription/);
  assert.doesNotMatch(pending, /<form|You're registered/);

  const registered = renderToStaticMarkup(createElement(ParticipateApp, {
    ...props,
    config: parseParticipateConfig({
      experience: "subscribe", presentation: "inline",
      initialEnrollment: {
        available: true, permission: "granted", email: "person@example.com",
        emailValidationStatus: "validated", routineNotificationsEnabled: true,
      },
    }),
  }));
  assert.match(registered, /registered/);
  assert.doesNotMatch(registered, /Checking your subscription|<form/);
});
