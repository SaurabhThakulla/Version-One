import api from "./axios";

export type PushNotificationPlatform = "android" | "ios";

export async function registerPushNotificationDevice(
    token: string,
    platform: PushNotificationPlatform
) {
    const response = await api.post("/notifications/register", {
        token,
        platform,
    });

    return response.data;
}

export async function unregisterPushNotificationDevice(token: string) {
    const response = await api.delete("/notifications/register", {
        data: { token },
    });

    return response.data;
}
