export type AuraActivityPoint = {
    label: string;
    aura: number;
};

export type AuraActivityRange = {
    totalAura: number;
    points: AuraActivityPoint[];
};

export type ProfileAuraActivity = {
    weekly: AuraActivityRange;
    monthly: AuraActivityRange;
    threeMonths: AuraActivityRange | null;
    yearly: AuraActivityRange | null;
};

export type AuraActivityBucket = {
    start: Date;
    aura: number;
};

const DAY_MS = 86_400_000;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_LABELS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const startOfUtcDay = (date: Date) => new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
));

const addUtcDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const toRange = (points: AuraActivityPoint[]): AuraActivityRange => ({
    totalAura: points.reduce((total, point) => total + point.aura, 0),
    points,
});

const formatDayLabel = (date: Date) => `${MONTH_LABELS[date.getUTCMonth()]} ${date.getUTCDate()}`;

const buildRollingDayRange = (
    auraByDate: Map<string, number>,
    now: Date,
    totalDays: number,
    daysPerPoint: number,
    labelForDate: (date: Date) => string
) => {
    const rangeStart = addUtcDays(startOfUtcDay(now), -(totalDays - 1));
    const points: AuraActivityPoint[] = [];

    for (let offset = 0; offset < totalDays; offset += daysPerPoint) {
        const pointStart = addUtcDays(rangeStart, offset);
        const daysInPoint = Math.min(daysPerPoint, totalDays - offset);
        let aura = 0;

        for (let day = 0; day < daysInPoint; day += 1) {
            aura += auraByDate.get(toDateKey(addUtcDays(pointStart, day))) ?? 0;
        }

        points.push({ label: labelForDate(pointStart), aura });
    }

    return toRange(points);
};

const buildYearlyRange = (
    dailyBuckets: AuraActivityBucket[],
    now: Date
): AuraActivityRange => {
    const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const auraByMonth = new Map<string, number>();

    dailyBuckets.forEach((bucket) => {
        if (bucket.start < firstMonth || bucket.start > now) return;

        const key = `${bucket.start.getUTCFullYear()}-${bucket.start.getUTCMonth()}`;
        auraByMonth.set(key, (auraByMonth.get(key) ?? 0) + bucket.aura);
    });

    const points = Array.from({ length: 12 }, (_, index) => {
        const month = new Date(Date.UTC(
            firstMonth.getUTCFullYear(),
            firstMonth.getUTCMonth() + index,
            1
        ));
        const key = `${month.getUTCFullYear()}-${month.getUTCMonth()}`;
        return {
            label: MONTH_LABELS[month.getUTCMonth()] ?? "",
            aura: auraByMonth.get(key) ?? 0,
        };
    });

    return toRange(points);
};

export const getAuraActivityQueryStart = (now: Date, includePremium: boolean) => {
    if (!includePremium) {
        return addUtcDays(startOfUtcDay(now), -29);
    }

    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
};

export const buildProfileAuraActivity = (
    dailyBuckets: AuraActivityBucket[],
    includePremium: boolean,
    now: Date = new Date()
): ProfileAuraActivity => {
    const auraByDate = new Map<string, number>();
    dailyBuckets.forEach((bucket) => {
        const dateKey = toDateKey(bucket.start);
        auraByDate.set(dateKey, (auraByDate.get(dateKey) ?? 0) + bucket.aura);
    });

    const weekly = buildRollingDayRange(
        auraByDate,
        now,
        7,
        1,
        (date) => WEEKDAY_LABELS[date.getUTCDay()] ?? ""
    );
    const monthly = buildRollingDayRange(auraByDate, now, 30, 5, formatDayLabel);

    if (!includePremium) {
        return {
            weekly,
            monthly,
            threeMonths: null,
            yearly: null,
        };
    }

    return {
        weekly,
        monthly,
        threeMonths: buildRollingDayRange(auraByDate, now, 90, 15, formatDayLabel),
        yearly: buildYearlyRange(dailyBuckets, now),
    };
};
