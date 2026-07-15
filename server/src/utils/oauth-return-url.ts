export const normalizeOAuthReturnUrl = (value: string): string | null => {
    try {
        const parsed = new URL(value);
        if (parsed.username || parsed.password || parsed.search || parsed.hash) {
            return null;
        }
        return parsed.toString();
    } catch {
        return null;
    }
};

export const isAllowedOAuthReturnUrl = (
    value: string,
    allowedUrls: ReadonlySet<string>
): boolean => {
    const normalized = normalizeOAuthReturnUrl(value);
    return normalized !== null && allowedUrls.has(normalized);
};

export const appendOAuthReturnParams = (
    returnUrl: string,
    params: Record<string, string>
): string => {
    const parsed = new URL(returnUrl);
    for (const [key, value] of Object.entries(params)) {
        parsed.searchParams.set(key, value);
    }
    return parsed.toString();
};

const escapeHtmlAttribute = (value: string) => value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

export const renderOAuthRedirectPage = (url: string): string => {
    const escapedUrl = escapeHtmlAttribute(url);
    return `<!doctype html><html><head><meta charset="utf-8">` +
        `<meta name="referrer" content="no-referrer">` +
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'">` +
        `<meta http-equiv="refresh" content="0;url=${escapedUrl}">` +
        `<meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
        `<body>Completing sign-in. <a href="${escapedUrl}" rel="noreferrer">Continue</a></body></html>`;
};
