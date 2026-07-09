import { getSQLiteDb, nowIso } from "./sqlite";

type FoodDiaryLoggedMonthCacheRow = {
    userId: string;
    monthKey: string;
    datesJson: string;
    isComplete: number;
    fetchedAt: string | null;
    updatedAt: string;
};

export type FoodDiaryLoggedMonthCache = {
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

const toCache = (row: FoodDiaryLoggedMonthCacheRow): FoodDiaryLoggedMonthCache => ({
    monthKey: row.monthKey,
    dates: parseDatesJson(row.datesJson, row.monthKey),
    isComplete: row.isComplete === 1,
    fetchedAt: row.fetchedAt,
});

export async function getFoodDiaryLoggedMonthCache(
    userId: string,
    monthKey: string,
    options: { requireComplete?: boolean } = {}
) {
    if (!MONTH_KEY_PATTERN.test(monthKey)) {
        return null;
    }

    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<FoodDiaryLoggedMonthCacheRow>(
        `SELECT * FROM food_diary_logged_month_cache
        WHERE userId = ? AND monthKey = ?
        LIMIT 1`,
        [userId, monthKey]
    );

    if (!row || (options.requireComplete && row.isComplete !== 1)) {
        return null;
    }

    return toCache(row);
}

export async function saveFoodDiaryLoggedMonthCache(
    userId: string,
    monthKey: string,
    dates: string[],
    isComplete = true
) {
    if (!MONTH_KEY_PATTERN.test(monthKey)) {
        return;
    }

    const existing = await getFoodDiaryLoggedMonthCache(userId, monthKey);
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
        `INSERT INTO food_diary_logged_month_cache (
            userId,
            monthKey,
            datesJson,
            isComplete,
            fetchedAt,
            updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(userId, monthKey) DO UPDATE SET
            datesJson = excluded.datesJson,
            isComplete = excluded.isComplete,
            fetchedAt = excluded.fetchedAt,
            updatedAt = excluded.updatedAt`,
        [
            userId,
            monthKey,
            JSON.stringify(nextDates),
            nextIsComplete ? 1 : 0,
            nextFetchedAt,
            updatedAt,
        ]
    );
}

export async function setCachedFoodDiaryLoggedDate(
    userId: string,
    dateKey: string,
    hasLoggedMeal: boolean
) {
    if (!DATE_KEY_PATTERN.test(dateKey)) {
        return;
    }

    const monthKey = getMonthKeyFromDateKey(dateKey);
    const existing = await getFoodDiaryLoggedMonthCache(userId, monthKey);
    if (!existing && !hasLoggedMeal) {
        return;
    }

    const dates = new Set(existing?.dates ?? []);
    if (hasLoggedMeal) {
        dates.add(dateKey);
    } else {
        dates.delete(dateKey);
    }

    await saveFoodDiaryLoggedMonthCache(
        userId,
        monthKey,
        Array.from(dates),
        existing?.isComplete === true
    );
}
