import { useCallback, useEffect, useMemo, useState } from "react";
import { FilePlus2, Pencil, ThumbsUp, Trash2 } from "lucide-react";

import {
  createPost,
  deletePost,
  editPost,
  getMyPosts,
  type OwnPost,
} from "@/api/dashboardApi";

import {
  EmptyState,
  fieldClass,
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
  SearchInput,
  textAreaClass,
} from "./PagePrimitives";

export default function MyPostsPage() {
  const [posts, setPosts] = useState<OwnPost[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPosts(await getMyPosts());
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load your posts"));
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
      `${post.title} ${post.description}`.toLowerCase().includes(normalized)
    );
  }, [posts, query]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setEditingId(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 2 || title.trim().length > 20) {
      setError("Post titles must be between 2 and 20 characters.");
      return;
    }
    if (description.trim().length < 2) {
      setError("Add a short post description.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = { title: title.trim(), description: description.trim() };
      if (editingId) await editPost(editingId, payload);
      else await createPost(payload);
      resetForm();
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to save post"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(post: OwnPost) {
    if (!window.confirm(`Delete "${post.title}"?`)) return;
    setError(null);
    try {
      await deletePost(post.id);
      setPosts((items) => items.filter((item) => item.id !== post.id));
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete post"));
    }
  }

  return (
    <div>
      <PageHeader
        title="My Posts"
        description="Publish ideas, edit your writing, and track community votes."
      />

      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}

        <Panel>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-[240px_1fr]">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={20}
                placeholder="Post title"
                className={fieldClass}
              />
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Share something useful with the community"
                className={`${textAreaClass} min-h-11`}
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-cyan-400 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
              >
                <FilePlus2 size={16} />
                {editingId ? "Save post" : "Publish post"}
              </button>
              {editingId && (
                <button type="button" onClick={resetForm} className="h-10 rounded-xl border border-white/10 px-4 text-sm">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </Panel>

        <Panel>
          <SearchInput value={query} onChange={setQuery} placeholder="Search your posts" />
          {loading ? (
            <LoadingState label="Loading your posts" />
          ) : visiblePosts.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="No posts yet" description="Publish your first idea above." />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {visiblePosts.map((post) => (
                <article key={post.id} className="rounded-2xl border border-white/10 bg-slate-950/45 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-white">{post.title}</h2>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{post.description}</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(post.id);
                          setTitle(post.title);
                          setDescription(post.description);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(post)}
                        className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-white/8 pt-3 text-xs text-slate-400">
                    <ThumbsUp size={14} className="text-cyan-300" />
                    {post.votes} votes
                    <span>•</span>
                    {new Date(post.createdAt).toLocaleDateString()}
                  </div>
                </article>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
