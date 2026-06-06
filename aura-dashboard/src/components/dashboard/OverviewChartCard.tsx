import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { ChartRange, DashboardChartPoint } from "./dashboardData";

type OverviewChartCardProps = {
  chartTitle: string;
  chartData: DashboardChartPoint[];
  chartDataKey: "users" | "votes";
  isAdmin: boolean;
  isFreemium: boolean;
  chartRange: ChartRange;
  onChartRangeChange: (range: ChartRange) => void;
};

type ChartDatum = {
  label: string;
  users: number;
  votes: number;
};

function buildChartData(chartData: DashboardChartPoint[], chartRange: ChartRange): ChartDatum[] {
  const points = chartData.slice(-chartRange);

  return points.map((point, index) => ({
    label: index === points.length - 1 ? "Today" : `${points.length - 1 - index}d ago`,
    users: point.users ?? 0,
    votes: point.votes ?? 0,
  }));
}

function getChartDomain(data: ChartDatum[], key: "users" | "votes") {
  const values = data.map((point) => point[key]);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);

  return [min - 1, max + 1] as const;
}

function OverviewTooltip({
  active,
  payload,
  label,
  dataKey,
}: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
  dataKey: "users" | "votes";
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/92 px-3 py-2 shadow-[0_16px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
      <p className="text-xs text-slate-300">{label}</p>
      <p className="mt-1 text-sm font-semibold text-cyan-300">
        {dataKey}: {payload[0]?.value ?? 0}
      </p>
    </div>
  );
}

export const OverviewChartCard = memo(function OverviewChartCard({
  chartTitle,
  chartData,
  chartDataKey,
  isAdmin,
  isFreemium,
  chartRange,
  onChartRangeChange,
}: OverviewChartCardProps) {
  const normalizedChartData = useMemo(
    () => buildChartData(chartData, chartRange),
    [chartData, chartRange]
  );

  const chartDomain = useMemo(
    () => getChartDomain(normalizedChartData, chartDataKey),
    [chartDataKey, normalizedChartData]
  );

  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)] xl:col-span-2">
      <CardContent className="relative p-4">
        <div className={isFreemium ? "pointer-events-none select-none opacity-40 blur-md" : ""}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">{chartTitle}</h2>

            <Select
              value={`${chartRange}days`}
              onValueChange={(value) => onChartRangeChange(value === "30days" ? 30 : 7)}
            >
              <SelectTrigger className="h-10 w-[7.5rem] rounded-xl border border-white/10 bg-slate-950/80 px-3 text-xs font-medium text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl transition-colors hover:border-cyan-400/35 focus-visible:border-cyan-400/50">
                <SelectValue />
              </SelectTrigger>

              <SelectContent className="min-w-[7.5rem] rounded-2xl border border-white/10 bg-slate-950/95 p-1 text-slate-100 shadow-[0_20px_40px_rgba(2,6,23,0.6)] backdrop-blur-xl">
                <SelectItem
                  value="7days"
                  className="rounded-xl text-xs font-medium text-slate-200 focus:bg-cyan-400/15 focus:text-cyan-200"
                >
                  7 Days
                </SelectItem>
                <SelectItem
                  value="30days"
                  className="rounded-xl text-xs font-medium text-slate-200 focus:bg-cyan-400/15 focus:text-cyan-200"
                >
                  30 Days
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              {isAdmin ? (
                <LineChart data={normalizedChartData} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
                  <CartesianGrid vertical={chartRange === 30} strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={14}
                    interval={chartRange === 30 ? "preserveStartEnd" : 0}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={30}
                    domain={chartDomain}
                  />
                  <Tooltip
                    cursor={{ stroke: "#334155", strokeDasharray: "4 4" }}
                    content={<OverviewTooltip dataKey={chartDataKey} />}
                  />
                  <Line
                    type="monotone"
                    dataKey={chartDataKey}
                    stroke="#22d3ee"
                    strokeWidth={3}
                    strokeLinecap="round"
                    dot={{ r: 4, strokeWidth: 2, fill: "#22d3ee", stroke: "#dffcff" }}
                    activeDot={{ r: 5, strokeWidth: 2, fill: "#22d3ee", stroke: "#ffffff" }}
                    isAnimationActive={false}
                  />
                </LineChart>
              ) : (
                <BarChart data={normalizedChartData} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
                  <CartesianGrid vertical={chartRange === 30} strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={14}
                    interval={chartRange === 30 ? "preserveStartEnd" : 0}
                  />
                  <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} allowDecimals={false} width={30} />
                  <Tooltip
                    cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                    content={<OverviewTooltip dataKey={chartDataKey} />}
                  />
                  <Bar dataKey={chartDataKey} radius={[8, 8, 0, 0]} fill="#22d3ee" />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {isFreemium && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center">
            <div className="rounded-2xl border border-white/10 bg-slate-950/90 px-4 py-4 text-center shadow-2xl backdrop-blur-xl">
              <h3 className="mb-1.5 text-xl font-bold text-white">Unlock Premium</h3>
              <p className="mb-3 text-xs text-slate-400">
                Access vote analytics and advanced insights
              </p>
              <Link to="/membership" className="inline-flex rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-all duration-300 hover:scale-105 hover:bg-cyan-300">
                Upgrade Now
              </Link>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
