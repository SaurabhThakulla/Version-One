import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderPlus, Pencil, Tag, Trash2 } from "lucide-react";

import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
  type Category,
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
} from "./PagePrimitives";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCategories(await getCategories());
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load categories"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const visibleCategories = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return categories;
    return categories.filter((category) =>
      category.title.toLowerCase().includes(normalized)
    );
  }, [categories, query]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const normalized = title.trim();
    if (normalized.length < 2 || normalized.length > 20) {
      setError("Category names must be between 2 and 20 characters.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      if (editingId) {
        await updateCategory(editingId, normalized);
        setMessage("Category updated.");
      } else {
        await createCategory(normalized);
        setMessage("Category created.");
      }
      setTitle("");
      setEditingId(null);
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to save category"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(category: Category) {
    if (!window.confirm(`Delete "${category.title}" and its tasks?`)) return;
    setError(null);
    setMessage(null);
    try {
      await deleteCategory(category.id);
      setCategories((items) => items.filter((item) => item.id !== category.id));
      setMessage("Category deleted.");
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete category"));
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organize your tasks into focused areas."
        action={
          <div className="flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
            <Tag size={15} />
            {categories.length} categories
          </div>
        }
      />

      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        {message && <Notice tone="success">{message}</Notice>}

        <Panel>
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={20}
                placeholder="e.g. Health, Study, Personal"
                className={fieldClass}
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
              >
                <FolderPlus size={16} />
                {editingId ? "Save changes" : "Add category"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setTitle("");
                  }}
                  className="h-11 rounded-xl border border-white/10 px-4 text-sm text-slate-200"
                >
                  Cancel
                </button>
              )}
          </form>
        </Panel>

        <Panel>
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search categories"
          />

          {loading ? (
            <LoadingState label="Loading categories" />
          ) : visibleCategories.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No categories found"
                description="Create your first category above."
              />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleCategories.map((category) => (
                <article key={category.id} className="rounded-2xl border border-white/10 bg-slate-950/45 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold text-white">{category.title}</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Created {new Date(category.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${category.title}`}
                        onClick={() => {
                          setEditingId(category.id);
                          setTitle(category.title);
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${category.title}`}
                        onClick={() => void remove(category)}
                        className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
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
