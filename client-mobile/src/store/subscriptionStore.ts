import { create } from "zustand";

import type {
    CustomerInfo,
    PurchasesOfferings,
    RevenueCatOperationError,
    RevenueCatPlan,
} from "../services/revenueCat";

type SubscriptionStoreState = {
    isConfigured: boolean;
    isInitializing: boolean;
    isRefreshing: boolean;
    isPurchasing: boolean;
    // The selected custom package is identified by both tier and billing period.
    purchasingPlan: RevenueCatPlan | null;
    isRestoring: boolean;
    isPresentingPaywall: boolean;
    isPresentingCustomerCenter: boolean;
    appUserID: string | null;
    syncedAppUserID: string | null;
    identityRevision: number;
    customerInfo: CustomerInfo | null;
    offerings: PurchasesOfferings | null;
    error: RevenueCatOperationError | null;
    lastUpdatedAt: string | null;
    beginIdentitySync: (appUserID: string | null) => number;
    completeIdentitySync: (
        appUserID: string | null,
        identityRevision: number,
        customerInfo: CustomerInfo | null
    ) => void;
    setConfigured: (configured: boolean) => void;
    setInitializing: (initializing: boolean) => void;
    setRefreshing: (refreshing: boolean) => void;
    setPurchasingPlan: (plan: RevenueCatPlan | null) => void;
    setRestoring: (restoring: boolean) => void;
    setPresentingPaywall: (presenting: boolean) => void;
    setPresentingCustomerCenter: (presenting: boolean) => void;
    setCustomerInfo: (customerInfo: CustomerInfo | null) => void;
    setOfferings: (offerings: PurchasesOfferings | null) => void;
    setError: (error: RevenueCatOperationError | null) => void;
};

export const useSubscriptionStore = create<SubscriptionStoreState>((set) => ({
    isConfigured: false,
    isInitializing: false,
    isRefreshing: false,
    isPurchasing: false,
    purchasingPlan: null,
    isRestoring: false,
    isPresentingPaywall: false,
    isPresentingCustomerCenter: false,
    appUserID: null,
    syncedAppUserID: null,
    identityRevision: 0,
    customerInfo: null,
    offerings: null,
    error: null,
    lastUpdatedAt: null,
    beginIdentitySync: (appUserID) => {
        let nextRevision = 0;
        set((state) => {
            nextRevision = state.identityRevision + 1;
            return {
                appUserID,
                syncedAppUserID: null,
                identityRevision: nextRevision,
                isInitializing: Boolean(appUserID),
                customerInfo: null,
                offerings: null,
                error: null,
            };
        });
        return nextRevision;
    },
    completeIdentitySync: (appUserID, identityRevision, customerInfo) =>
        set((state) => {
            if (
                state.appUserID !== appUserID ||
                state.identityRevision !== identityRevision
            ) {
                return state;
            }

            return {
                syncedAppUserID: appUserID,
                customerInfo,
                lastUpdatedAt: customerInfo ? new Date().toISOString() : null,
            };
        }),
    setConfigured: (isConfigured) => set({ isConfigured }),
    setInitializing: (isInitializing) => set({ isInitializing }),
    setRefreshing: (isRefreshing) => set({ isRefreshing }),
    setPurchasingPlan: (purchasingPlan) =>
        set({
            isPurchasing: purchasingPlan !== null,
            purchasingPlan: purchasingPlan ? { ...purchasingPlan } : null,
        }),
    setRestoring: (isRestoring) => set({ isRestoring }),
    setPresentingPaywall: (isPresentingPaywall) => set({ isPresentingPaywall }),
    setPresentingCustomerCenter: (isPresentingCustomerCenter) =>
        set({ isPresentingCustomerCenter }),
    setCustomerInfo: (customerInfo) =>
        set({ customerInfo, lastUpdatedAt: new Date().toISOString() }),
    setOfferings: (offerings) => set({ offerings }),
    setError: (error) => set({ error }),
}));
