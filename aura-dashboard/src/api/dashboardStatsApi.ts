import { CalendarDays, Flame, FileText, Tag, ThumbsUp, UserCheck, Users } from "lucide-react";

import api from "./axios";
import type { DashboardStat, Role } from "@/components/dashboard/dashboardData";
import { ROLES } from "@/components/dashboard/dashboardData";

type AdminDashboardStats = {
    totalUsers: number;
    totalPosts: number;
    dailyActiveUsers?: number;
    monthlyActiveUsers?: number;
};

type UserDashboardStats = {
    totalPosts: number;
    totalCategories: number;
    totalVotes: number;
    workoutStreak: number;
};

export type DashboardStatsResponse = {
    success: boolean;
    role: Role;
    stats: AdminDashboardStats | UserDashboardStats;
};

export type DashboardStatsViewModel = {
    role: Role;
    stats: DashboardStat[];
};

function formatCount(value: number) {
    return value.toLocaleString();
}

function isAdminStats(role: Role, stats: DashboardStatsResponse["stats"]): stats is AdminDashboardStats {
    return role === ROLES.ADMIN && "totalUsers" in stats;
}

export async function getDashboardStats(): Promise<DashboardStatsResponse> {
    const res = await api.get<DashboardStatsResponse>("/dashboard/stats");
    return res.data;
}

export function buildDashboardStatsViewModel(data: DashboardStatsResponse): DashboardStatsViewModel {
    if (isAdminStats(data.role, data.stats)) {
        return {
            role: data.role,
            stats: [
                { title: "Total Users", value: formatCount(data.stats.totalUsers), subtitle: "registered users", icon: Users, color: "from-cyan-400 to-sky-500" },
                { title: "Total Posts", value: formatCount(data.stats.totalPosts), subtitle: "created across Aura", icon: FileText, color: "from-emerald-400 to-teal-500" },
                { title: "DAU", value: formatCount(data.stats.dailyActiveUsers ?? 0), subtitle: "logged in today", icon: UserCheck, color: "from-indigo-400 to-violet-500" },
                { title: "MAU", value: formatCount(data.stats.monthlyActiveUsers ?? 0), subtitle: "active in the last 30 days", icon: CalendarDays, color: "from-orange-300 to-amber-500" },
            ],
        };
    }

    const stats = data.stats as UserDashboardStats;

    return {
        role: data.role,
        stats: [
            { title: "Total Posts", value: formatCount(stats.totalPosts), subtitle: "created by you", icon: FileText, color: "from-emerald-400 to-teal-500" },
            { title: "Total Categories", value: formatCount(stats.totalCategories), subtitle: "used by you", icon: Tag, color: "from-indigo-400 to-violet-500" },
            { title: "Total Votes", value: formatCount(stats.totalVotes), subtitle: "received/submitted by you", icon: ThumbsUp, color: "from-orange-300 to-amber-500" },
            { title: "Workout Streak", value: formatCount(stats.workoutStreak), subtitle: "consecutive days", icon: Flame, color: "from-rose-400 to-pink-500" },
        ],
    };
}
