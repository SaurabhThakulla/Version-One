import { memo } from "react";

import { Card, CardContent } from "@/components/ui/card";

import type { DashboardStat } from "./dashboardData";

type StatCardProps = {
  stat: DashboardStat;
};

export const StatCard = memo(function StatCard({ stat }: StatCardProps) {
  const { title, value, subtitle, icon: Icon, color } = stat;

  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.35)] backdrop-blur-xl">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${color} opacity-90`} />
      <CardContent className="p-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/10">
          <Icon className="text-white" size={16} />
        </div>

        <div className="mt-3">
          <p className="text-sm text-slate-300">{title}</p>
          <h2 className="mt-1 text-lg font-bold text-white">{value}</h2>
          <p className="mt-1.5 text-xs text-cyan-300">{subtitle}</p>
        </div>
      </CardContent>
    </Card>
  );
});
