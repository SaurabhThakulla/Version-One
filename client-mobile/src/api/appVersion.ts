import api from "./axios";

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
    const response = await api.get("/app-version/check", {
        params: { platform, version },
        timeout: timeoutMs,
    });

    return response.data;
}
