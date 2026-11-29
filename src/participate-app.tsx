import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { JsonObject } from "@dotcomrow/shell-contract";
import type { ParticipateApi, CommunityCategory, CommunityTopic } from "./api";
import type { ParticipateConfig } from "./config";

export type ParticipateAppProps = {
  config: ParticipateConfig;
  api: ParticipateApi;
  authenticated: boolean;
  onRequestSignIn(): Promise<void>;
  onNotify(message: string): void;
};

function requiredText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(form: FormData, name: string): string | undefined {
  const value = requiredText(form, name);
  return value || undefined;
}

function standardIdentityFields() {
  return <div className="field-grid">
    <label>First name<input name="firstName" autoComplete="given-name" maxLength={80} /></label>
    <label>Last name<input name="lastName" autoComplete="family-name" maxLength={80} /></label>
    <label className="span-two">Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
  </div>;
}

function ParticipationForm({ config, api, onNotify }: Pick<ParticipateAppProps, "config" | "api" | "onNotify">) {
  const [state, setState] = useState<"ready" | "submitting" | "complete">("ready");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (config.experience === "community") return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const firstName = optionalText(form, "firstName");
    const lastName = optionalText(form, "lastName");
    const payload: JsonObject = { email: requiredText(form, "email") };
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
      await api.submit(config.experience, payload);
      formElement.reset();
      setState("complete");
      onNotify(config.successHeading);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be submitted.");
      setState("ready");
    }
  }

  if (state === "complete") {
    return <section className="success" role="status">
      <span className="success-mark" aria-hidden="true">✓</span>
      <h2>{config.successHeading}</h2>
      <p>{config.successMessage}</p>
      <button className="secondary" type="button" onClick={() => setState("ready")}>Submit another response</button>
    </section>;
  }

  return <form onSubmit={submit}>
    {standardIdentityFields()}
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

function CommunityExperience({ config, api, authenticated, onRequestSignIn }: ParticipateAppProps) {
  const [categories, setCategories] = useState<CommunityCategory[]>([]);
  const [topics, setTopics] = useState<CommunityTopic[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authenticated) return;
    let current = true;
    setLoading(true);
    setError("");
    Promise.all([api.listCommunityCategories(), api.listCommunityTopics(selectedCategory || undefined)])
      .then(([categoryResult, topicResult]) => {
        if (!current) return;
        setCategories(categoryResult.categories);
        setTopics(topicResult.topics);
      })
      .catch((cause: unknown) => current && setError(cause instanceof Error ? cause.message : "Community is unavailable."))
      .finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [api, authenticated, selectedCategory]);

  if (!authenticated) {
    return <section className="sign-in-card">
      <div className="identity-mark" aria-hidden="true">S</div>
      <h2>Sign in to participate</h2>
      <p>Community discussions use your Suncoast identity. Google is the only sign-in provider.</p>
      <button type="button" onClick={() => void onRequestSignIn()}>Continue with Google</button>
    </section>;
  }

  return <section className="community" aria-busy={loading}>
    <div className="community-toolbar">
      <label>Browse by category<select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
        <option value="">All discussions</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name} ({category.topicCount})</option>)}
      </select></label>
      <button type="button" disabled title="Available after the reviewed Discourse adapter is enabled.">{config.submitLabel}</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {!error && loading && <p className="loading">Loading community discussions…</p>}
    {!error && !loading && topics.length === 0 && <div className="empty"><h2>No discussions yet</h2><p>Start the first conversation in this category.</p></div>}
    <div className="topic-list">
      {topics.map((topic) => <article key={topic.id} className="topic-card">
        <div><h2>{topic.title}</h2><p>{topic.excerpt}</p></div>
        <dl><div><dt>Replies</dt><dd>{topic.replyCount}</dd></div><div><dt>Updated</dt><dd>{new Date(topic.updatedAt).toLocaleDateString()}</dd></div></dl>
      </article>)}
    </div>
  </section>;
}

export function ParticipateApp(props: ParticipateAppProps) {
  const eyebrow = useMemo(() => props.config.experience === "community" ? "Participate together" : "Participate", [props.config.experience]);
  return <main className="participate-shell">
    <header className="intro">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{props.config.heading}</h1>
      <p className="description">{props.config.description}</p>
    </header>
    <div className="content-card">
      {props.config.experience === "community" ? <CommunityExperience {...props} /> : <ParticipationForm {...props} />}
    </div>
  </main>;
}
