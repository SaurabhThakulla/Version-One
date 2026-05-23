import type { AdminDashboardViewModel } from "@/api/adminDashboardApi";
import { DashboardData, User } from "@/types/dashboard";
import { CheckSquare, FileText, LucideIcon, ThumbsUp, Users, Tag, Rocket, Settings } from "lucide-react";
export type DashboardStat = {
    title: string;
    value: string;
    subtitle: string;
    icon: LucideIcon;
    color: string;
};
export function buildAdminDashboardViewModel(data: DashboardData): AdminDashboardViewModel {
    const { summary, data: { users, posts } } = data;

    const stats = [
        { title: "Total users", value: String(summary.users), subtitle: "registered", icon: Users, color: "from-cyan-400 to-sky-500" },
        { title: "Total posts", value: String(summary.posts), subtitle: "created", icon: FileText, color: "from-emerald-400 to-teal-500" },
        { title: "Tasks completed", value: String(summary.completedTasks), subtitle: `of ${summary.tasks} total`, icon: CheckSquare, color: "from-indigo-400 to-violet-500" },
        { title: "Total votes", value: String(summary.votes), subtitle: "across all posts", icon: ThumbsUp, color: "from-orange-300 to-amber-500" },
    ];

    const topPosts = [...posts]
        .sort((a, b) => b.votes - a.votes)
        .slice(0, 5)
        .map((post) => ({
            title: post.title,
            votes: post.votes,
            author: users.find((u: User) => u.id === post.userId)?.username ?? "Unknown",
        }));

    const topUsers = [...users]
        .sort((a, b) => b.xp - a.xp || b.level - a.level)
        .slice(0, 10)
        .map((user) => ({
            username: user.username,
            xp: user.xp,
            level: user.level,
        }));

    const toDateKey = (d: Date) => d.toISOString().slice(0, 10);
    const counts: Record<string, number> = users.reduce((m: Record<string, number>, user: User) => {
        const key = toDateKey(new Date(user.createdAt));
        m[key] = (m[key] || 0) + 1;
        return m;
    }, {});

    function buildSeries(days: number) {
        const labels = getRollingDayLabels(days);
        const series: { day: string; users: number }[] = [];
        for (let i = 0; i < days; i++) {
            const d = new Date();
            d.setDate(d.getDate() - (days - 1 - i));
            const key = toDateKey(d);
            series.push({ day: labels[i] ?? d.toLocaleString("en-US", { weekday: "short" }), users: counts[key] ?? 0 });
        }
        return series;
    }

    const chartData7 = buildSeries(7);
    const chartData30 = buildSeries(30);

    const controls = [
        { label: "Total users", value: String(summary.users), color: "text-cyan-300" },
        { label: "Categories", value: String(summary.categories), color: "text-emerald-300" },
        { label: "Tasks", value: String(summary.tasks), color: "text-violet-300" },
        { label: "Posts", value: String(summary.posts), color: "text-amber-300" },
    ];

    return { stats, posts: topPosts, topUsers, chartData7Days: chartData7, chartData30Days: chartData30, controls };
}

export type DashboardPost = { title: string; votes: number; author?: string };
export type DashboardChartPoint = { day: string; users?: number; votes?: number };

export type ChartRange = 7 | 30;

export function getRollingDayLabels(days: number) {
    const labels: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        labels.push(d.toLocaleString("en-US", { weekday: "short" }));
    }
    return labels;
}

export const ROLES = {
    ADMIN: "admin",
    PREMIUM: "premium",
    FREEMIUM: "freemium",
} as const;

export type Role = typeof ROLES[keyof typeof ROLES];

export type Permission = "adminPanel" | "userManagement" | "systemNav" | "upgradeCard";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
    admin: ["adminPanel", "userManagement", "systemNav", "upgradeCard"],
    premium: ["systemNav", "upgradeCard"],
    freemium: ["systemNav"],
};

export function can(role: Role, permission: Permission) {
    return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const STATS_BY_ROLE: Record<Role, DashboardStat[]> = {
    admin: [],
    premium: [],
    freemium: [],
};

export const adminChartData: DashboardChartPoint[] = [
    { day: "Mon", users: 40 },
    { day: "Tue", users: 65 },
    { day: "Wed", users: 80 },
    { day: "Thu", users: 55 },
    { day: "Fri", users: 70 },
    { day: "Sat", users: 30 },
    { day: "Sun", users: 60 },
];

export const premiumVotesChartData: DashboardChartPoint[] = [
    { day: "Mon", votes: 4 },
    { day: "Tue", votes: 6 },
    { day: "Wed", votes: 9 },
    { day: "Thu", votes: 5 },
    { day: "Fri", votes: 7 },
    { day: "Sat", votes: 2 },
    { day: "Sun", votes: 8 },
];

export const adminPosts: DashboardPost[] = [
    { title: "Improve onboarding flow", votes: 34, author: "alice" },
    { title: "Add dark mode", votes: 28, author: "bob" },
];

export const premiumPosts: DashboardPost[] = [
    { title: "Premium feature request", votes: 12 },
];

export const freemiumPosts: DashboardPost[] = [
    { title: "Welcome guide", votes: 3 },
];

export const xpLevels = [
    { label: "Beginner", value: 20 },
    { label: "Intermediate", value: 45 },
    { label: "Advanced", value: 75 },
];

export const sidebarGroups = [
    {
        title: "Overview",
        items: [
            { icon: Users, label: "Users", active: true, locked: false },
            { icon: Tag, label: "Categories", locked: false },
            { icon: CheckSquare, label: "Tasks", locked: false },
            { icon: FileText, label: "Posts", locked: false },
        ],
    },
    {
        title: "Manage",
        items: [
            { icon: Rocket, label: "Deploys", locked: true },
            { icon: Settings, label: "Settings", locked: false },
        ],
    },
];