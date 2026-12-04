import type { JsonObject, JsonValue } from "@dotcomrow/shell-contract";

export const experienceKinds = ["waitlist", "subscribe", "feedback", "contact", "community"] as const;
export type ExperienceKind = (typeof experienceKinds)[number];
export const presentationKinds = ["page", "inline"] as const;
export type PresentationKind = (typeof presentationKinds)[number];

export type InitialEnrollment = {
  available: boolean;
  permission: NotificationPermission | "unsupported";
  email?: string;
  emailValidationId?: string;
  emailValidationStatus?: "pending" | "validated" | "failed" | "expired";
  routineNotificationsEnabled?: boolean;
};

export type ParticipateConfig = {
  experience: ExperienceKind;
  presentation: PresentationKind;
  eyebrow: string;
  heading: string;
  description: string;
  emailLabel: string;
  emailPlaceholder: string;
  submitLabel: string;
  successHeading: string;
  successMessage: string;
  privacyNotice: string;
  feedbackCategories: string[];
  initialEnrollment: InitialEnrollment | null;
};

const defaults: Record<ExperienceKind, Pick<ParticipateConfig,
  "heading" | "description" | "submitLabel" | "successHeading" | "successMessage" | "privacyNotice"
>> = {
  waitlist: {
    heading: "Join the waitlist",
    description: "Tell us where to send updates as new Suncoast services become available.",
    submitLabel: "Join the waitlist",
    successHeading: "You're on the list",
    successMessage: "We'll keep you informed as availability expands.",
    privacyNotice: "We'll use your information only for this request and the communication choices you make.",
  },
  subscribe: {
    heading: "Subscribe for updates",
    description: "Choose the updates you'd like to receive.",
    submitLabel: "Save subscriptions",
    successHeading: "Subscription saved",
    successMessage: "Your communication choices have been recorded.",
    privacyNotice: "You can change your communication choices at any time.",
  },
  feedback: {
    heading: "Send feedback",
    description: "Share an idea, report a problem, or tell us what would make the platform more useful.",
    submitLabel: "Send feedback",
    successHeading: "Feedback received",
    successMessage: "Thank you for helping us improve Suncoast Systems.",
    privacyNotice: "Please do not include passwords, credentials, or other secrets.",
  },
  contact: {
    heading: "Contact",
    description: "Send a message to the Suncoast Systems team.",
    submitLabel: "Send message",
    successHeading: "Message sent",
    successMessage: "Your message has been received and will be reviewed.",
    privacyNotice: "Please do not include passwords, credentials, or other secrets.",
  },
  community: {
    heading: "Community",
    description: "Join authenticated conversations with the Suncoast Systems community.",
    submitLabel: "Start a discussion",
    successHeading: "Discussion created",
    successMessage: "Your discussion is now available to the community.",
    privacyNotice: "Community participation uses your Suncoast identity. Google is the sign-in provider.",
  },
};

function text(value: JsonValue | undefined, fallback: string, maxLength: number): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, maxLength) : fallback;
}

function optionalString(value: JsonValue | undefined, maximumLength: number): string | undefined {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, maximumLength)
    : undefined;
}

export function parseInitialEnrollment(value: JsonValue | undefined): InitialEnrollment | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  const candidate = value as JsonObject;
  const permission = candidate.permission;
  if (
    typeof candidate.available !== "boolean"
    || typeof permission !== "string"
    || !["default", "denied", "granted", "unsupported"].includes(permission)
  ) return null;
  const validationStatus = candidate.emailValidationStatus;
  const email = optionalString(candidate.email, 254);
  const emailValidationId = optionalString(candidate.emailValidationId, 128);
  return {
    available: candidate.available,
    permission: permission as InitialEnrollment["permission"],
    ...(email ? { email } : {}),
    ...(emailValidationId ? { emailValidationId } : {}),
    ...(typeof validationStatus === "string"
      && ["pending", "validated", "failed", "expired"].includes(validationStatus)
      ? { emailValidationStatus: validationStatus as InitialEnrollment["emailValidationStatus"] }
      : {}),
    ...(typeof candidate.routineNotificationsEnabled === "boolean"
      ? { routineNotificationsEnabled: candidate.routineNotificationsEnabled }
      : {}),
  };
}

export function shouldApplyClientEnrollmentSnapshot(
  initialEnrollment: InitialEnrollment | null,
  refreshSettled: boolean,
): boolean {
  return initialEnrollment === null || refreshSettled;
}

export function parseParticipateConfig(props: JsonObject): ParticipateConfig {
  const experience = typeof props.experience === "string" && experienceKinds.includes(props.experience as ExperienceKind)
    ? props.experience as ExperienceKind
    : "waitlist";
  const fallback = defaults[experience];
  const presentation = typeof props.presentation === "string" && presentationKinds.includes(props.presentation as PresentationKind)
    ? props.presentation as PresentationKind
    : "page";
  const rawCategories = Array.isArray(props.feedbackCategories) ? props.feedbackCategories : [];
  const feedbackCategories = rawCategories
    .filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
    .slice(0, 12)
    .map((value) => value.trim().slice(0, 60));
  return {
    experience,
    presentation,
    eyebrow: text(props.eyebrow, experience === "community" ? "Participate together" : "Participate", 80),
    heading: text(props.heading, fallback.heading, 120),
    description: text(props.description, fallback.description, 600),
    emailLabel: text(props.emailLabel, "Email address", 80),
    emailPlaceholder: text(props.emailPlaceholder, "Your email address", 120),
    submitLabel: text(props.submitLabel, fallback.submitLabel, 60),
    successHeading: text(props.successHeading, fallback.successHeading, 120),
    successMessage: text(props.successMessage, fallback.successMessage, 600),
    privacyNotice: text(props.privacyNotice, fallback.privacyNotice, 600),
    feedbackCategories: feedbackCategories.length > 0 ? feedbackCategories : ["Suggestion", "Problem", "Question", "Other"],
    initialEnrollment: parseInitialEnrollment(props.initialEnrollment),
  };
}
