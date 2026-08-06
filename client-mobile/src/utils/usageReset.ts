// Shared "N left today - resets in Xh Ym" formatting for any daily usage cap
// (meal-scan photos, text scans, ...). Originally lived only in
// MealScanScreen.tsx; pulled out so the text-scan composer can show the same
// wording without duplicating the countdown math.

const getNextLocalMidnight = () => {
    const resetDate = new Date();
    resetDate.setHours(24, 0, 0, 0);
    return resetDate;
};

// The server's resetAt is authoritative; local midnight is only a fallback for
// a missing or already-past value.
export const getResetDate = (resetAt?: string) => {
    if (resetAt) {
        const resetDate = new Date(resetAt);
        if (Number.isFinite(resetDate.getTime()) && resetDate.getTime() > Date.now()) {
            return resetDate;
        }
    }

    return getNextLocalMidnight();
};

export const formatResetCountdown = (resetDate: Date) => {
    const diffMs = Math.max(0, resetDate.getTime() - Date.now());
    const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours >= 24) {
        const days = Math.floor(hours / 24);
        const remainingHours = hours % 24;
        return remainingHours > 0 ? `${days}d ${remainingHours}h left` : `${days}d left`;
    }

    if (hours > 0) {
        return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
    }

    return `${totalMinutes}m left`;
};

export const formatResetTime = (resetDate: Date) =>
    resetDate.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
    });

// "Resets at 12:00 AM - 2h 14m left"
export const getResetLabel = (resetAt?: string) => {
    const resetDate = getResetDate(resetAt);
    return `Resets at ${formatResetTime(resetDate)} - ${formatResetCountdown(resetDate)}`;
};

export type DailyUsage = {
    remaining: number;
    resetAt?: string;
};

// "3 left today - resets at 12:00 AM - 2h 14m left"
export const getUsageResetLabel = (usage: DailyUsage | null, noun: string) => {
    if (!usage) return "";

    return `${usage.remaining} ${noun}${usage.remaining === 1 ? "" : "s"} left today - ${getResetLabel(usage.resetAt)}`;
};
