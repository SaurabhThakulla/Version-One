import { useEffect } from "react";
import { AppState } from "react-native";

import {
    getRevenueCatCustomerInfo,
    getRevenueCatOfferings,
    ensureRevenueCatConfigured,
    normalizeRevenueCatError,
    setRevenueCatCustomerAttributes,
    subscribeToRevenueCatCustomerInfo,
    synchronizeRevenueCatUser,
} from "../services/revenueCat";
import { isRevenueCatNativePlatform } from "../config/revenueCat";
import { useAuthStore } from "../store/authStore";
import { useSubscriptionStore } from "../store/subscriptionStore";

const isRetryableRevenueCatInitializationError = (
    kind: ReturnType<typeof normalizeRevenueCatError>["kind"]
) => kind === "network" || kind === "unknown" || kind === "busy" || kind === "store";

export default function RevenueCatBridge() {
    const isAuthHydrated = useAuthStore((state) => state.isHydrated);
    const user = useAuthStore((state) => state.user);

    useEffect(() => {
        if (!isRevenueCatNativePlatform || !isAuthHydrated) {
            return;
        }

        const appUserID = user?.id ?? null;
        let cancelled = false;
        let unsubscribe: (() => void) | undefined;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        let retryAttempt = 0;
        const store = useSubscriptionStore.getState();
        const identityRevision = store.beginIdentitySync(appUserID);

        const synchronize = async () => {
            if (cancelled) {
                return;
            }

            let identitySynchronized = false;
            store.setInitializing(true);
            store.setError(null);

            try {
                await ensureRevenueCatConfigured(appUserID);
                useSubscriptionStore.getState().setConfigured(true);

                if (cancelled) {
                    return;
                }

                const customerInfo = await synchronizeRevenueCatUser(appUserID);

                if (cancelled) {
                    return;
                }

                const latestStore = useSubscriptionStore.getState();
                latestStore.setConfigured(true);

                if (
                    latestStore.appUserID !== appUserID ||
                    latestStore.identityRevision !== identityRevision
                ) {
                    return;
                }

                if (!appUserID) {
                    latestStore.completeIdentitySync(null, identityRevision, null);
                    latestStore.setOfferings(null);
                    latestStore.setInitializing(false);
                    retryAttempt = 0;
                    return;
                }

                latestStore.completeIdentitySync(
                    appUserID,
                    identityRevision,
                    customerInfo
                );
                identitySynchronized = true;
                retryAttempt = 0;
                latestStore.setError(null);
                latestStore.setInitializing(false);
                unsubscribe = subscribeToRevenueCatCustomerInfo((updatedInfo) => {
                    const currentStore = useSubscriptionStore.getState();
                    if (
                        currentStore.appUserID === appUserID &&
                        currentStore.syncedAppUserID === appUserID &&
                        currentStore.identityRevision === identityRevision
                    ) {
                        currentStore.setCustomerInfo(updatedInfo);
                    }
                });

                if (cancelled) {
                    unsubscribe();
                    unsubscribe = undefined;
                    return;
                }

                try {
                    const offerings = await setRevenueCatCustomerAttributes(
                        {
                            email: user?.email ?? null,
                            displayName: user?.username ?? null,
                        },
                        appUserID
                    );

                    if (
                        !cancelled &&
                        useSubscriptionStore.getState().appUserID === appUserID &&
                        useSubscriptionStore.getState().syncedAppUserID === appUserID &&
                        useSubscriptionStore.getState().identityRevision === identityRevision
                    ) {
                        useSubscriptionStore.getState().setOfferings(offerings);
                    }
                } catch (attributeError) {
                    console.warn(
                        "RevenueCat customer attributes or offerings could not be updated:",
                        normalizeRevenueCatError(attributeError).message
                    );
                }
            } catch (error) {
                if (
                    !cancelled &&
                    useSubscriptionStore.getState().appUserID === appUserID &&
                    useSubscriptionStore.getState().identityRevision === identityRevision
                ) {
                    const normalized = normalizeRevenueCatError(error);
                    if (!identitySynchronized) {
                        useSubscriptionStore.getState().setError(normalized);
                        if (
                            isRetryableRevenueCatInitializationError(
                                normalized.kind
                            ) &&
                            retryAttempt < 5
                        ) {
                            const retryDelay = Math.min(
                                30_000,
                                1_000 * 2 ** retryAttempt
                            );
                            retryAttempt += 1;
                            retryTimer = setTimeout(() => {
                                retryTimer = null;
                                void synchronize();
                            }, retryDelay);
                        }
                    }
                    console.warn("RevenueCat initialization failed:", normalized.message);
                }
            } finally {
                if (
                    !cancelled &&
                    useSubscriptionStore.getState().appUserID === appUserID &&
                    useSubscriptionStore.getState().identityRevision === identityRevision
                ) {
                    useSubscriptionStore.getState().setInitializing(false);
                }
            }
        };

        void synchronize();
        const retryOnForeground = AppState.addEventListener("change", (state) => {
            if (state !== "active") {
                return;
            }

            const currentStore = useSubscriptionStore.getState();
            if (
                currentStore.appUserID !== appUserID ||
                currentStore.identityRevision !== identityRevision ||
                currentStore.syncedAppUserID === appUserID ||
                currentStore.isInitializing ||
                (currentStore.error !== null &&
                    !isRetryableRevenueCatInitializationError(
                        currentStore.error.kind
                    ))
            ) {
                return;
            }

            if (retryTimer) {
                clearTimeout(retryTimer);
                retryTimer = null;
            }
            void synchronize();
        });

        return () => {
            cancelled = true;
            if (retryTimer) {
                clearTimeout(retryTimer);
            }
            retryOnForeground.remove();
            unsubscribe?.();
        };
    }, [isAuthHydrated, user?.email, user?.id, user?.username]);

    useEffect(() => {
        if (!isAuthHydrated || !user?.id) {
            return;
        }

        const appUserID = user.id;
        const subscription = AppState.addEventListener("change", (state) => {
            if (state !== "active") {
                return;
            }

            const currentStore = useSubscriptionStore.getState();
            if (
                currentStore.appUserID !== appUserID ||
                currentStore.syncedAppUserID !== appUserID ||
                currentStore.isInitializing
            ) {
                return;
            }

            const identityRevision = currentStore.identityRevision;
            void getRevenueCatCustomerInfo(appUserID)
                .then((customerInfo) => {
                    const latestStore = useSubscriptionStore.getState();
                    if (
                        latestStore.appUserID !== appUserID ||
                        latestStore.syncedAppUserID !== appUserID ||
                        latestStore.identityRevision !== identityRevision
                    ) {
                        return;
                    }

                    latestStore.setCustomerInfo(customerInfo);
                    latestStore.setError(null);
                })
                .catch((error) => {
                    const latestStore = useSubscriptionStore.getState();
                    if (
                        latestStore.appUserID === appUserID &&
                        latestStore.syncedAppUserID === appUserID &&
                        latestStore.identityRevision === identityRevision
                    ) {
                        latestStore.setError(normalizeRevenueCatError(error));
                    }
                });

            void getRevenueCatOfferings(appUserID)
                .then((offerings) => {
                    const latestStore = useSubscriptionStore.getState();
                    if (
                        latestStore.appUserID === appUserID &&
                        latestStore.syncedAppUserID === appUserID &&
                        latestStore.identityRevision === identityRevision
                    ) {
                        latestStore.setOfferings(offerings);
                    }
                })
                .catch((error) => {
                    console.warn(
                        "RevenueCat offerings refresh failed:",
                        normalizeRevenueCatError(error).message
                    );
                });
        });

        return () => subscription.remove();
    }, [isAuthHydrated, user?.id]);

    return null;
}
