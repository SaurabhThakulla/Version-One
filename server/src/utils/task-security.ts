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

export const getTimezoneOffsetMinutes = (value: unknown) => {
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw !== "string" || !/^-?\d+$/.test(raw)) return undefined;

    const offset = Number(raw);
    return Number.isInteger(offset) && offset >= -840 && offset <= 720
        ? offset
        : undefined;
};

export const getRequestDateKey = (
    timezoneOffsetHeader: unknown,
    now = new Date()
) => getTrustedTaskDateKey(now, getTimezoneOffsetMinutes(timezoneOffsetHeader));
