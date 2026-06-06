import api from "./axios";
import { getRollingDayLabels } from "../components/dashboard/dashboardData";
import { DashboardData, User } from "@/types/dashboard";


export type AdminDashboardViewModel = {
    posts: { title: string; votes: number; author: string }[];
    topUsers: { username: string; xp: number; level: number }[];
    chartData7Days: { day: string; users: number }[];
    chartData30Days: { day: string; users: number }[];
};

export async function getAdminDashboard(): Promise<DashboardData> {
    const res = await api.get("/admin/dashboard");
    return res.data.dashboard;
}

export function buildAdminDashboardViewModel(data: DashboardData): AdminDashboardViewModel {
    const { data: { users, posts } } = data;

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

    // Build a date-keyed counts map for precise per-day counts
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

    return { posts: topPosts, topUsers, chartData7Days: chartData7, chartData30Days: chartData30 };
}
