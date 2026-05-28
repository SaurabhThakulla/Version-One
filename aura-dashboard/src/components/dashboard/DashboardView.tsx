import { useEffect, useState } from "react";
import { useRole } from "./DashboardContext";
import { buildAdminDashboardViewModel, getAdminDashboard, type AdminDashboardViewModel } from "../../api/adminDashboardApi";
import { buildDashboardStatsViewModel, getDashboardStats, type DashboardStatsViewModel } from "@/api/dashboardStatsApi";
import { DashboardHeader } from "./DashboardHeader";
import { OverviewChartCard } from "./OverviewChartCard";
import { XpCard } from "./XpCard";
import { PostsCard } from "./PostsCard";
import { StatCard } from "./StatCard";
import { Card, CardContent } from "@/components/ui/card";
import { xpLevels, type ChartRange, type DashboardPost, premiumPosts, freemiumPosts, premiumVotesChartData, getRollingDayLabels, ROLES } from "./dashboardData";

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
  const { role, setRole } = useRole();
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsViewModel | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [adminDashboard, setAdminDashboard] = useState<AdminDashboardViewModel | null>(null);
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
          setRole(stats.role);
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
  }, [setRole]);

  const activeRole = dashboardStats?.role ?? role;
  const isAdmin = activeRole === ROLES.ADMIN;
  const isPremium = activeRole === ROLES.PREMIUM;
  const isFreemium = activeRole === ROLES.FREEMIUM;

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    let active = true;

    async function load() {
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

    void load();

    return () => {
      active = false;
    };
  }, [isAdmin]);

  const stats = dashboardStats?.stats ?? [];
  const posts: DashboardPost[] = isAdmin ? adminDashboard?.posts ?? [] : isPremium ? premiumPosts : freemiumPosts;

  const rollingSevenDayLabels = getRollingDayLabels(7);
  const rollingThirtyDayLabels = getRollingDayLabels(30);
  const premiumChartData7Days = premiumVotesChartData.map((point, index) => ({
    ...point,
    day: rollingSevenDayLabels[index] ?? point.day,
  }));
  const premiumChartData30Days = Array.from({ length: 30 }, (_, index) => ({
    day: rollingThirtyDayLabels[index] ?? "",
    votes: index >= 23 ? premiumVotesChartData[index - 23]?.votes ?? 0 : 0,
  }));
  const chartData = isAdmin
    ? adminDashboard
      ? chartRange === 30
        ? adminDashboard.chartData30Days
        : adminDashboard.chartData7Days
      : []
    : chartRange === 30
      ? premiumChartData30Days
      : premiumChartData7Days;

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
          chartTitle={isAdmin ? "User growth" : "My votes this week"}
          chartData={chartData}
          chartDataKey={isAdmin ? "users" : "votes"}
          isAdmin={isAdmin}
          isFreemium={isFreemium}
          chartRange={chartRange}
          onChartRangeChange={setChartRange}
        />

        <XpCard
          xpLevels={xpLevels}
          topUsers={isAdmin && adminDashboard ? adminDashboard.topUsers : undefined}
          currentRank={isAdmin && adminDashboard?.topUsers[0] ? `#1 ${adminDashboard.topUsers[0].username}` : "Top Performer"}
          totalXp={isAdmin && adminDashboard ? adminDashboard.topUsers.reduce((sum, user) => sum + user.xp, 0) : 12_840}
        />

        <PostsCard postsTitle={isAdmin ? "Most voted posts" : "My posts"} posts={posts} isAdmin={isAdmin} isFreemium={isFreemium} />
      </div>
    </div>
  );
}
