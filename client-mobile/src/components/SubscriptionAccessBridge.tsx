import { useEffect } from "react";
import { AppState } from "react-native";

import { refreshSubscriptionAccess } from "../services/subscriptionAccess";
import { useAuthStore } from "../store/authStore";
import { useSubscriptionAccessStore } from "../store/subscriptionAccessStore";
import { useSubscriptionStore } from "../store/subscriptionStore";

const REFRESH_INTERVAL_MS = 5 * 60 * 1_000;

export default function SubscriptionAccessBridge() {
    const isAuthHydrated = useAuthStore((state) => state.isHydrated);
    const accessToken = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const pendingOnboarding = useAuthStore(
        (state) => state.pendingSignupOnboarding
    );
    const syncedAppUserID = useSubscriptionStore(
        (state) => state.syncedAppUserID
    );
    const customerInfoUpdatedAt = useSubscriptionStore(
        (state) => state.lastUpdatedAt
    );
    const accessExpiresAt = useSubscriptionAccessStore(
        (state) => state.access?.expiresAt ?? null
    );

    useEffect(() => {
        if (!isAuthHydrated || !accessToken || !userId) {
            useSubscriptionAccessStore.getState().clearSession();
            return;
        }

        useSubscriptionAccessStore.getState().beginSession(userId);
        if (!pendingOnboarding) {
            void refreshSubscriptionAccess(userId);
        }
    }, [accessToken, isAuthHydrated, pendingOnboarding, userId]);

    // RevenueCatBridge logs an anonymous SDK customer into the authenticated
    // UUID. The backend performs an authoritative refresh; CustomerInfo itself
    // never unlocks application routes.
    useEffect(() => {
        if (
            !accessToken ||
            !userId ||
            pendingOnboarding ||
            syncedAppUserID !== userId
        ) {
            return;
        }

        void refreshSubscriptionAccess(userId, {
            attempts: 5,
            authoritative: true,
        });
    }, [
        accessToken,
        customerInfoUpdatedAt,
        pendingOnboarding,
        syncedAppUserID,
        userId,
    ]);

    useEffect(() => {
        if (!accessToken || !userId || pendingOnboarding) {
            return;
        }

        const refresh = () => void refreshSubscriptionAccess(userId);
        const interval = setInterval(refresh, REFRESH_INTERVAL_MS);
        const appState = AppState.addEventListener("change", (state) => {
            if (state === "active") {
                refresh();
            }
        });

        return () => {
            clearInterval(interval);
            appState.remove();
        };
    }, [accessToken, pendingOnboarding, userId]);

    useEffect(() => {
        if (!accessToken || !userId || !accessExpiresAt) {
            return;
        }

        const expiresAtMs = new Date(accessExpiresAt).getTime();
        if (!Number.isFinite(expiresAtMs)) {
            return;
        }
        const delay = Math.max(0, expiresAtMs - Date.now() + 250);
        const timer = setTimeout(
            () => void refreshSubscriptionAccess(userId),
            Math.min(delay, 2_147_483_647)
        );
        return () => clearTimeout(timer);
    }, [accessExpiresAt, accessToken, userId]);

    return null;
}
