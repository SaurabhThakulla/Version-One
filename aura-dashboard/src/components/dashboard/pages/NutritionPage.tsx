import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Flame, Plus, Trash2, X } from "lucide-react";

import {
  addDiaryMeal,
  deleteAdminFood,
  deleteDiaryMeal,
  getAdminFoods,
  getNutrition,
  setCalorieGoal,
  setFoodVerification,
  type AdminFood,
  type DiaryMeal,
  type FoodRecord,
  type NutritionSummary,
} from "@/api/dashboardApi";
import { useRole } from "@/components/dashboard/DashboardContext";
import { ROLES } from "@/components/dashboard/dashboardData";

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

function todayKey() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function AdminNutrition() {
  const [foods, setFoods] = useState<AdminFood[]>([]);
  const [verification, setVerification] = useState<FoodRecord["verification"] | "all">("pending");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFoods(await getAdminFoods(verification === "all" ? undefined : verification, query));
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load food submissions"));
    } finally {
      setLoading(false);
    }
  }, [query, verification]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timeout);
  }, [load]);

  async function review(id: string, next: "verified" | "rejected") {
    setBusyId(id);
    setError(null);
    try {
      await setFoodVerification(id, next);
      await load();
    } catch (reviewError) {
      setError(getErrorMessage(reviewError, "Failed to review food"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete "${name}" from the food database?`)) return;
    setBusyId(id);
    setError(null);
    try {
      await deleteAdminFood(id);
      setFoods((items) => items.filter((item) => item.food.id !== id));
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete food"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Nutrition Moderation"
        description="Approve, reject, and maintain foods submitted to Aura."
      />
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      <Panel>
        <div className="grid gap-3 md:grid-cols-[1fr_180px]">
          <SearchInput value={query} onChange={setQuery} placeholder="Search foods" />
          <select
            value={verification}
            onChange={(event) => setVerification(event.target.value as typeof verification)}
            className={fieldClass}
          >
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="all">All statuses</option>
          </select>
        </div>

        {loading ? (
          <LoadingState label="Loading nutrition records" />
        ) : foods.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No foods found" description="There are no records in this queue." />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {foods.map(({ food, submittedBy }) => (
              <article key={food.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/45 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-white">{food.name}</h2>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${
                      food.verification === "verified"
                        ? "bg-emerald-500/10 text-emerald-200"
                        : food.verification === "rejected"
                          ? "bg-rose-500/10 text-rose-200"
                          : "bg-amber-500/10 text-amber-200"
                    }`}>
                      {food.verification}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {food.brandname || "No brand"} • {food.foodCategory || "other"} • submitted by {submittedBy?.username || "Unknown"}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">
                    {food.nutrients.macro.calories} kcal • {food.nutrients.macro.protein}g protein • {food.servingSize}{food.servingUnit}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === food.id}
                    onClick={() => void review(food.id, "verified")}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <Check size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === food.id}
                    onClick={() => void review(food.id, "rejected")}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-amber-500/15 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    <X size={14} /> Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === food.id}
                    onClick={() => void remove(food.id, food.name)}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-rose-500/10 px-3 text-xs text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function UserNutrition() {
  const [date, setDate] = useState(todayKey);
  const [meals, setMeals] = useState<DiaryMeal[]>([]);
  const [summary, setSummary] = useState<NutritionSummary | null>(null);
  const [name, setName] = useState("");
  const [mealType, setMealType] = useState<DiaryMeal["mealType"]>("breakfast");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNutrition(date);
      setMeals(data.meals);
      setSummary(data.summary);
      setGoal(data.summary.calorieGoal ? String(data.summary.calorieGoal) : "");
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load nutrition diary"));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  async function addMeal(event: React.FormEvent) {
    event.preventDefault();
    const calorieValue = Number(calories);
    if (!name.trim() || !Number.isFinite(calorieValue) || calorieValue < 0) {
      setError("Enter a meal name and valid calories.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addDiaryMeal({
        name: name.trim(),
        calories: calorieValue,
        proteinGrams: Number(protein) || 0,
        carbsGrams: Number(carbs) || 0,
        fatGrams: Number(fat) || 0,
        mealType,
        date,
      });
      setName("");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to add meal"));
    } finally {
      setSaving(false);
    }
  }

  async function saveGoal() {
    const value = Number(goal);
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter a calorie goal greater than zero.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setCalorieGoal(value, date);
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to save calorie goal"));
    } finally {
      setSaving(false);
    }
  }

  async function removeMeal(id: string) {
    setError(null);
    try {
      await deleteDiaryMeal(id);
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to remove meal"));
    }
  }

  const progress = useMemo(() => {
    if (!summary?.calorieGoal) return 0;
    return Math.min((summary.caloriesConsumed / summary.calorieGoal) * 100, 100);
  }, [summary]);

  return (
    <div>
      <PageHeader
        title="Nutrition"
        description="Track daily meals, macros, and your calorie target."
        action={
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={`${fieldClass} w-auto`} />
        }
      />

      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        {loading ? (
          <Panel><LoadingState label="Loading nutrition diary" /></Panel>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {[
                ["Calories", `${summary?.caloriesConsumed ?? 0} kcal`],
                ["Protein", `${summary?.proteinGrams ?? 0} g`],
                ["Carbs", `${summary?.carbsGrams ?? 0} g`],
                ["Fat", `${summary?.fatGrams ?? 0} g`],
              ].map(([label, value]) => (
                <Panel key={label}>
                  <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-2 text-xl font-bold text-white">{value}</p>
                </Panel>
              ))}
            </div>

            <Panel>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1.5 block text-xs text-slate-400">Daily calorie goal</label>
                  <input type="number" min="1" value={goal} onChange={(event) => setGoal(event.target.value)} className={fieldClass} />
                </div>
                <button type="button" disabled={saving} onClick={() => void saveGoal()} className="h-11 rounded-xl bg-cyan-400 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50">
                  Save goal
                </button>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-950">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-slate-400">{Math.round(progress)}% of daily goal</p>
            </Panel>

            <Panel>
              <form onSubmit={addMeal} className="grid gap-3 lg:grid-cols-4">
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Meal name" className={fieldClass} />
                <select value={mealType} onChange={(event) => setMealType(event.target.value as DiaryMeal["mealType"])} className={fieldClass}>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
                <input type="number" min="0" value={calories} onChange={(event) => setCalories(event.target.value)} placeholder="Calories" className={fieldClass} />
                <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50">
                  <Plus size={16} /> Add meal
                </button>
                <input type="number" min="0" step="0.1" value={protein} onChange={(event) => setProtein(event.target.value)} placeholder="Protein (g)" className={fieldClass} />
                <input type="number" min="0" step="0.1" value={carbs} onChange={(event) => setCarbs(event.target.value)} placeholder="Carbs (g)" className={fieldClass} />
                <input type="number" min="0" step="0.1" value={fat} onChange={(event) => setFat(event.target.value)} placeholder="Fat (g)" className={fieldClass} />
              </form>
            </Panel>

            <Panel>
              <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><Flame size={17} className="text-orange-300" /> Meals</h2>
              {meals.length === 0 ? (
                <EmptyState title="No meals logged" description="Add your first meal for this date." />
              ) : (
                <div className="space-y-2">
                  {meals.map((meal) => (
                    <div key={meal.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/45 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-white">{meal.name}</p>
                        <p className="mt-1 text-xs capitalize text-slate-400">
                          {meal.mealType} • {meal.calories} kcal • P {meal.proteinGrams}g • C {meal.carbsGrams}g • F {meal.fatGrams}g
                        </p>
                      </div>
                      <button type="button" onClick={() => void removeMeal(meal.id)} className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

export default function NutritionPage() {
  const { role } = useRole();
  return role === ROLES.ADMIN ? <AdminNutrition /> : <UserNutrition />;
}
