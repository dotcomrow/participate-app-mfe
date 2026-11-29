import type { JsonObject, ShellRuntimeV1 } from "@dotcomrow/shell-contract";
import type { ExperienceKind } from "./config";

export type SubmissionResult = { submissionId: string; status: "accepted" };
export type CommunityCategory = { id: string; name: string; description: string | null; topicCount: number };
export type CommunityTopic = { id: string; title: string; excerpt: string; categoryId: string; replyCount: number; updatedAt: string };
export type CommunityPost = { id: string; authorName: string; bodyHtml: string; createdAt: string; updatedAt: string | null };
export type CommunityTopicDetail = CommunityTopic & { posts: CommunityPost[] };

export class ParticipateApiError extends Error {
  constructor(message: string, readonly code: string, readonly retryable: boolean) {
    super(message);
    this.name = "ParticipateApiError";
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function operationName(operationId: string): string {
  return `Participate${operationId[0]?.toUpperCase() ?? ""}${operationId.slice(1)}`;
}

function idempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `participate-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createParticipateApiClient(runtime: ShellRuntimeV1) {
  const request = async <T>(service: "participation" | "community", operationId: string, input: JsonObject = {}): Promise<T> => {
    const fieldName = `gravitee_${service}_service_${operationId.toLowerCase()}`;
    const graphqlOperationName = operationName(operationId);
    const scopedInput: JsonObject = service === "community" ? {
      ...input,
      headers: {
        ...(asRecord(input.headers) as JsonObject),
        "X-Suncoast-Release-Channel": runtime.app.releaseChannel,
      },
    } : input;
    const result = await runtime.services.graphql.execute<JsonObject>({
      target: "platform-graphql",
      transport: "websocket",
      document: `mutation ${graphqlOperationName}($input: json!) { ${fieldName}(input: $input) }`,
      operationName: graphqlOperationName,
      variables: { input: scopedInput },
      cacheMode: "bypass",
      signal: runtime.signal,
    } as Parameters<typeof runtime.services.graphql.execute<JsonObject>>[0] & { transport: "websocket" });
    if (!result.ok) throw new ParticipateApiError(result.error.message, result.error.code, result.error.retryable);
    const errors = result.value.errors;
    if (Array.isArray(errors) && errors.length > 0) {
      const first = asRecord(errors[0]);
      throw new ParticipateApiError(typeof first.message === "string" ? first.message : "The request failed.", "GRAPHQL_ACTION_FAILED", false);
    }
    const data = asRecord(result.value.data);
    if (!(fieldName in data)) throw new ParticipateApiError(`Action ${fieldName} returned no data.`, "GRAPHQL_ACTION_EMPTY", true);
    return data[fieldName] as T;
  };

  return {
    submit: (kind: Exclude<ExperienceKind, "community">, payload: JsonObject) => request<SubmissionResult>("participation", "submitParticipation", {
      headers: { "Idempotency-Key": idempotencyKey() },
      body: { kind, ...payload },
    }),
    listCommunityCategories: () => request<{ categories: CommunityCategory[] }>("community", "listCommunityCategories"),
    listCommunityTopics: (categoryId?: string) => request<{ topics: CommunityTopic[] }>("community", "listCommunityTopics", {
      query: categoryId ? { categoryId } : {},
    }),
    getCommunityTopic: (topicId: string) => request<{ topic: CommunityTopicDetail }>("community", "getCommunityTopic", {
      path: { topicId },
    }),
    createCommunityTopic: (input: { categoryId: string; title: string; body: string }) => request<{ topic: CommunityTopic }>("community", "createCommunityTopic", {
      headers: { "Idempotency-Key": idempotencyKey() },
      body: input,
    }),
    replyToCommunityTopic: (topicId: string, body: string) => request<{ post: CommunityPost }>("community", "replyToCommunityTopic", {
      path: { topicId },
      headers: { "Idempotency-Key": idempotencyKey() },
      body: { body },
    }),
  };
}

export type ParticipateApi = ReturnType<typeof createParticipateApiClient>;
