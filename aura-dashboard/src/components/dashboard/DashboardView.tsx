import { useEffect, useState } from "react";
import { useRole } from "./DashboardContext";
import { buildAdminDashboardViewModel, getAdminDashboard, type AdminDashboardViewModel } from "../../api/adminDashboardApi";
import { DashboardHeader } from "./DashboardHeader";
import { OverviewChartCard } from "./OverviewChartCard";
import { XpCard } from "./XpCard";
import { PostsCard } from "./PostsCard";
import { StatCard } from "./StatCard";
import { xpLevels, type ChartRange, type DashboardPost, premiumPosts, freemiumPosts, premiumVotesChartData, getRollingDayLabels, ROLES } from "./dashboardData";

export default function DashboardView() {
  const { role } = useRole();
  const isAdmin = role === ROLES.ADMIN;
  const isPremium = role === ROLES.PREMIUM;
  const isFreemium = role === ROLES.FREEMIUM;

  const [adminDashboard, setAdminDashboard] = useState<AdminDashboardViewModel | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>(7);

  useEffect(() => {
    if (!isAdmin) {
      setAdminDashboard(null);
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

  const stats = isAdmin && adminDashboard ? adminDashboard.stats : [];
  const posts: DashboardPost[] = isAdmin && adminDashboard ? adminDashboard.posts : isPremium ? premiumPosts : freemiumPosts;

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
  const chartData = isAdmin && adminDashboard
    ? chartRange === 30
      ? adminDashboard.chartData30Days
      : adminDashboard.chartData7Days
    : chartRange === 30
      ? premiumChartData30Days
      : premiumChartData7Days;

  return (
    <div>
      <DashboardHeader isAdmin={isAdmin} isPremium={isPremium} />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 mt-3">
        {stats.map((stat) => (
          <StatCard key={stat.title} stat={stat} />
        ))}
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
