import api from "./axios";
import { CheckSquare, FileText, ThumbsUp, Users } from "lucide-react";
import type { DashboardStat } from "../components/dashboard/dashboardData";
import { getRollingDayLabels } from "../components/dashboard/dashboardData";
import { DashboardData, User } from "@/types/dashboard";


export type AdminDashboardViewModel = {
    stats: DashboardStat[];
    posts: { title: string; votes: number; author: string }[];
    topUsers: { username: string; xp: number; level: number }[];
    chartData7Days: { day: string; users: number }[];
    chartData30Days: { day: string; users: number }[];
    controls: { label: string; value: string; color: string }[];
};

export async function getAdminDashboard(): Promise<DashboardData> {
    const res = await api.get("/admin/dashboard");
    return res.data.dashboard;
}

export function buildAdminDashboardViewModel(data: DashboardData): AdminDashboardViewModel {
    const { summary, data: { users, posts } } = data;

    function formatCount(v: number) {
        return v.toLocaleString();
    }

    const stats: DashboardStat[] = [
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

    const controls = [
        { label: "Total users", value: formatCount(summary.users), color: "text-cyan-300" },
        { label: "Categories", value: formatCount(summary.categories), color: "text-emerald-300" },
        { label: "Tasks", value: formatCount(summary.tasks), color: "text-violet-300" },
        { label: "Posts", value: formatCount(summary.posts), color: "text-amber-300" },
    ];

    return { stats, posts: topPosts, topUsers, chartData7Days: chartData7, chartData30Days: chartData30, controls };
}