import { useEffect, useState } from "react";
import { useRole } from "./DashboardContext";
import { buildAdminDashboardViewModel, getAdminDashboard, type AdminDashboardViewModel } from "../../api/adminDashboardApi";
import { buildDashboardStatsViewModel, getDashboardStats, type DashboardStatsViewModel } from "@/api/dashboardStatsApi";
import { getProfile, type Profile } from "@/api/dashboardApi";
import { DashboardHeader } from "./DashboardHeader";
import { OverviewChartCard } from "./OverviewChartCard";
import { XpCard } from "./XpCard";
import { PostsCard } from "./PostsCard";
import { StatCard } from "./StatCard";
import { Card, CardContent } from "@/components/ui/card";
import { xpLevels, type ChartRange, type DashboardPost, ROLES } from "./dashboardData";

function StatsLoadingCards() {
  return (
    <>
      {Array.from({ length: 4 }, (_, index) => (
        <Card
          key={index}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.35)] backdrop-blur-xl"
        >
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-500 to-slate-400 opacity-40" />
          <CardContent className="p-3">
            <div className="h-7 w-7 animate-pulse rounded-xl bg-white/10" />
            <div className="mt-3 space-y-2">
              <div className="h-3 w-24 animate-pulse rounded-full bg-white/10" />
              <div className="h-5 w-14 animate-pulse rounded-full bg-white/15" />
              <div className="h-3 w-28 animate-pulse rounded-full bg-cyan-300/15" />
            </div>
          </CardContent>
        </Card>
      ))}
    </>
  );
}

function DashboardStatsError({ message }: { message: string }) {
  return (
    <div role="alert" className="mt-3 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
      {message}
    </div>
  );
}

export default function DashboardView() {
  const { role } = useRole();
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsViewModel | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [adminDashboard, setAdminDashboard] = useState<AdminDashboardViewModel | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>(7);

  useEffect(() => {
    let active = true;

    async function loadStats() {
      setStatsLoading(true);
      setStatsError(null);

      try {
        const stats = buildDashboardStatsViewModel(await getDashboardStats());

        if (active) {
          setDashboardStats(stats);
        }
      } catch (err) {
        if (active) {
          const message =
            (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ??
            (err as { message?: string })?.message ??
            "Failed to load dashboard stats";
          setDashboardStats(null);
          setStatsError(message);
        }
      } finally {
        if (active) {
          setStatsLoading(false);
        }
      }
    }

    void loadStats();

    return () => {
      active = false;
    };
  }, []);

  const activeRole = dashboardStats?.role ?? role;
  const isAdmin = activeRole === ROLES.ADMIN;
  const isPremium = activeRole === ROLES.PREMIUM;
  const isFreemium = activeRole === ROLES.FREEMIUM;

  useEffect(() => {
    if (isAdmin) {
      return;
    }

    let active = true;

    async function loadProfile() {
      try {
        const nextProfile = await getProfile();
        if (active) {
          setProfile(nextProfile);
        }
      } catch {
        if (active) {
          setProfile(null);
        }
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    let active = true;

    async function loadAdmin() {
      try {
        const dashboard = await getAdminDashboard();
        if (active) {
          setAdminDashboard(buildAdminDashboardViewModel(dashboard));
        }
      } catch {
        if (active) {
          setAdminDashboard(null);
        }
      }
    }

    void loadAdmin();

    return () => {
      active = false;
    };
  }, [isAdmin]);

  const stats = dashboardStats?.stats ?? [];
  const posts: DashboardPost[] = isAdmin
    ? adminDashboard?.posts ?? []
    : (profile?.posts ?? []).map((post) => ({
        title: post.title,
        votes: post.votes,
      }));
  const memberActivity = (profile?.weeklyActivity ?? []).map((point) => ({
    day: point.day,
    votes: Number(point.count),
  }));
  const memberChartData = chartRange === 30
    ? [
        ...Array.from({ length: Math.max(0, 30 - memberActivity.length) }, (_, index) => ({
          day: `${index + 1}`,
          votes: 0,
        })),
        ...memberActivity,
      ]
    : memberActivity;
  const chartData = isAdmin
    ? adminDashboard
      ? chartRange === 30
        ? adminDashboard.chartData30Days
        : adminDashboard.chartData7Days
      : []
    : memberChartData;

  return (
    <div>
      <DashboardHeader isAdmin={isAdmin} isPremium={isPremium} />

      {statsError && <DashboardStatsError message={statsError} />}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 mt-3">
        {statsLoading ? (
          <StatsLoadingCards />
        ) : (
          stats.map((stat) => (
            <StatCard key={stat.title} stat={stat} />
          ))
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-2">
        <OverviewChartCard
          chartTitle={isAdmin ? "User growth" : "Weekly task activity"}
          chartData={chartData}
          chartDataKey={isAdmin ? "users" : "votes"}
          isAdmin={isAdmin}
          isFreemium={isFreemium}
          chartRange={chartRange}
          onChartRangeChange={setChartRange}
        />

        <XpCard
          xpLevels={
            profile
              ? [
                  {
                    label: `Level ${profile.level} progress`,
                    value: Math.min(
                      Math.round((profile.xp / Math.max(profile.xpForNextLevel, 1)) * 100),
                      100
                    ),
                  },
                ]
              : xpLevels
          }
          topUsers={isAdmin && adminDashboard ? adminDashboard.topUsers : undefined}
          currentRank={
            isAdmin && adminDashboard?.topUsers[0]
              ? `#1 ${adminDashboard.topUsers[0].username}`
              : `Level ${profile?.level ?? 1}`
          }
          totalXp={
            isAdmin && adminDashboard
              ? adminDashboard.topUsers.reduce((sum, user) => sum + user.xp, 0)
              : profile?.xp ?? 0
          }
        />

        <PostsCard postsTitle={isAdmin ? "Most voted posts" : "My posts"} posts={posts} isAdmin={isAdmin} isFreemium={isFreemium} />
      </div>
    </div>
  );
}
