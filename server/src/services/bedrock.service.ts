import { logWarning } from "../utils/logger.js";

// Amazon Bedrock is the only AI provider, reached through its OpenAI-compatible
// endpoint. The key is a Bedrock-only API key, never an account-wide IAM key.
const BEDROCK_CHAT_URL =
    "https://bedrock-runtime.ap-south-1.amazonaws.com/openai/v1/chat/completions";
// A 9-item meal is about 2,000 tokens.
const MAX_OUTPUT_TOKENS = 8000;
// Below this, a second attempt cannot finish in time.
const MIN_RETRY_BUDGET_MS = 4000;
const RETRY_DELAY_MS = 400;

export const isBedrockConfigured = () =>
    Boolean(process.env.AWS_BEARER_TOKEN_BEDROCK?.trim());

export type BedrockRequest = {
    model: string;
    content: unknown;
    response_format?: unknown;
    reasoning_effort?: string;
};

export const extractJson = (text: string): unknown => {
    // gpt-oss puts its reasoning in front of the answer, braces and all.
    const answer = text.replace(/^\s*<reasoning>[\s\S]*?<\/reasoning>/, "").trim();
    try {
        return JSON.parse(answer);
    } catch {
        const firstBrace = answer.indexOf("{");
        const lastBrace = answer.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            return JSON.parse(answer.slice(firstBrace, lastBrace + 1));
        }
        throw new Error("Bedrock returned a non-JSON response");
    }
};

/**
 * Asks a model for JSON and validates it with `parse`, answering before
 * `deadline` (epoch ms). There is no other provider to fall back to, so a
 * throttle, a 5xx or an answer that fails validation gets one more attempt.
 */
export const askBedrock = async <T>(
    { model, content, ...options }: BedrockRequest,
    deadline: number,
    parse: (json: unknown) => T
): Promise<{ result: T; raw: unknown }> => {
    const body = JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        ...options,
        messages: [{ role: "user", content }],
    });

    for (let attempt = 1; ; attempt += 1) {
        // A timeout, an unreachable host or a rejected request throws straight
        // out: the first has spent the time, the last would only fail again.
        const response = await fetch(BEDROCK_CHAT_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${process.env.AWS_BEARER_TOKEN_BEDROCK?.trim()}`,
            },
            body,
            signal: AbortSignal.timeout(Math.max(0, deadline - Date.now())),
        });

        let failure: unknown;
        if (response.ok) {
            const raw = (await response.json()) as any;
            try {
                const text = raw?.choices?.[0]?.message?.content ?? "";
                return { result: parse(extractJson(text)), raw };
            } catch (error) {
                failure = error;
            }
        } else {
            const detail = (await response.text()).slice(0, 300);
            failure = new Error(`Bedrock request failed (${response.status}): ${detail}`);
            if (response.status < 500 && response.status !== 429) throw failure;
        }

        if (attempt === 2 || deadline - Date.now() < MIN_RETRY_BUDGET_MS) throw failure;
        logWarning("bedrock.retrying", failure);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
};
