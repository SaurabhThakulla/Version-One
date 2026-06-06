import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquareText, ShieldCheck, ThumbsUp, Trash2 } from "lucide-react";

import {
  deleteAdminPost,
  getPosts,
  votePost,
  type FeedPost,
} from "@/api/dashboardApi";
import { useRole } from "@/components/dashboard/DashboardContext";
import { ROLES } from "@/components/dashboard/dashboardData";

import {
  EmptyState,
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
  SearchInput,
} from "./PagePrimitives";

export default function PostsPage() {
  const { role } = useRole();
  const isAdmin = role === ROLES.ADMIN;
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPosts(await getPosts());
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load posts"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const visiblePosts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return posts;
    return posts.filter((post) =>
      `${post.title} ${post.description} ${post.username ?? ""}`
        .toLowerCase()
        .includes(normalized)
    );
  }, [posts, query]);

  async function toggleVote(post: FeedPost) {
    setBusyId(post.id);
    setError(null);
    try {
      const response = await votePost(post.id);
      const voted = Boolean(response.data.userVoted);
      setPosts((items) =>
        items.map((item) =>
          item.id === post.id
            ? {
                ...item,
                userVoted: voted,
                votes: Math.max(0, item.votes + (voted ? 1 : -1)),
              }
            : item
        )
      );
    } catch (voteError) {
      setError(getErrorMessage(voteError, "Failed to update vote"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(post: FeedPost) {
    if (!window.confirm(`Delete "${post.title}"?`)) return;
    setBusyId(post.id);
    setError(null);
    try {
      await deleteAdminPost(post.id);
      setPosts((items) => items.filter((item) => item.id !== post.id));
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete post"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title={isAdmin ? "Post Moderation" : "Community"}
        description={
          isAdmin
            ? "Review the community feed and remove posts that violate policy."
            : "Explore ideas from the Aura community and support useful posts."
        }
        action={
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/8 px-3 py-2 text-xs text-slate-200">
            <MessageSquareText size={15} />
            {posts.length} posts
          </div>
        }
      />

      {error && <div className="mb-4"><Notice>{error}</Notice></div>}

      <Panel>
        <SearchInput value={query} onChange={setQuery} placeholder="Search posts or authors" />

        {loading ? (
          <LoadingState label="Loading posts" />
        ) : visiblePosts.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No posts found" description="The community feed is quiet right now." />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 xl:grid-cols-2">
            {visiblePosts.map((post) => (
              <article key={post.id} className="flex flex-col rounded-2xl border border-white/10 bg-slate-950/45 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">{post.title}</h2>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      by {post.username ?? "Unknown"}
                      {(post.authorRole === "premium" || post.authorRole === "admin") && (
                        <ShieldCheck size={13} className="text-cyan-300" />
                      )}
                      <span>•</span>
                      {new Date(post.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void remove(post)}
                      className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <p className="mt-4 flex-1 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                  {post.description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-white/8 pt-3">
                  <span className="text-xs text-slate-500">
                    {post.votes} {post.votes === 1 ? "vote" : "votes"}
                  </span>
                  {!isAdmin && (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void toggleVote(post)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        post.userVoted
                          ? "bg-cyan-400 text-slate-950"
                          : "border border-white/10 text-slate-200 hover:bg-white/8"
                      }`}
                    >
                      <ThumbsUp size={14} />
                      {post.userVoted ? "Voted" : "Vote"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
