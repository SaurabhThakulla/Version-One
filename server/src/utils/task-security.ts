export const isAllowedTaskMutationDate = (
    requestedDate: string | undefined,
    trustedToday: string
) => requestedDate === undefined || requestedDate === trustedToday;

export const getTrustedTaskDateKey = (
    now: Date,
    timezoneOffsetMinutes?: number
) => {
    if (timezoneOffsetMinutes === undefined) {
        return now.toISOString().slice(0, 10);
    }

    return new Date(
        now.getTime() - timezoneOffsetMinutes * 60_000
    ).toISOString().slice(0, 10);
};
