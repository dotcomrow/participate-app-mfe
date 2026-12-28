import { CommunityPostBody } from "./community-post-body";
import { useEffect, useState, type FormEvent } from "react";
import type { JsonObject } from "@dotcomrow/shell-contract";
import type { ParticipateApi, CommunityCategory, CommunityTopic, CommunityTopicDetail } from "./api";
import { shouldApplyClientEnrollmentSnapshot, type InitialEnrollment, type ParticipateConfig } from "./config";

export type ParticipateAppProps = {
  config: ParticipateConfig;
  api: ParticipateApi;
  notifications: ParticipationNotifications | null;
  authenticated: boolean;
  onRequestSignIn(): Promise<void>;
  onNotify(message: string): void;
};

export type ParticipationNotificationContext = InitialEnrollment;

export type ParticipationNotifications = {
  getContext(): Promise<ParticipationNotificationContext>;
  refresh(): Promise<ParticipationNotificationContext>;
  enroll(email: string): Promise<ParticipationNotificationContext>;
  setRoutineNotificationsEnabled(enabled: boolean): Promise<ParticipationNotificationContext>;
  subscribe(listener: (context: ParticipationNotificationContext) => void): () => void;
};

function requiredText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(form: FormData, name: string): string | undefined {
  const value = requiredText(form, name);
  return value || undefined;
}

function standardIdentityFields(defaultEmail = "") {
  return <div className="field-grid">
    <label>First name<input name="firstName" autoComplete="given-name" maxLength={80} /></label>
    <label>Last name<input name="lastName" autoComplete="family-name" maxLength={80} /></label>
    <label className="span-two">Email address<input name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={defaultEmail} /></label>
  </div>;
}

