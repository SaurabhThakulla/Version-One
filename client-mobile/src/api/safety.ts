import api from "./axios";
import type { ProfileCatalogItem } from "./profile";
import type { UserRole } from "../types/user";

export type SafetyReportTarget = "post" | "comment" | "user";
export type SafetyReportReason =
    | "spam"
    | "harassment"
    | "hate_speech"
    | "sexual_content"
    | "violence"
    | "self_harm"
    | "misinformation"
    | "other";

export async function reportSafetyConcern(
    token: string,
    payload: {
        targetType: SafetyReportTarget;
        targetId: string;
        reason: SafetyReportReason;
        details?: string;
    }
) {
    const response = await api.post("/safety/reports", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data as { success: boolean; message: string };
}

export async function blockUser(token: string, userId: string) {
    const response = await api.post(`/safety/blocks/${userId}`, undefined, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data as { success: boolean; message: string };
}

export async function unblockUser(token: string, userId: string) {
    const response = await api.delete(`/safety/blocks/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data as { success: boolean; message: string };
}

export type BlockedUser = {
    userId: string;
    username: string;
    role: UserRole;
    avatarUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
    blockedAt: string;
};

export async function getBlockedUsers(token: string) {
    const response = await api.get("/safety/blocks", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data as {
        success: boolean;
        message: string;
        users: BlockedUser[];
    };
}
