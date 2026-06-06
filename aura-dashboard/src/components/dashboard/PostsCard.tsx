import { memo } from "react";

import { FileText } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

import type { DashboardPost } from "./dashboardData";

type PostsCardProps = {
  postsTitle: string;
  posts: DashboardPost[];
  isAdmin: boolean;
  isFreemium: boolean;
};

export const PostsCard = memo(function PostsCard({
  postsTitle,
  posts,
  isAdmin,
  isFreemium,
}: PostsCardProps) {
  const podiumStyles = [
    {
      card: "border-amber-300/30 bg-gradient-to-br from-amber-300/18 via-yellow-400/10 to-orange-400/10",
      text: "text-amber-100",
      vote: "text-amber-200",
      icon: "bg-amber-300/15 text-amber-200",
    },
    {
      card: "border-slate-300/30 bg-gradient-to-br from-slate-200/15 via-slate-300/10 to-slate-400/10",
      text: "text-slate-100",
      vote: "text-slate-200",
      icon: "bg-slate-300/15 text-slate-100",
    },
    {
      card: "border-orange-300/25 bg-gradient-to-br from-orange-300/18 via-amber-300/10 to-rose-300/10",
      text: "text-orange-100",
      vote: "text-orange-200",
      icon: "bg-orange-300/15 text-orange-200",
    },
  ];

  const visiblePosts = [...posts].sort((a, b) => b.votes - a.votes).slice(0, 10);

  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)]">
      <CardContent className="p-3">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">{postsTitle}</h2>
          <span className="rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs text-slate-100">
            {isAdmin ? "This week" : "All time"}
          </span>
        </div>

        <div className="space-y-3">
          {visiblePosts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-slate-400">
              No posts to show yet.
            </div>
          )}
          {visiblePosts.map((post, index) => (
            <div
              key={`${post.title}-${index}`}
              className={`flex items-start justify-between gap-3 rounded-2xl border p-3 ${podiumStyles[index]?.card ?? "border-white/10 bg-slate-950/40"}`}
            >
              <div className="flex items-start gap-3">
                <div className={`flex h-7 w-7 items-center justify-center rounded-xl ${podiumStyles[index]?.icon ?? "bg-cyan-400/10 text-cyan-300"}`}>
                  <FileText size={14} />
                </div>
                <div>
                  <p className={`text-xs font-semibold ${podiumStyles[index]?.text ?? "text-slate-100"}`}>
                    #{index + 1} {post.title}
                  </p>
                  {post.author && (
                    <p className="mt-1 text-[11px] text-slate-300">by {post.author}</p>
                  )}
                </div>
              </div>

              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${podiumStyles[index]?.vote ?? "text-cyan-300"}`}>
                {post.votes} votes
              </span>
            </div>
          ))}
        </div>

        {isFreemium && (
          <div className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-400/10 p-2.5 text-center">
            <p className="text-[11px] text-slate-300">
              Upgrade to <span className="font-semibold text-cyan-300">Premium</span> to unlock detailed vote analytics
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
