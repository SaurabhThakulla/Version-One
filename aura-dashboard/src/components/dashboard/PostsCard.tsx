import { memo } from "react";

import { FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  return (
    <Card className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/8 shadow-[0_20px_60px_rgba(2,6,23,0.3)]">
      <CardContent className="p-3">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">{postsTitle}</h2>
          <Button variant="outline" className="rounded-xl border-white/10 bg-slate-950/70 text-slate-100">
            {isAdmin ? "This week" : "All time"}
          </Button>
        </div>

        <div className="space-y-3">
          {posts.map((post) => (
            <div key={post.title} className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-cyan-400/10">
                  <FileText className="text-cyan-300" size={14} />
                </div>
                <p className="text-xs leading-snug text-slate-100">{post.title}</p>
              </div>
              <span className="text-xs font-medium text-cyan-300">+{post.votes}</span>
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
