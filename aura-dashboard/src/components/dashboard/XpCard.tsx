import { memo } from "react";

import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type XpCardProps = {
  xpLevels: Array<{ label: string; value: number }>;
};

export const XpCard = memo(function XpCard({ xpLevels }: XpCardProps) {
  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)]">
      <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="absolute bottom-0 left-0 h-32 w-32 rounded-full bg-indigo-400/10 blur-3xl" />

      <CardContent className="relative z-10 p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">Your XP Levels</h2>
            <p className="mt-1 text-xs text-slate-300">Track your current progression journey</p>
          </div>

          <Select defaultValue="level">
            <SelectTrigger className="w-[110px] rounded-xl border border-white/10 bg-slate-950/70 text-xs text-slate-200 backdrop-blur-md">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="level">By level</SelectItem>
              <SelectItem value="xp">By XP</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-3">
          {xpLevels.map((item, index) => (
            <div key={index} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-100">{item.label}</span>
                <span className="text-xs font-semibold text-cyan-300">{item.value}%</span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full border border-white/10 bg-slate-950/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-500 transition-all duration-700"
                  style={{ width: `${item.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-r from-cyan-400/10 to-indigo-500/10 p-3 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-300">Current Rank</p>
              <h3 className="mt-1 text-base font-bold text-white">Elite Aura User</h3>
            </div>

            <div className="text-right">
              <p className="text-xs text-slate-300">Total XP</p>
              <h3 className="mt-1 text-lg font-bold text-cyan-300">12,840</h3>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
