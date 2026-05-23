import { memo, useMemo } from "react";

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

export const OverviewChartCard = memo(function OverviewChartCard({
  chartTitle,
  chartData,
  chartDataKey,
  isAdmin,
  isFreemium,
  chartRange,
  onChartRangeChange,
}: OverviewChartCardProps) {
  const normalizedChartData = useMemo(() => {
    const map = new Map(chartData.map((p) => [p.day, p]));

    return Array.from({ length: chartRange }, (_, i) => {
      const label = i === chartRange - 1 ? "Today" : `${chartRange - 1 - i}d ago`;
      const point = map.get(label);
      return {
        day: label,
        users: point?.users ?? 0,
        votes: point?.votes ?? 0,
      };
    });
  }, [chartData, chartRange]);

  return (
    <Card className="xl:col-span-2 relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)]">
      <CardContent className="relative p-3">
        <div className={isFreemium ? "pointer-events-none select-none opacity-40 blur-md" : ""}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">{chartTitle}</h2>

            <Select value={`${chartRange}days`} onValueChange={(value) => onChartRangeChange(value === "30days" ? 30 : 7)}>
              <SelectTrigger className="w-29 rounded-xl border border-white/10 bg-slate-950/70 text-xs text-slate-200">
                <SelectValue />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="7days">7 Days</SelectItem>
                <SelectItem value="30days">30 Days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              {isAdmin ? (
                <LineChart data={normalizedChartData} margin={{ right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="day" stroke="#94a3b8" interval={chartRange === 30 ? "preserveStartEnd" : 0} padding={{ left: 6, right: 12 }} />
                  <YAxis stroke="#94a3b8" domain={[0, "dataMax + 1"]} allowDecimals={false} />
                  <Tooltip />
                  <Line
                    type="linear"
                    dataKey={chartDataKey}
                    stroke="#22d3ee"
                    strokeWidth={3}
                    connectNulls
                  />
                </LineChart>
              ) : (
                <BarChart data={normalizedChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="day" stroke="#94a3b8" interval={chartRange === 30 ? "preserveStartEnd" : 0} />
                  <YAxis stroke="#94a3b8" />
                  <Tooltip />
                  <Bar dataKey={chartDataKey} radius={[8, 8, 0, 0]} fill="#22d3ee" />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {isFreemium && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center">
            <div className="rounded-2xl border border-white/10 bg-slate-950/90 px-4 py-4 text-center backdrop-blur-xl shadow-2xl">
              <h3 className="mb-1.5 text-xl font-bold text-white">Unlock Premium</h3>
              <p className="mb-3 text-xs text-slate-400">
                Access vote analytics and advanced insights
              </p>
              <button className="rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-all duration-300 hover:scale-105 hover:bg-cyan-300">
                Upgrade Now
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
