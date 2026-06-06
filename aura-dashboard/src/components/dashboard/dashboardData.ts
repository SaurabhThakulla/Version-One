import type { LucideIcon } from "lucide-react";

export type DashboardStat = {
    title: string;
    value: string;
    subtitle: string;
    icon: LucideIcon;
    color: string;
};

export type DashboardPost = {
    title: string;
    votes: number;
    author?: string;
};

export type DashboardChartPoint = {
    day: string;
    users?: number;
    votes?: number;
};

export type ChartRange = 7 | 30;

export function getRollingDayLabels(days: number) {
    const labels: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        labels.push(date.toLocaleString("en-US", { weekday: "short" }));
    }
    return labels;
}

export const ROLES = {
    ADMIN: "admin",
    PREMIUM: "premium",
    FREEMIUM: "freemium",
} as const;

export type Role = typeof ROLES[keyof typeof ROLES];

export const xpLevels = [
    { label: "Beginner", value: 20 },
    { label: "Intermediate", value: 45 },
    { label: "Advanced", value: 75 },
];
