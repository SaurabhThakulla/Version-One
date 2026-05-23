import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useRole } from "../DashboardContext";
import { buildAdminDashboardViewModel, getAdminDashboard, type AdminDashboardViewModel } from "../../../api/adminDashboardApi";
import { DashboardHeader } from "../DashboardHeader";
import { AdminControlsPanel } from "../AdminControlsPanel";
import { OverviewChartCard } from "../OverviewChartCard";
import { XpCard } from "../XpCard";
import { PostsCard } from "../PostsCard";
import { StatCard } from "../StatCard";
import { xpLevels, type ChartRange, type DashboardPost, STATS_BY_ROLE, premiumPosts, freemiumPosts, premiumVotesChartData, getRollingDayLabels, ROLES } from "../dashboardData";

export default function UsersPage() {
  const { role } = useRole();
  const isAdmin = role === "admin";
  const navigate = useNavigate();

  const [adminDashboard, setAdminDashboard] = useState<AdminDashboardViewModel | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>(7);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    async function load() {
      setAdminLoading(true);
      setAdminError(null);
      try {
        const snap = await getAdminDashboard();
        if (active) setAdminDashboard(buildAdminDashboardViewModel(snap));
      } catch (err) {
        if (active) {
          setAdminError(err instanceof Error ? err.message : "Failed to load admin data");
          setAdminDashboard(null);
        }
      } finally {
        if (active) setAdminLoading(false);
      }
    }

    void load();

    return () => { active = false; };
  }, [isAdmin]);

  // Redirect non-admin users visiting /users to /dashboard
  useEffect(() => {
    if (!isAdmin) {
      // premium or freemium should be routed to /dashboard
      navigate("/dashboard", { replace: true });
    }
  }, [isAdmin, navigate]);

  const stats = isAdmin && adminDashboard ? adminDashboard.stats : STATS_BY_ROLE[role];
  const isPremium = role === ROLES.PREMIUM;
  const isFreemium = role === ROLES.FREEMIUM;
  const posts: DashboardPost[] = isAdmin && adminDashboard ? adminDashboard.posts : isAdmin ? [] : isPremium ? premiumPosts : freemiumPosts;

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
    <div className="p-4">
      <DashboardHeader isAdmin={isAdmin} isPremium={isPremium} />

      {isAdmin && (
        <AdminControlsPanel controls={adminDashboard ? adminDashboard.controls : []} loading={adminLoading && !adminDashboard} error={adminError} />
      )}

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

        <XpCard xpLevels={xpLevels} />

        <PostsCard postsTitle={isAdmin ? "Most voted posts" : "My posts"} posts={posts} isAdmin={isAdmin} isFreemium={isFreemium} />
      </div>
    </div>
  );
}
