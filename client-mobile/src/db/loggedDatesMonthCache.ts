import { getSQLiteDb, nowIso } from "./sqlite";

type LoggedMonthCacheRow = {
    userId: string;
    scopeKey: string;
    monthKey: string;
    datesJson: string;
    isComplete: number;
    fetchedAt: string | null;
    updatedAt: string;
};

export type LoggedMonthCache = {
    monthKey: string;
    dates: string[];
    isComplete: boolean;
    fetchedAt: string | null;
};

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

export const getMonthKeyFromDateKey = (dateKey: string) => dateKey.slice(0, 7);

const normalizeDates = (dates: string[], monthKey: string) => (
    Array.from(new Set(dates.filter((date) => (
        DATE_KEY_PATTERN.test(date) && date.startsWith(`${monthKey}-`)
    )))).sort()
);

const parseDatesJson = (datesJson: string, monthKey: string) => {
    try {
        const parsed = JSON.parse(datesJson);
        return Array.isArray(parsed)
            ? normalizeDates(parsed.filter((item): item is string => typeof item === "string"), monthKey)
            : [];
    } catch {
        return [];
    }
};

const toCache = (row: LoggedMonthCacheRow): LoggedMonthCache => ({
    monthKey: row.monthKey,
    dates: parseDatesJson(row.datesJson, row.monthKey),
    isComplete: row.isComplete === 1,
    fetchedAt: row.fetchedAt,
});

export async function getLoggedMonthCache(
    userId: string,
    scopeKey: string,
    monthKey: string,
    options: { requireComplete?: boolean } = {}
) {
    if (!MONTH_KEY_PATTERN.test(monthKey)) {
        return null;
    }

    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<LoggedMonthCacheRow>(
        `SELECT * FROM logged_dates_month_cache
        WHERE userId = ? AND scopeKey = ? AND monthKey = ?
        LIMIT 1`,
        [userId, scopeKey, monthKey]
    );

    if (!row || (options.requireComplete && row.isComplete !== 1)) {
        return null;
    }

    return toCache(row);
}

export async function saveLoggedMonthCache(
    userId: string,
    scopeKey: string,
    monthKey: string,
    dates: string[],
    isComplete = true
) {
    if (!MONTH_KEY_PATTERN.test(monthKey)) {
        return;
    }

    const existing = await getLoggedMonthCache(userId, scopeKey, monthKey);
    const updatedAt = nowIso();
    const nextDates = normalizeDates(
        isComplete && existing?.isComplete
            ? dates
            : [...(existing?.dates ?? []), ...dates],
        monthKey
    );
    const nextIsComplete = isComplete || existing?.isComplete === true;
    const nextFetchedAt = isComplete ? updatedAt : existing?.fetchedAt ?? null;
    const db = await getSQLiteDb();

    await db.runAsync(
        `INSERT INTO logged_dates_month_cache (
            userId,
            scopeKey,
            monthKey,
            datesJson,
            isComplete,
            fetchedAt,
            updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(userId, scopeKey, monthKey) DO UPDATE SET
            datesJson = excluded.datesJson,
            isComplete = excluded.isComplete,
            fetchedAt = excluded.fetchedAt,
            updatedAt = excluded.updatedAt`,
        [
            userId,
            scopeKey,
            monthKey,
            JSON.stringify(nextDates),
            nextIsComplete ? 1 : 0,
            nextFetchedAt,
            updatedAt,
        ]
    );
}

export async function setCachedLoggedDate(
    userId: string,
    scopeKey: string,
    dateKey: string,
    hasLoggedEntry: boolean
) {
    if (!DATE_KEY_PATTERN.test(dateKey)) {
        return;
    }

    const monthKey = getMonthKeyFromDateKey(dateKey);
    const existing = await getLoggedMonthCache(userId, scopeKey, monthKey);
    if (!existing && !hasLoggedEntry) {
        return;
    }

    const dates = new Set(existing?.dates ?? []);
    if (hasLoggedEntry) {
        dates.add(dateKey);
    } else {
        dates.delete(dateKey);
    }

    await saveLoggedMonthCache(
        userId,
        scopeKey,
        monthKey,
        Array.from(dates),
        existing?.isComplete === true
    );
}
