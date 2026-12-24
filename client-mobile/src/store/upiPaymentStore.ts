import { create } from "zustand";

import type { UpiOrder } from "../api/shop";

type UpiPaymentState = {
    order: UpiOrder | null;
    /** Resolves true once the payment is confirmed, false if closed before that. */
    pay: (order: UpiOrder) => Promise<boolean>;
    finish: (paid: boolean) => void;
};

let resolvePayment: ((paid: boolean) => void) | null = null;

// UpiPaymentSheet is mounted once at the app root, so the paywall and Settings
// both await a payment the way they await the Paddle browser.
export const useUpiPaymentStore = create<UpiPaymentState>((set) => ({
    order: null,
    pay: (order) => {
        resolvePayment?.(false);
        set({ order });
        return new Promise((resolve) => {
            resolvePayment = resolve;
        });
    },
    finish: (paid) => {
        set({ order: null });
        resolvePayment?.(paid);
        resolvePayment = null;
    },
}));
