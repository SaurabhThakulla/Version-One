import api from "./axios";

export type BroadcastNotificationResult = {
    registeredDevices: number;
    attempted: number;
    queued: number;
    failed: number;
    removedInvalidTokens: number;
};

export async function broadcastNotification(payload: {
    title: string;
    description: string;
}) {
    const response = await api.post<{
        success: boolean;
        message: string;
        result: BroadcastNotificationResult;
    }>("/admin/notifications/broadcast", payload);

    return response.data;
}
