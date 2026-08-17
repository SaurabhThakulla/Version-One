/**
 * Shared cleanup for Paddle credentials pasted into env vars.
 *
 * Lives in its own module because both paddle.service.ts (checkout) and
 * paddle-catalog.service.ts (pricing) read the same API key, and
 * paddle.service already imports from paddle-catalog -- importing back the
 * other way would be a cycle.
 *
 * Sanitizing only; it never throws. Deciding whether a key is *valid* (right
 * prefix for PADDLE_ENV, not a webhook secret, not a price id) belongs to
 * paddle.service, which fails checkout loudly. Pricing must not throw on a bad
 * key -- it degrades to the stored fallback price instead of taking the paywall
 * down -- so it needs the cleanup without the verdict.
 */

/**
 * Strips the ways an API key arrives mangled from a copy-paste: a leading
 * `PADDLE_API_KEY=`, an `Authorization:` header prefix, a `Bearer ` scheme, and
 * surrounding quotes or backticks.
 */
export const sanitizePaddleApiKey = (value: string | undefined) => {
    const trimmed = value?.trim() ?? "";
    if (!trimmed) return "";

    return trimmed
        .replace(/^PADDLE_API_KEY\s*=\s*/i, "")
        .replace(/^Authorization\s*:\s*/i, "")
        .replace(/^Bearer\s+/i, "")
        .trim()
        .replace(/^["'`]+|["'`]+$/g, "")
        .trim();
};
