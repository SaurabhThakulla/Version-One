import api, { type ApiRequestOptions } from "./axios";

export type AppVersionCheckResult = {
    updateRequired: boolean;
    minimumVersion: string;
    updateUrl: string | null;
    message: string;
};

export type AppVersionCheckResponse = {
    success: boolean;
    message: string;
    data: AppVersionCheckResult;
};

// Public endpoint - no auth. Runs on cold launch, before a session exists.
export async function checkAppVersion(
    platform: "ios" | "android",
    version: string,
    timeoutMs = 6000
): Promise<AppVersionCheckResponse> {
    // The splash screen is held until this settles. Its 6s timeout was being
    // multiplied by the cold-start retries -- three attempts plus their waits,
    // over 20s of frozen splash -- for a check that fails open anyway.
    const response = await api.get("/app-version/check", {
        params: { platform, version },
        timeout: timeoutMs,
        _skipColdStartRetry: true,
    } as ApiRequestOptions);

    return response.data;
}
