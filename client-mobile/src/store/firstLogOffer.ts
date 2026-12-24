import AsyncStorage from "@react-native-async-storage/async-storage";

// Set when onboarding ends and cleared once the plans have been shown, so a new
// user sees the price after logging something, and accounts from before never do.
const key = (userId: string) => `aurax_first_log_offer_${userId}`;

export async function isFirstLogOfferPending(userId: string) {
    return (await AsyncStorage.getItem(key(userId)).catch(() => null)) === "1";
}

/** Best effort: the worst case is an offer not shown, or shown once more. */
export async function setFirstLogOfferPending(userId: string, pending: boolean) {
    await (pending
        ? AsyncStorage.setItem(key(userId), "1")
        : AsyncStorage.removeItem(key(userId))
    ).catch(() => undefined);
}
