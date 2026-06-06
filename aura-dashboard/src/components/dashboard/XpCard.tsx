import { memo } from "react";

import { Card, CardContent } from "@/components/ui/card";

type XpCardProps = {
  xpLevels: Array<{ label: string; value: number }>;
  topUsers?: Array<{ username: string; xp: number; level: number }>;
  currentRank?: string;
  totalXp?: number;
};

export const XpCard = memo(function XpCard({ xpLevels, topUsers, currentRank = "Unranked", totalXp = 0 }: XpCardProps) {
  const podiumStyles = [
    {
      card: "border-amber-300/30 bg-gradient-to-br from-amber-300/20 via-yellow-400/10 to-orange-400/10 shadow-[0_16px_36px_rgba(245,158,11,0.18)]",
      label: "text-amber-100",
      value: "text-amber-200",
      bar: "bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400",
    },
    {
      card: "border-slate-300/30 bg-gradient-to-br from-slate-200/15 via-slate-300/10 to-slate-400/10 shadow-[0_16px_36px_rgba(148,163,184,0.16)]",
      label: "text-slate-100",
      value: "text-slate-200",
      bar: "bg-gradient-to-r from-slate-300 via-slate-200 to-slate-400",
    },
    {
      card: "border-orange-300/25 bg-gradient-to-br from-orange-300/18 via-amber-300/10 to-rose-300/10 shadow-[0_16px_36px_rgba(251,146,60,0.14)]",
      label: "text-orange-100",
      value: "text-orange-200",
      bar: "bg-gradient-to-r from-orange-300 via-amber-400 to-rose-400",
    },
  ];

  const maxXp = topUsers?.length ? Math.max(...topUsers.map((user) => user.xp), 1) : 100;

  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)]">
      <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="absolute bottom-0 left-0 h-32 w-32 rounded-full bg-indigo-400/10 blur-3xl" />

      <CardContent className="relative z-10 p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              {topUsers?.length ? "XP Leaderboard" : "XP Progress"}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {topUsers?.length ? "Top performers across Aura" : "Progress toward your next level"}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {(topUsers?.length ? topUsers.slice(0, 10).map((user, index) => ({
            label: user.username,
            value: user.xp,
            level: user.level,
            rank: index + 1,
            width: Math.max((user.xp / maxXp) * 100, 8),
          })) : xpLevels.map((item, index) => ({
            label: item.label,
            value: item.value,
            level: index + 1,
            rank: index + 1,
            width: item.value,
          }))).map((item, index) => (
            <div
              key={index}
              className={`space-y-1.5 rounded-2xl border p-3 ${podiumStyles[index]?.card ?? "border-white/10 bg-slate-950/40"}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${podiumStyles[index]?.label ?? "text-slate-200"}`}>
                  {topUsers?.length ? `#${item.rank} ${item.label}` : item.label}
                </span>
                <span className={`text-xs font-semibold ${podiumStyles[index]?.value ?? "text-cyan-300"}`}>
                  {topUsers?.length ? `${item.value} XP` : `${item.value}%`}
                </span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full border border-white/10 bg-slate-950/60">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${podiumStyles[index]?.bar ?? "bg-cyan-400"}`}
                  style={{ width: `${Math.min(item.width, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/40 p-3 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-300">Current rank</p>
              <h3 className="mt-1 text-base font-bold text-white">{currentRank}</h3>
            </div>

            <div className="text-right">
              <p className="text-sm text-slate-300">Total XP</p>
              <h3 className="mt-1 text-lg font-bold text-amber-200">{totalXp.toLocaleString()}</h3>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