function ParticipationForm({ config, api, notifications, onNotify }: Pick<ParticipateAppProps, "config" | "api" | "notifications" | "onNotify">) {
  const enrollmentExperience = config.experience === "waitlist" || config.experience === "subscribe";
  const [state, setState] = useState<"ready" | "submitting" | "complete">("ready");
  const [error, setError] = useState("");
  const [enrollment, setEnrollment] = useState<ParticipationNotificationContext | null>(
    config.initialEnrollment,
  );
  const [checkingEnrollment, setCheckingEnrollment] = useState(
    enrollmentExperience && notifications !== null && !config.initialEnrollment?.email,
  );

  useEffect(() => {
    if (!enrollmentExperience || !notifications) return;
    let current = true;
    let refreshSettled = false;
    void notifications.refresh()
      .then((value) => {
        refreshSettled = true;
        if (current) setEnrollment(value);
      })
      .catch(() => {
        refreshSettled = true;
      })
      .finally(() => {
        if (current) setCheckingEnrollment(false);
      });
    const unsubscribe = notifications.subscribe((value) => {
      if (current && shouldApplyClientEnrollmentSnapshot(config.initialEnrollment, refreshSettled)) {
        setEnrollment(value);
      }
    });
    return () => {
      current = false;
      unsubscribe();
    };
  }, [enrollmentExperience, notifications]);

  useEffect(() => {
    if (!enrollmentExperience || !notifications || enrollment?.emailValidationStatus !== "pending") return;
    const timer = window.setInterval(() => {
      void notifications.refresh()
        .then(setEnrollment)
        .catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [enrollment?.emailValidationStatus, enrollmentExperience, notifications]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (config.experience === "community") return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const firstName = optionalText(form, "firstName");
    const lastName = optionalText(form, "lastName");
    const email = requiredText(form, "email").toLowerCase();
    const payload: JsonObject = { email };
    if (firstName) payload.firstName = firstName;
    if (lastName) payload.lastName = lastName;
    if (config.experience === "waitlist") {
      const organization = optionalText(form, "organization");
      const interest = optionalText(form, "interest");
      if (organization) payload.organization = organization;
      if (interest) payload.interest = interest;
    }
    if (config.experience === "subscribe") {
      const topics = form.getAll("topics").filter((value): value is string => typeof value === "string");
      if (topics.length === 0) {
        setError("Select at least one type of update.");
        return;
      }
      payload.topics = topics;
      payload.consent = requiredText(form, "consent") === "yes";
    }
    if (config.experience === "feedback") {
      payload.category = requiredText(form, "category");
      payload.message = requiredText(form, "message");
    }
    if (config.experience === "contact") {
      payload.subject = requiredText(form, "subject");
      payload.message = requiredText(form, "message");
    }
    setState("submitting");
    setError("");
    try {
      if (enrollmentExperience) {
        if (!notifications) throw new Error("Browser notification enrollment is unavailable in this shell version.");
        const nextEnrollment = await notifications.enroll(email);
        setEnrollment(nextEnrollment);
        if (!nextEnrollment.emailValidationId) {
          throw new Error("The confirmation email request did not return a validation reference.");
        }
        payload.emailVerificationId = nextEnrollment.emailValidationId;
      }
      await api.submit(config.experience, payload);
      formElement.reset();
      setState(enrollmentExperience ? "ready" : "complete");
      onNotify(config.successHeading);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be submitted.");
      setState("ready");
    }
  }

  const enrolledEmail = enrollment?.email?.trim().toLowerCase() ?? "";
  const validationStatus = enrollment?.emailValidationStatus;
  const registrationActive = validationStatus === "validated" && enrollment?.routineNotificationsEnabled === true;
  const validationPending = validationStatus === "pending";

  if (checkingEnrollment && enrollmentExperience && notifications) {
    return <p className="registration-note" role="status">Checking your subscription…</p>;
  }

  if (enrollmentExperience && registrationActive) {
    return <section className="success enrollment-state" role="status">
      <span className="success-mark" aria-hidden="true">✓</span>
      <h2>You're registered</h2>
      <p>Waitlist, updates, and routine notifications are active for <strong>{enrolledEmail}</strong>.</p>
      <button
        className="secondary"
        type="button"
        disabled={state === "submitting"}
        onClick={() => {
          if (!notifications) return;
          setState("submitting");
          setError("");
          void notifications.setRoutineNotificationsEnabled(false)
            .then((value) => {
              setEnrollment(value);
              onNotify("Waitlist and routine updates disabled");
            })
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to unregister."))
            .finally(() => setState("ready"));
        }}
      >{state === "submitting" ? "Updating…" : "Unregister"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <p className="registration-note">High-priority and urgent platform notifications remain available on this browser.</p>
    </section>;
  }

  if (enrollmentExperience && validationPending) {
    return <section className="success enrollment-state enrollment-state--pending" role="status">
      <span className="identity-mark" aria-hidden="true">@</span>
      <h2>Confirm your email</h2>
      <p>A confirmation email was sent to <strong>{enrolledEmail}</strong>.</p>
      <p>Waitlist, updates, and routine notifications will become active only after you confirm that address.</p>
    </section>;
  }

  if (state === "complete") {
    return <section className="success" role="status">
      <span className="success-mark" aria-hidden="true">✓</span>
      <h2>{config.successHeading}</h2>
      <p>{config.successMessage}</p>
      <button className="secondary" type="button" onClick={() => setState("ready")}>Submit another response</button>
    </section>;
  }

  if (config.presentation === "inline") {
    return <form className="inline-enrollment-form" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="participation-inline-email">{config.emailLabel}</label>
      <div className="inline-enrollment-row">
        <input
          id="participation-inline-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          defaultValue={enrolledEmail}
          placeholder={config.emailPlaceholder}
        />
        <button type="submit" disabled={state === "submitting"}>{state === "submitting" ? "Sending…" : config.submitLabel}</button>
      </div>
      {validationStatus === "failed" || validationStatus === "expired" ? (
        <p className="error" role="status">The previous email confirmation {validationStatus}. Submit again to send a new confirmation email.</p>
      ) : null}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="inline-enrollment-privacy"><span aria-hidden="true">&#128274;</span>{config.privacyNotice}</p>
    </form>;
  }

  return <form onSubmit={submit}>
    {standardIdentityFields(enrolledEmail)}
    {enrollmentExperience && (validationStatus === "failed" || validationStatus === "expired") ? (
      <p className="error" role="status">The previous email confirmation {validationStatus}. Submit again to send a new confirmation email.</p>
    ) : null}
    {config.experience === "waitlist" && <div className="field-grid">
      <label>Organization<input name="organization" autoComplete="organization" maxLength={120} /></label>
      <label>What are you most interested in?<select name="interest" defaultValue="">
        <option value="">Select an option</option>
        <option value="platform">The Suncoast platform</option>
        <option value="services">Consulting and services</option>
        <option value="partnership">Partnership opportunities</option>
        <option value="other">Something else</option>
      </select></label>
    </div>}
    {config.experience === "subscribe" && <fieldset>
      <legend>Updates you'd like to receive</legend>
      <label className="choice"><input name="topics" type="checkbox" value="product" /> Product and platform news</label>
      <label className="choice"><input name="topics" type="checkbox" value="community" /> Community highlights</label>
      <label className="choice"><input name="topics" type="checkbox" value="company" /> Company updates</label>
      <label className="choice consent"><input name="consent" type="checkbox" value="yes" required /> I agree to receive the selected email updates.</label>
    </fieldset>}
    {config.experience === "feedback" && <>
      <label>Feedback type<select name="category" required defaultValue="">
        <option value="" disabled>Select a category</option>
        {config.feedbackCategories.map((category) => <option key={category} value={category}>{category}</option>)}
      </select></label>
      <label>Your feedback<textarea name="message" required minLength={10} maxLength={5000} rows={7} /></label>
    </>}
    {config.experience === "contact" && <>
      <label>Subject<input name="subject" required maxLength={160} /></label>
      <label>Message<textarea name="message" required minLength={10} maxLength={5000} rows={7} /></label>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="submit-row">
      <button type="submit" disabled={state === "submitting"}>{state === "submitting" ? "Sending…" : config.submitLabel}</button>
      <p>{config.privacyNotice}</p>
    </div>
  </form>;
}

function formattedDate(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "Recently" : parsed.toLocaleDateString();
}

function CommunityExperience({ config, api, authenticated, onRequestSignIn, onNotify }: ParticipateAppProps) {
  const [categories, setCategories] = useState<CommunityCategory[]>([]);
  const [topics, setTopics] = useState<CommunityTopic[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [selectedTopic, setSelectedTopic] = useState<CommunityTopicDetail | null>(null);
  const [composing, setComposing] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authenticated) return;
    let current = true;
    setLoading(true);
    setError("");
    const query = new URLSearchParams(window.location.search);
    const requestedTopic = query.get("topic");
    const linkedTopic = requestedTopic && /^[1-9][0-9]{0,11}$/.test(requestedTopic) ? requestedTopic : null;
    const linkRequest = linkedTopic ? api.getCommunityTopic(linkedTopic).catch((cause: unknown) => {
      if (current) setError(cause instanceof Error ? cause.message : "The discussion could not be opened.");
      return null;
    }) : Promise.resolve(null);
    Promise.all([api.listCommunityCategories(), api.listCommunityTopics(selectedCategory || undefined), linkRequest])
      .then(([categoryResult, topicResult, linkedResult]) => {
        if (!current) return;
        setCategories(categoryResult.categories);
        setTopics(topicResult.topics);
        if (linkedResult) setSelectedTopic(linkedResult.topic);
      })
      .catch((cause: unknown) => current && setError(cause instanceof Error ? cause.message : "Community is unavailable."))
      .finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [api, authenticated, selectedCategory, refreshToken]);

  const activeTopicId = selectedTopic?.id;
  useEffect(() => {
    if (!activeTopicId) return;
    const query = new URLSearchParams(window.location.search);
    const post = query.get("post");
    if (query.get("topic") === activeTopicId && post && /^[1-9][0-9]{0,11}$/.test(post)) {
      document.getElementById(`community-post-${post}`)?.scrollIntoView({ block: "center" });
    }
  }, [activeTopicId]);

  function backToDiscussions() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("topic")) {
      url.searchParams.delete("topic");
      url.searchParams.delete("post");
      window.history.replaceState(window.history.state, "", url.href);
    }
    setSelectedTopic(null);
    setError("");
  }

  async function openTopic(topicId: string) {
    setLoading(true);
    setError("");
    try {
      const result = await api.getCommunityTopic(topicId);
      setSelectedTopic(result.topic);
      setComposing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The discussion could not be opened.");
    } finally {
      setLoading(false);
    }
  }

  async function createTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSubmitting(true);
    setError("");
    try {
      const result = await api.createCommunityTopic({
        categoryId: requiredText(form, "categoryId"),
        title: requiredText(form, "title"),
        body: requiredText(form, "body"),
      });
      formElement.reset();
      onNotify(config.successHeading);
      setRefreshToken((value) => value + 1);
      await openTopic(result.topic.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The discussion could not be created.");
    } finally {
      setSubmitting(false);
    }
  }

  async function createReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTopic) return;
    const formElement = event.currentTarget;
    const body = requiredText(new FormData(formElement), "body");
    setSubmitting(true);
    setError("");
    try {
      const result = await api.replyToCommunityTopic(selectedTopic.id, body);
      formElement.reset();
      setSelectedTopic((topic) => topic ? { ...topic, replyCount: topic.replyCount + 1, posts: [...topic.posts, result.post] } : topic);
      setRefreshToken((value) => value + 1);
      onNotify("Reply posted");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The reply could not be posted.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!authenticated) {
    return <section className="sign-in-card">
      <div className="identity-mark" aria-hidden="true">S</div>
      <h2>Sign in to participate</h2>
      <p>Community discussions use your Suncoast identity. Google is the only sign-in provider.</p>
      <button type="button" onClick={() => void onRequestSignIn()}>Continue with Google</button>
    </section>;
  }

  if (composing) {
    return <section className="community" aria-busy={submitting}>
      <div className="community-heading">
        <div><p className="section-label">New discussion</p><h2>Start a discussion</h2></div>
        <button className="secondary compact" type="button" onClick={() => { setComposing(false); setError(""); }}>Cancel</button>
      </div>
      <form className="community-form" onSubmit={createTopic}>
        <label>Category<select name="categoryId" required defaultValue={selectedCategory}>
          <option value="" disabled>Select a category</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select></label>
        <label>Title<input name="title" required minLength={5} maxLength={160} /></label>
        <label>Discussion<textarea name="body" required minLength={20} maxLength={20000} rows={9} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="submit-row"><button type="submit" disabled={submitting}>{submitting ? "Publishing…" : "Publish discussion"}</button><p>{config.privacyNotice}</p></div>
      </form>
    </section>;
  }

  if (selectedTopic) {
    return <section className="community topic-detail" aria-busy={loading || submitting}>
      <div className="community-heading">
        <div><p className="section-label">Discussion</p><h2>{selectedTopic.title}</h2></div>
        <button className="secondary compact" type="button" onClick={backToDiscussions}>Back to discussions</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="post-list">
        {selectedTopic.posts.map((post, index) => <article className="community-post" id={`community-post-${post.id}`} key={post.id}>
          <header><strong>{post.authorName}</strong><span>{index === 0 ? "Started" : "Replied"} {formattedDate(post.createdAt)}</span></header>
          <CommunityPostBody html={post.bodyHtml} />
        </article>)}
      </div>
      <form className="reply-form" onSubmit={createReply}>
        <label>Add a reply<textarea name="body" required minLength={2} maxLength={20000} rows={6} /></label>
        <div className="submit-row"><button type="submit" disabled={submitting}>{submitting ? "Posting…" : "Post reply"}</button><p>Your reply will appear under your Suncoast identity.</p></div>
      </form>
    </section>;
  }

  return <section className="community" aria-busy={loading}>
    <div className="community-toolbar">
      <label>Browse by category<select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
        <option value="">All discussions</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select></label>
      <button type="button" onClick={() => { setComposing(true); setError(""); }}>{config.submitLabel}</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {!error && loading && <p className="loading">Loading community discussions…</p>}
    {!error && !loading && topics.length === 0 && <div className="empty"><h2>No discussions yet</h2><p>Start the first conversation in this category.</p></div>}
    <div className="topic-list">
      {topics.map((topic) => <article key={topic.id} className="topic-card">
        <button type="button" className="topic-link" onClick={() => void openTopic(topic.id)}>
          <div><h2>{topic.title}</h2><p>{topic.excerpt}</p></div>
          <dl><div><dt>Replies</dt><dd>{topic.replyCount}</dd></div><div><dt>Updated</dt><dd>{formattedDate(topic.updatedAt)}</dd></div></dl>
        </button>
      </article>)}
    </div>
  </section>;
}

export function ParticipateApp(props: ParticipateAppProps) {
  if (props.config.presentation === "inline") {
    return <main className="participate-shell participate-shell--inline">
      <div className="inline-enrollment-content">
        <p className="eyebrow">{props.config.eyebrow}</p>
        <h2>{props.config.heading}</h2>
        <p className="description">{props.config.description}</p>
      </div>
      <div className="inline-enrollment-area">
        <ParticipationForm {...props} />
      </div>
    </main>;
  }
  return <main className="participate-shell">
    <header className="intro">
      <p className="eyebrow">{props.config.eyebrow}</p>
      <h1>{props.config.heading}</h1>
      <p className="description">{props.config.description}</p>
    </header>
    <div className="content-card">
      {props.config.experience === "community" ? <CommunityExperience {...props} /> : <ParticipationForm {...props} />}
    </div>
  </main>;
}
