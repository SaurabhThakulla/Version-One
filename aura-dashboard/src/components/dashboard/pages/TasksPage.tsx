import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Pencil, Plus, Trash2 } from "lucide-react";

import {
  createTask,
  deleteTask,
  editTask,
  getCategories,
  getTasks,
  setTaskStatus,
  type Category,
  type Task,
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

type TaskRow = Task & { categoryTitle?: string };

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const categoryRows = await getCategories();
      setCategories(categoryRows);
      setCategoryId((current) => current || categoryRows[0]?.id || "");
      const taskGroups = await Promise.all(
        categoryRows.map(async (category) =>
          (await getTasks(category.id)).map((task) => ({
            ...task,
            categoryTitle: category.title,
          }))
        )
      );
      setTasks(taskGroups.flat());
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load tasks"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const visibleTasks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return tasks;
    return tasks.filter((task) =>
      `${task.title} ${task.description} ${task.categoryTitle ?? ""}`
        .toLowerCase()
        .includes(normalized)
    );
  }, [query, tasks]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setEditingId(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!categoryId && !editingId) {
      setError("Create a category before adding a task.");
      return;
    }
    if (title.trim().length < 2 || title.trim().length > 20) {
      setError("Task titles must be between 2 and 20 characters.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await editTask(editingId, {
          title: title.trim(),
          description: description.trim() || "No description",
        });
      } else {
        await createTask({
          title: title.trim(),
          description: description.trim() || undefined,
          categoryId,
        });
      }
      resetForm();
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to save task"));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(task: TaskRow) {
    setError(null);
    try {
      await setTaskStatus(task.id, !task.status);
      setTasks((items) =>
        items.map((item) =>
          item.id === task.id ? { ...item, status: !task.status } : item
        )
      );
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Failed to update task"));
    }
  }

  async function remove(task: TaskRow) {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    setError(null);
    try {
      await deleteTask(task.id);
      setTasks((items) => items.filter((item) => item.id !== task.id));
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete task"));
    }
  }

  return (
    <div>
      <PageHeader
        title="Tasks"
        description="Create, complete, and maintain your daily task list."
        action={
          <div className="rounded-full border border-white/10 bg-white/8 px-3 py-2 text-xs text-slate-200">
            {tasks.filter((task) => task.status).length}/{tasks.length} complete
          </div>
        }
      />

      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}

        <Panel>
          <form onSubmit={submit} className="grid gap-3 lg:grid-cols-[1fr_1fr_180px_auto]">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={20}
                placeholder="Task title"
                className={fieldClass}
              />
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={50}
                placeholder="Short description"
                className={`${textAreaClass} min-h-11 py-3`}
              />
              <select
                value={categoryId}
                disabled={Boolean(editingId)}
                onChange={(event) => setCategoryId(event.target.value)}
                className={fieldClass}
              >
                {categories.length === 0 && <option value="">No categories</option>}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.title}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving || (!editingId && categories.length === 0)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Plus size={16} />
                  {editingId ? "Save" : "Add"}
                </button>
                {editingId && (
                  <button type="button" onClick={resetForm} className="h-11 rounded-xl border border-white/10 px-3 text-sm">
                    Cancel
                  </button>
                )}
              </div>
          </form>
        </Panel>

        <Panel>
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search your tasks"
          />

          {loading ? (
            <LoadingState label="Loading tasks" />
          ) : visibleTasks.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="No tasks found" description="Add a task or adjust your search." />
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {visibleTasks.map((task) => (
                <article key={task.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/45 p-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => void toggle(task)}
                    aria-label={task.status ? "Mark incomplete" : "Mark complete"}
                    className={task.status ? "text-emerald-300" : "text-slate-500 hover:text-cyan-300"}
                  >
                    {task.status ? <CheckCircle2 size={22} /> : <Circle size={22} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className={`font-semibold ${task.status ? "text-slate-500 line-through" : "text-white"}`}>
                      {task.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {task.categoryTitle}
                      {task.description && ` - ${task.description}`}
                    </p>
                  </div>
                  <span className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold ${task.status ? "bg-emerald-500/10 text-emerald-200" : "bg-slate-500/10 text-slate-300"}`}>
                    {task.status ? "Complete" : "Open"}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(task.id);
                        setTitle(task.title);
                        setDescription(task.description);
                        setCategoryId(task.categoryId);
                      }}
                      className="rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(task)}
                      className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 size={15} />
                    </button>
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
