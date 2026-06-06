import { memo } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";

export const DashboardHeader = memo(function DashboardHeader({
  isAdmin,
  isPremium,
}: {
  isAdmin: boolean;
  isPremium: boolean;
}) {
  const { user } = useAuth();
  const username = user?.username?.trim() || "there";
  const overviewType = isAdmin ? "analytics" : isPremium ? "content" : "activity";
  const initials = username
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mb-5 flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-300">
          {`Welcome back, ${username}. Here's your ${overviewType} overview.`}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <div className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-200">
          Live
        </div>
        <Avatar className="h-9 w-9 border border-white/10 shadow-[0_12px_28px_rgba(2,6,23,0.25)]">
          <AvatarFallback className="bg-slate-900 text-xs text-white">
            {initials || "AU"}
          </AvatarFallback>
        </Avatar>
      </div>
    </div>
  );
});
