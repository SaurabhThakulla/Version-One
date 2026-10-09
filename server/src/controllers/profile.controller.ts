import { db } from "../db/index.js";
import { users, posts, userProfile } from "../db/schema.js";
import { foodDiary, userNutritionGoals } from "../db/food.schema.js";
import {
    muscleGroups,
    workoutMuscleImpacts,
    workoutSessions,
} from "../db/workout.schema.js";
import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, lte, notExists, sql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { syncUserMembershipRole } from "../services/membership.service.js";
import { getUserStreak } from "../services/user-streak.service.js";
import { getFollowSummary } from "../services/follow.service.js";
import { getProfileAuraActivity } from "../services/aura-activity.service.js";
import { getRecentWorkouts } from "../services/recent-workouts.service.js";
import { areUsersBlocked } from "../services/user-safety.service.js";
import { parseUuidParam } from "../utils/params.zod.js";
import { getTodayKey, resolveDateKey } from "../utils/date.js";
import {
    CloudinaryUploadError,
    destroyCloudinaryImage,
    uploadImageToCloudinary,
} from "../services/cloudinary.service.js";
import {
    equipProfileBanner,
    equipProfileFrame,
    getProfileCustomization,
    ProfileCustomizationError,
    removeProfileAvatar,
    setProfileAvatarUrl,
    setProfileBannerUrl,
} from "../services/profile-customization.service.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import {
    getCatalogExercisesWithTargets,
    getWorkoutSplitDetails,
    toNumber as toWorkoutNumber,
    type SnapshotExercise,
    type WorkoutSnapshot,
} from "./workout/workout.service.js";
import {
    GLOBAL_MACRO_TARGET_SHARES,
    resolveNutrientTargets,
    type GlobalDailyNutrientTargetKey,
} from "../constants/nutrition-targets.js";

export const ProfileRouter = express.Router();

// Email is intentionally not editable — only the username can be changed.
// Any `email` sent by older clients is ignored (non-strict object strips it).
const updateProfileSchema = z.object({
    username: z.string().trim().min(3).max(50),
});

const updatePrivacySchema = z.object({
    isPrivate: z.boolean(),
});

// Kept in step with client-mobile/src/components/tutorial/tutorials.ts.
const TUTORIAL_IDS = ["create_workout", "log_meal", "quick_actions"] as const;

const updateTutorialSchema = z.object({
    tutorialId: z.enum(TUTORIAL_IDS),
    completed: z.boolean(),
});

const uploadProfileImageSchema = z.object({
    image: z.string().trim().min(1, "Image is required"),
    mimeType: z.string().trim().max(100).optional(),
}).strict();

const equipFrameSchema = z.object({
    frameId: z.string().uuid().nullable().optional(),
}).strict();

const equipBannerSchema = z.object({
    bannerId: z.string().trim().min(1).max(120).nullable().optional(),
}).strict();

type PublicProfileParams = {
    userId: string;
};

type ProfileMetric = {
    label: string;
    value: number;
    scoring?: "target" | "minimum" | "maximum" | "distribution";
    target?: number;
};

type ProfileDetailMetrics = {
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
};

type DetailTimeframeKey =
    | "last_week"
    | "last_month"
    | "last_3_months"
    | "last_year"
    | "lifetime";

type NutrientGroup = "macro" | "micro";

type FoodDiaryNutrientSnapshot = {
    macro?: {
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
        fiber?: number;
        sugar?: number;
        saturatedFat?: number;
        transFat?: number;
    };
    micro?: {
        cholesterol?: number;
        sodium?: number;
        potassium?: number;
        calcium?: number;
        iron?: number;
        vitaminA?: number;
        vitaminC?: number;
        vitaminD?: number;
        vitaminB12?: number;
    };
};

const PARENT_MUSCLE_LABELS = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"];
const CHILD_MUSCLE_LABELS = [
    "Chest",
    "Lats",
    "Traps",
    "Lower Back",
    "Quads",
    "Hamstrings",
    "Glutes",
    "Calves",
    "Front Delts",
    "Side Delts",
    "Biceps",
    "Triceps",
    "Forearms",
    "Abs",
];
const PARENT_MUSCLE_LABEL_BY_SLUG: Record<string, string> = {
    chest: "Chest",
    back: "Back",
    legs: "Legs",
    shoulders: "Shoulders",
    arms: "Arms",
    core: "Core",
};
const CHILD_PARENT_BY_LABEL: Record<string, string> = {
    Chest: "Chest",
    Pectorals: "Chest",
    Lats: "Back",
    Traps: "Back",
    "Lower Back": "Back",
    "Rear Delts": "Shoulders",
    Quads: "Legs",
    Hamstrings: "Legs",
    Glutes: "Legs",
    Calves: "Legs",
    "Front Delts": "Shoulders",
    "Side Delts": "Shoulders",
    Biceps: "Arms",
    Triceps: "Arms",
    Forearms: "Arms",
    Abs: "Core",
    Obliques: "Core",
};

// Targets come from the user's own goal row when they have set one, so the diet
// breakdown scores against the same numbers the Meal Log shows.
const EXPANDED_DIET_NUTRIENTS: Array<{
    label: string;
    group: NutrientGroup;
    key: GlobalDailyNutrientTargetKey;
    scoring: "minimum" | "maximum";
}> = [
    { label: "Fiber", group: "macro", key: "fiber", scoring: "minimum" },
    { label: "Sugar", group: "macro", key: "sugar", scoring: "maximum" },
    { label: "Sat Fat", group: "macro", key: "saturatedFat", scoring: "maximum" },
    { label: "Trans Fat", group: "macro", key: "transFat", scoring: "maximum" },
    { label: "Cholesterol", group: "micro", key: "cholesterol", scoring: "maximum" },
    { label: "Sodium", group: "micro", key: "sodium", scoring: "maximum" },
    { label: "Potassium", group: "micro", key: "potassium", scoring: "minimum" },
    { label: "Calcium", group: "micro", key: "calcium", scoring: "minimum" },
    { label: "Iron", group: "micro", key: "iron", scoring: "minimum" },
    { label: "Vitamin A", group: "micro", key: "vitaminA", scoring: "minimum" },
    { label: "Vitamin C", group: "micro", key: "vitaminC", scoring: "minimum" },
    { label: "Vitamin D", group: "micro", key: "vitaminD", scoring: "minimum" },
    { label: "B12", group: "micro", key: "vitaminB12", scoring: "minimum" },
];

const RANGED_DETAIL_TIMEFRAME_DAY_COUNTS: Record<Exclude<DetailTimeframeKey, "lifetime">, number> = {
    last_week: 7,
    last_month: 30,
    last_3_months: 90,
    last_year: 365,
};

const DETAIL_TIMEFRAME_KEYS: DetailTimeframeKey[] = [
    "last_week",
    "last_month",
    "last_3_months",
    "last_year",
    "lifetime",
];

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));
const percentOfTarget = (value: number, target: number) =>
    target ? Math.round(clampPercent((value / target) * 100)) : 0;

const parseDateKey = (dateKey: string) => new Date(`${dateKey}T00:00:00.000Z`);

const formatDateKey = (date: Date) => date.toISOString().slice(0, 10);

const subtractDaysFromDateKey = (dateKey: string, days: number) => {
    const date = parseDateKey(dateKey);
    date.setUTCDate(date.getUTCDate() - days);
    return formatDateKey(date);
};

/**
 * Muscle name to one of the six groups, read from the muscle table itself.
 *
 * `CHILD_PARENT_BY_LABEL` only knows the muscles that existed when it was
 * written, and the label path has nothing but a name to go on -- a snapshot
 * records the exercise's own target muscle, not the muscle row behind it. Every
 * muscle added since (Hip Flexors, Adductors, Abductors) therefore reached no
 * group at all: the work still counted toward the total and then appeared on
 * none of the six spokes, so a session made of those exercises was missing from
 * the web while the history went on listing it in full.
 */
const getParentLabelByMuscleName = async () => {
    const rows = await db
        .select({
            name: muscleGroups.name,
            slug: muscleGroups.slug,
            parentSlug: muscleGroups.parentSlug,
        })
        .from(muscleGroups);

    return new Map(
        rows.flatMap(({ name, slug, parentSlug }) => {
            const label = parentSlug
                ? PARENT_MUSCLE_LABEL_BY_SLUG[parentSlug]
                : PARENT_MUSCLE_LABEL_BY_SLUG[slug];
            const muscleName = name?.trim();

            return label && muscleName ? [[muscleName, label] as const] : [];
        })
    );
};

const addMetricValue = (
    counts: Map<string, number>,
    label: string | null | undefined,
    value: number
) => {
    const normalized = label?.trim();
    if (!normalized) {
        return;
    }

    counts.set(normalized, (counts.get(normalized) ?? 0) + value);
};

const readNutrientNumber = (value: unknown) => {
    const numberValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : 0;
};

const getNutrientValue = (
    snapshot: FoodDiaryNutrientSnapshot | null | undefined,
    group: NutrientGroup,
    key: string
) => {
    const groupValue = snapshot?.[group];

    if (groupValue && typeof groupValue === "object") {
        const value = readNutrientNumber((groupValue as Record<string, unknown>)[key]);
        if (value > 0) {
            return value;
        }
    }

    if (key === "cholesterol") {
        return readNutrientNumber((snapshot?.macro as Record<string, unknown> | undefined)?.cholesterol);
    }

    return 0;
};

const getLatestNutritionGoal = async (userId: string, dateKey: string) => {
    const [goal] = await db
        .select()
        .from(userNutritionGoals)
        .where(and(
            eq(userNutritionGoals.userId, userId),
            lte(userNutritionGoals.effectiveDate, dateKey)
        ))
        .orderBy(desc(userNutritionGoals.effectiveDate))
        .limit(1);

    return goal ?? null;
};

const getMacroTargetShares = (
    goal: typeof userNutritionGoals.$inferSelect | null
): Record<keyof typeof GLOBAL_MACRO_TARGET_SHARES, number> => {
    const proteinCalories = readNutrientNumber(goal?.protein) * 4;
    const carbsCalories = readNutrientNumber(goal?.carbs) * 4;
    const fatCalories = readNutrientNumber(goal?.fat) * 9;
    const totalCalories = proteinCalories + carbsCalories + fatCalories;

    if (totalCalories <= 0) {
        return { ...GLOBAL_MACRO_TARGET_SHARES };
    }

    return {
        Protein: Math.round((proteinCalories / totalCalories) * 100),
        Carbs: Math.round((carbsCalories / totalCalories) * 100),
        Fats: Math.round((fatCalories / totalCalories) * 100),
    };
};

const buildDietDetailMetricsFromMeals = (
    meals: Array<{
        diaryDate?: string;
        calories: string | number;
        protein: string | number;
        carbs: string | number;
        fat: string | number;
        nutrientsSnapshot: unknown;
    }>,
    goal: typeof userNutritionGoals.$inferSelect | null,
    targetDayCount: number = 1
): ProfileDetailMetrics => {
    const proteinGrams = meals.reduce((sum, meal) => sum + toWorkoutNumber(meal.protein), 0);
    const carbsGrams = meals.reduce((sum, meal) => sum + toWorkoutNumber(meal.carbs), 0);
    const fatGrams = meals.reduce((sum, meal) => sum + toWorkoutNumber(meal.fat), 0);
    const caloriesConsumed = meals.reduce((sum, meal) => sum + toWorkoutNumber(meal.calories), 0);
    const proteinCalories = proteinGrams * 4;
    const carbsCalories = carbsGrams * 4;
    const fatCalories = fatGrams * 9;
    const macroCalories = proteinCalories + carbsCalories + fatCalories;
    const calorieBase = Math.max(macroCalories, caloriesConsumed, 1);
    const macroTargetShares = getMacroTargetShares(goal);
    const nutrientTargets = resolveNutrientTargets(goal);

    const expandedMetrics = EXPANDED_DIET_NUTRIENTS.map((nutrient) => ({
        label: nutrient.label,
        value: percentOfTarget(
            meals.reduce(
                (sum, meal) =>
                    sum + getNutrientValue(
                        meal.nutrientsSnapshot as FoodDiaryNutrientSnapshot | null | undefined,
                        nutrient.group,
                        nutrient.key
                    ),
                0
            ),
            nutrientTargets[nutrient.key] * Math.max(1, targetDayCount)
        ),
        scoring: nutrient.scoring,
        target: 100,
    }));
    const valueByLabel = new Map(expandedMetrics.map((metric) => [metric.label, metric.value]));

    return {
        metrics: [
            { label: "Protein", value: Math.round((proteinCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Protein },
            { label: "Carbs", value: Math.round((carbsCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Carbs },
            { label: "Fats", value: Math.round((fatCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Fats },
            { label: "Fiber", value: valueByLabel.get("Fiber") ?? 0, scoring: "minimum", target: 100 },
            { label: "Sugar", value: valueByLabel.get("Sugar") ?? 0, scoring: "maximum", target: 100 },
            { label: "Cholesterol", value: valueByLabel.get("Cholesterol") ?? 0, scoring: "maximum", target: 100 },
        ],
        expandedMetrics,
    };
};

const buildDietDetailsByTimeframe = async (
    userId: string,
    endDateKey: string = getTodayKey()
): Promise<Record<DetailTimeframeKey, ProfileDetailMetrics>> => {
    const [meals, goal] = await Promise.all([
        db
            .select({
                diaryDate: foodDiary.diaryDate,
                calories: foodDiary.calories,
                protein: foodDiary.protein,
                carbs: foodDiary.carbs,
                fat: foodDiary.fat,
                nutrientsSnapshot: foodDiary.nutrientsSnapshot,
            })
            .from(foodDiary)
            .where(and(
                eq(foodDiary.userId, userId),
                lte(foodDiary.diaryDate, endDateKey)
            )),
        getLatestNutritionGoal(userId, endDateKey),
    ]);

    return Object.fromEntries(
        DETAIL_TIMEFRAME_KEYS.map((timeframe) => {
            if (timeframe === "lifetime") {
                const loggedDayCount = new Set(meals.map((meal) => meal.diaryDate)).size;
                return [
                    timeframe,
                    buildDietDetailMetricsFromMeals(meals, goal, Math.max(1, loggedDayCount)),
                ];
            }

            const targetDayCount = RANGED_DETAIL_TIMEFRAME_DAY_COUNTS[timeframe];
            const startDate = subtractDaysFromDateKey(
                endDateKey,
                targetDayCount - 1
            );
            const timeframeMeals = meals.filter((meal) =>
                meal.diaryDate >= startDate && meal.diaryDate <= endDateKey
            );

            return [timeframe, buildDietDetailMetricsFromMeals(timeframeMeals, goal, targetDayCount)];
        })
    ) as Record<DetailTimeframeKey, ProfileDetailMetrics>;
};

const buildPublicDietDetailMetrics = async (userId: string, dateKey: string = getTodayKey()) => {
    const dietDetailsByTimeframe = await buildDietDetailsByTimeframe(userId, dateKey);

    return {
        dietDetail: dietDetailsByTimeframe.last_month,
        dietDetailsByTimeframe,
    };
};

const getPlannedExerciseWeight = (
    sets: Array<{ reps: number; weight: number }>
) => {
    const volume = sets.reduce(
        (sum, set) => sum + Math.max(set.reps, 0) * Math.max(set.weight, 0),
        0
    );
    if (volume > 0) {
        return volume;
    }

    const reps = sets.reduce((sum, set) => sum + Math.max(set.reps, 0), 0);
    return reps > 0 ? reps : Math.max(sets.length, 1);
};

const buildPublicExerciseDetailMetrics = async (userId: string) => {
    const [splits, catalogExercises, parentLabelByMuscleName] = await Promise.all([
        getWorkoutSplitDetails(userId),
        getCatalogExercisesWithTargets(),
        getParentLabelByMuscleName(),
    ]);
    const parentCounts = new Map<string, number>();
    const childCounts = new Map<string, number>();
    const catalogById = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]));
    let totalWeight = 0;

    splits.forEach((split) => {
        split.exercises.forEach((exercise) => {
            const exerciseWeight = getPlannedExerciseWeight(exercise.sets);
            const catalogExercise = exercise.exerciseCatalogId
                ? catalogById.get(exercise.exerciseCatalogId)
                : null;

            if (catalogExercise?.targets.length) {
                catalogExercise.targets.forEach((target) => {
                    const weight = exerciseWeight * (target.percentage / 100);
                    const muscle = target.muscleGroup;
                    const parentLabel = muscle.parentSlug
                        ? PARENT_MUSCLE_LABEL_BY_SLUG[muscle.parentSlug]
                        : PARENT_MUSCLE_LABEL_BY_SLUG[muscle.slug];

                    addMetricValue(parentCounts, parentLabel, weight);
                    if (muscle.parentSlug) {
                        addMetricValue(childCounts, muscle.name, weight);
                    }
                    totalWeight += weight;
                });
                return;
            }

            const targetLabel = exercise.targetMuscle?.trim();
            if (!targetLabel) {
                return;
            }

            if (PARENT_MUSCLE_LABELS.includes(targetLabel)) {
                addMetricValue(parentCounts, targetLabel, exerciseWeight);
            } else {
                addMetricValue(childCounts, targetLabel, exerciseWeight);
                addMetricValue(
                    parentCounts,
                    CHILD_PARENT_BY_LABEL[targetLabel]
                        ?? parentLabelByMuscleName.get(targetLabel),
                    exerciseWeight
                );
            }
            totalWeight += exerciseWeight;
        });
    });

    const safeTotal = Math.max(totalWeight, 1);
    const toMetric = (label: string): ProfileMetric => ({
        label,
        value: Math.round(((parentCounts.get(label) ?? childCounts.get(label) ?? 0) / safeTotal) * 100),
        scoring: "distribution",
    });
    const knownLabels = new Set([...PARENT_MUSCLE_LABELS, ...CHILD_MUSCLE_LABELS]);
    const dynamicLabels = Array.from(childCounts.keys())
        .filter((label) => !knownLabels.has(label))
        .sort((left, right) => (childCounts.get(right) ?? 0) - (childCounts.get(left) ?? 0));

    return {
        metrics: PARENT_MUSCLE_LABELS.map(toMetric),
        expandedMetrics: [...CHILD_MUSCLE_LABELS, ...dynamicLabels].map(toMetric),
    };
};

const getWorkoutImpactWeight = (impact: {
    sets: string | number;
    reps: string | number;
    volume: string | number;
}) => {
    const volume = toWorkoutNumber(impact.volume);
    if (volume > 0) {
        return volume;
    }

    const reps = toWorkoutNumber(impact.reps);
    if (reps > 0) {
        return reps;
    }

    return toWorkoutNumber(impact.sets);
};

/** One muscle's share of one exercise's work, however that work was sourced. */
type MuscleWeightRow = {
    muscleName: string;
    /** Absent when the row carries a plain display label rather than a
     *  catalogued muscle group — a planned exercise's own target muscle. */
    muscleSlug: string | null;
    parentSlug: string | null;
    weight: number;
};

const buildExerciseDetailMetricsFromMuscleWeights = (
    rows: MuscleWeightRow[],
    parentLabelByMuscleName: Map<string, string>
): ProfileDetailMetrics => {
    const parentCounts = new Map<string, number>();
    const childCounts = new Map<string, number>();
    let totalWeight = 0;

    rows.forEach((row) => {
        const weight = row.weight;
        if (weight <= 0) {
            return;
        }

        const parentLabel = row.parentSlug
            ? PARENT_MUSCLE_LABEL_BY_SLUG[row.parentSlug]
            : row.muscleSlug
                ? PARENT_MUSCLE_LABEL_BY_SLUG[row.muscleSlug]
                : undefined;

        if (parentLabel) {
            addMetricValue(parentCounts, parentLabel, weight);
            if (row.parentSlug) {
                addMetricValue(childCounts, row.muscleName, weight);
            }
        } else if (PARENT_MUSCLE_LABELS.includes(row.muscleName)) {
            // A label with no slug behind it names a whole group as often as a
            // single head, and "Back" filed as a sub-muscle reaches neither the
            // web's Back spoke nor any of its children.
            addMetricValue(parentCounts, row.muscleName, weight);
        } else {
            addMetricValue(childCounts, row.muscleName, weight);
            addMetricValue(
                parentCounts,
                CHILD_PARENT_BY_LABEL[row.muscleName]
                    ?? parentLabelByMuscleName.get(row.muscleName),
                weight
            );
        }

        totalWeight += weight;
    });

    const safeTotal = Math.max(totalWeight, 1);
    const toMetric = (label: string): ProfileMetric => ({
        label,
        value: Math.round(((parentCounts.get(label) ?? childCounts.get(label) ?? 0) / safeTotal) * 100),
        scoring: "distribution",
    });
    const knownLabels = new Set([...PARENT_MUSCLE_LABELS, ...CHILD_MUSCLE_LABELS]);
    const dynamicLabels = Array.from(childCounts.keys())
        .filter((label) => !knownLabels.has(label))
        .sort((left, right) => (childCounts.get(right) ?? 0) - (childCounts.get(left) ?? 0));

    return {
        metrics: PARENT_MUSCLE_LABELS.map(toMetric),
        expandedMetrics: [...CHILD_MUSCLE_LABELS, ...dynamicLabels].map(toMetric),
    };
};

type CatalogExerciseWithTargets = Awaited<
    ReturnType<typeof getCatalogExercisesWithTargets>
>[number];

/** Volume actually lifted in a snapshot's exercise, falling back to reps and
 *  then set count so a bodyweight or cardio entry still counts as work done. */
const getRecordedExerciseWeight = (sets: SnapshotExercise["sets"]) => {
    const completed = sets.filter((set) => set.completed !== false);
    const volume = completed.reduce(
        (sum, set) => sum + Math.max(set.reps, 0) * Math.max(set.weight, 0),
        0
    );
    if (volume > 0) {
        return volume;
    }

    const reps = completed.reduce((sum, set) => sum + Math.max(set.reps, 0), 0);
    return reps > 0 ? reps : completed.length;
};

/** The same attribution the impacts carry, read off a finished session's own
 *  snapshot: catalogue targets when the exercise is linked to one, and the
 *  exercise's own target muscle when it is not. */
const getSnapshotMuscleWeights = (
    snapshot: WorkoutSnapshot | null,
    catalogById: Map<string, CatalogExerciseWithTargets>
): MuscleWeightRow[] =>
    (snapshot?.exercises ?? []).flatMap((exercise): MuscleWeightRow[] => {
        const exerciseWeight = getRecordedExerciseWeight(exercise.sets ?? []);
        if (exerciseWeight <= 0) {
            return [];
        }

        const catalogExercise = exercise.exerciseCatalogId
            ? catalogById.get(exercise.exerciseCatalogId)
            : undefined;

        if (catalogExercise?.targets.length) {
            return catalogExercise.targets.map((target) => ({
                muscleName: target.muscleGroup.name,
                muscleSlug: target.muscleGroup.slug,
                parentSlug: target.muscleGroup.parentSlug,
                weight: exerciseWeight * (target.percentage / 100),
            }));
        }

        const targetLabel = exercise.targetMuscle?.trim();
        if (!targetLabel) {
            return [];
        }

        return [{
            muscleName: targetLabel,
            muscleSlug: null,
            parentSlug: null,
            weight: exerciseWeight,
        }];
    });

const buildExerciseDetailsByTimeframe = async (
    userId: string,
    endDateKey: string = getTodayKey()
): Promise<Record<DetailTimeframeKey, ProfileDetailMetrics>> => {
    const endDate = parseDateKey(endDateKey);
    endDate.setUTCHours(23, 59, 59, 999);

    // Impact rows are the server's own attribution and stay the preferred
    // reading, but a session only produces them when its exercises were linked
    // to the catalogue and that entry named its muscles. Everything else — a
    // workout logged against a plain exercise, one whose catalogue entry has no
    // muscle targets — wrote none, and the card then had nothing to draw over a
    // history full of finished workouts. Those sessions are attributed from
    // their own snapshot instead, which is what the owner's profile already
    // does client-side. The two are split in SQL, so one workout can never be
    // counted through both readings, and a fully attributed history still pays
    // for none of the snapshots.
    const [impacts, unattributedSessions, catalogExercises, parentLabelByMuscleName] = await Promise.all([
        db
            .select({
                finishedAt: workoutSessions.finishedAt,
                muscleName: muscleGroups.name,
                muscleSlug: muscleGroups.slug,
                parentSlug: muscleGroups.parentSlug,
                sets: workoutMuscleImpacts.sets,
                reps: workoutMuscleImpacts.reps,
                volume: workoutMuscleImpacts.volume,
            })
            .from(workoutMuscleImpacts)
            .innerJoin(workoutSessions, eq(workoutMuscleImpacts.sessionId, workoutSessions.id))
            .innerJoin(muscleGroups, eq(workoutMuscleImpacts.muscleGroupId, muscleGroups.id))
            .where(and(
                eq(workoutMuscleImpacts.userId, userId),
                eq(workoutSessions.status, "completed"),
                lte(workoutSessions.finishedAt, endDate)
            )),
        db
            .select({
                finishedAt: workoutSessions.finishedAt,
                snapshot: workoutSessions.snapshot,
            })
            .from(workoutSessions)
            .where(and(
                eq(workoutSessions.userId, userId),
                eq(workoutSessions.status, "completed"),
                lte(workoutSessions.finishedAt, endDate),
                // Matched on the same two columns the impacts query selects by,
                // so the two halves are exactly complementary and no session
                // can fall between them.
                notExists(
                    db
                        .select({ impact: sql`1` })
                        .from(workoutMuscleImpacts)
                        .where(and(
                            eq(workoutMuscleImpacts.sessionId, workoutSessions.id),
                            eq(workoutMuscleImpacts.userId, userId)
                        ))
                )
            )),
        getCatalogExercisesWithTargets(),
        getParentLabelByMuscleName(),
    ]);

    const catalogById = new Map(
        catalogExercises.map((exercise) => [exercise.id, exercise])
    );

    const rows: Array<MuscleWeightRow & { finishedAt: Date | null }> = [
        ...impacts.map((impact) => ({
            finishedAt: impact.finishedAt,
            muscleName: impact.muscleName,
            muscleSlug: impact.muscleSlug,
            parentSlug: impact.parentSlug,
            weight: getWorkoutImpactWeight(impact),
        })),
        ...unattributedSessions.flatMap((session) =>
            getSnapshotMuscleWeights(
                session.snapshot as WorkoutSnapshot | null,
                catalogById
            ).map((row) => ({ ...row, finishedAt: session.finishedAt }))
        ),
    ];

    return Object.fromEntries(
        DETAIL_TIMEFRAME_KEYS.map((timeframe) => {
            if (timeframe === "lifetime") {
                return [
                    timeframe,
                    buildExerciseDetailMetricsFromMuscleWeights(rows, parentLabelByMuscleName),
                ];
            }

            const startDate = parseDateKey(
                subtractDaysFromDateKey(
                    endDateKey,
                    RANGED_DETAIL_TIMEFRAME_DAY_COUNTS[timeframe] - 1
                )
            );
            const timeframeRows = rows.filter((row) =>
                row.finishedAt && row.finishedAt >= startDate
            );

            return [
                timeframe,
                buildExerciseDetailMetricsFromMuscleWeights(timeframeRows, parentLabelByMuscleName),
            ];
        })
    ) as Record<DetailTimeframeKey, ProfileDetailMetrics>;
};

const applyExerciseTargets = (
    actual: ProfileDetailMetrics,
    planned: ProfileDetailMetrics
): ProfileDetailMetrics => {
    const hasPlan = [...planned.metrics, ...planned.expandedMetrics]
        .some((metric) => metric.value > 0);
    if (!hasPlan) {
        return actual;
    }

    const applyTargets = (
        actualMetrics: ProfileMetric[],
        plannedMetrics: ProfileMetric[]
    ) => {
        const targetByLabel = new Map(
            plannedMetrics.map((metric) => [metric.label, clampPercent(metric.value)])
        );

        return actualMetrics.map((metric) => ({
            ...metric,
            target: targetByLabel.get(metric.label) ?? 0,
        }));
    };

    return {
        metrics: applyTargets(actual.metrics, planned.metrics),
        expandedMetrics: applyTargets(actual.expandedMetrics, planned.expandedMetrics),
    };
};

const buildPublicExerciseHistoryDetailMetrics = async (
    userId: string,
    dateKey: string = getTodayKey()
) => {
    const [rawDetailsByTimeframe, plannedDetail] = await Promise.all([
        buildExerciseDetailsByTimeframe(userId, dateKey),
        buildPublicExerciseDetailMetrics(userId),
    ]);
    const exerciseDetailsByTimeframe = Object.fromEntries(
        DETAIL_TIMEFRAME_KEYS.map((timeframe) => [
            timeframe,
            applyExerciseTargets(rawDetailsByTimeframe[timeframe], plannedDetail),
        ])
    ) as Record<DetailTimeframeKey, ProfileDetailMetrics>;

    return {
        exerciseDetail: exerciseDetailsByTimeframe.last_month,
        exerciseDetailsByTimeframe,
    };
};

const getPublicProfileDetails = async (userId: string, dateKey: string) => {
    const [exerciseDetails, dietDetails] = await Promise.all([
        buildPublicExerciseHistoryDetailMetrics(userId, dateKey),
        buildPublicDietDetailMetrics(userId, dateKey),
    ]);

    return { ...exerciseDetails, ...dietDetails };
};

const handleProfileCustomizationError = (
    error: unknown,
    res: Response,
    fallbackMessage: string
) => {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Invalid profile customization request",
        });
    }

    if (error instanceof CloudinaryUploadError || error instanceof ProfileCustomizationError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
};


// Current + longest streak for a user
const getStreaks = (userId: string, currentDate?: string) =>
    getUserStreak(userId, currentDate);

export const getOwnProfilePayload = async (userId: string, dateKey: string = getTodayKey()) => {
    await syncUserMembershipRole(userId);

    const [user] = await db
        .select({
            id: users.id,
            username: users.username,
            email: users.email,
            role: users.role,
            xp: users.xp,
            level: users.level,
            isPrivate: users.isPrivate,
            completedTutorials: users.completedTutorials,
            createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId));

    if (!user) {
        return null;
    }

    const [
        streakResult,
        customization,
        details,
        followSummary,
        auraActivity,
    ] = await Promise.all([
        getStreaks(user.id, dateKey),
        getProfileCustomization(user.id),
        getPublicProfileDetails(user.id, dateKey),
        getFollowSummary(user.id, user.id),
        getProfileAuraActivity(
            user.id,
            user.role === "premium" || user.role === "admin"
        ),
    ]);

    const xpForNextLevel = user.level * 100;

    return {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        avatarUrl: customization.avatarUrl,
        bannerUrl: customization.bannerUrl,
        activeFrame: customization.activeFrame,
        xp: user.xp,
        level: user.level,
        isPrivate: user.isPrivate,
        completedTutorials: user.completedTutorials ?? [],
        xpForNextLevel,
        currentStreak: streakResult.currentStreak,
        longestStreak: streakResult.longestStreak,
        streakResetsRemaining: streakResult.resetsRemaining,
        streakResetDate: streakResult.resetDate,
        auraActivity,
        ...followSummary,
        ...details,
    };
};

ProfileRouter.get("/me", async (req: Request, res: Response) => {
    try {
        const profile = await getOwnProfilePayload(req.userId!.id, resolveDateKey(req.query.date));
        if (!profile) return res.status(404).json({ success: false, message: "User not found" });

        return res.status(200).json({ success: true, profile });

    } catch (error) {
        console.error("Failed to fetch profile:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch profile" });
    }
});

ProfileRouter.post("/avatar", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { image, mimeType } = uploadProfileImageSchema.parse(req.body);
        const upload = await uploadImageToCloudinary({
            image,
            mimeType,
            folder: "aura/profile-avatars",
        });
        const customization = await setProfileAvatarUrl(userId, upload.secureUrl, upload.publicId);

        return res.status(200).json({
            success: true,
            message: "Profile avatar updated",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to update profile avatar"
        );
    }
});

ProfileRouter.delete("/avatar", async (req: Request, res: Response) => {
    try {
        const customization = await removeProfileAvatar(req.userId!.id);

        return res.status(200).json({
            success: true,
            message: "Profile avatar removed",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to remove profile avatar"
        );
    }
});

// Custom banner uploads are restricted to admins (regular users receive 403).
// Regular users purchase and equip banners through the shop.
ProfileRouter.post("/banner", requireAdmin, async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { image, mimeType } = uploadProfileImageSchema.parse(req.body);
        const upload = await uploadImageToCloudinary({
            image,
            mimeType,
            folder: "aura/profile-banners",
        });
        const customization = await setProfileBannerUrl(userId, upload.secureUrl, upload.publicId);

        return res.status(200).json({
            success: true,
            message: "Profile banner updated",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to update profile banner"
        );
    }
});

ProfileRouter.post("/banner/equip", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { bannerId } = equipBannerSchema.parse(req.body);
        const customization = await equipProfileBanner(userId, bannerId ?? null);

        return res.status(200).json({
            success: true,
            message: bannerId ? "Profile banner equipped" : "Profile banner removed",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to equip profile banner"
        );
    }
});

ProfileRouter.post("/frame/equip", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { frameId } = equipFrameSchema.parse(req.body);
        const customization = await equipProfileFrame(userId, frameId ?? null);

        return res.status(200).json({
            success: true,
            message: frameId ? "Profile frame equipped" : "Profile frame removed",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to equip profile frame"
        );
    }
});

ProfileRouter.patch("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = updateProfileSchema.parse(req.body);

        const [user] = await db
            .update(users)
            .set({
                username: parsed.username,
            })
            .where(eq(users.id, userId))
            .returning({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
            });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const customization = await getProfileCustomization(user.id);

        return res.status(200).json({
            success: true,
            message: "Profile updated",
            user,
            profile: customization,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid username",
            });
        }

        console.error("Failed to update profile:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update profile",
        });
    }
});

// Marks a tutorial as finished (or clears it so it shows again). Stored as a
// set: adding an id that is already there is a no-op.
ProfileRouter.patch("/me/tutorials", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { tutorialId, completed } = updateTutorialSchema.parse(req.body);

        const [user] = await db
            .update(users)
            .set({
                completedTutorials: completed
                    ? sql`CASE
                        WHEN ${users.completedTutorials} @> jsonb_build_array(${tutorialId}::text) THEN ${users.completedTutorials}
                        ELSE ${users.completedTutorials} || jsonb_build_array(${tutorialId}::text)
                    END`
                    : sql`${users.completedTutorials} - ${tutorialId}::text`,
            })
            .where(eq(users.id, userId))
            .returning({ completedTutorials: users.completedTutorials });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            completedTutorials: user.completedTutorials,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid tutorial update",
            });
        }

        console.error("Failed to update tutorials:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update tutorials",
        });
    }
});

// Toggle account privacy. A private account keeps its detailed stats hidden.
ProfileRouter.patch("/me/privacy", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { isPrivate } = updatePrivacySchema.parse(req.body);

        const [user] = await db
            .update(users)
            .set({ isPrivate })
            .where(eq(users.id, userId))
            .returning({ id: users.id, isPrivate: users.isPrivate });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: isPrivate ? "Account is now private" : "Account is now public",
            isPrivate: user.isPrivate,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "isPrivate must be a boolean",
            });
        }

        console.error("Failed to update privacy:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update privacy",
        });
    }
});

ProfileRouter.delete("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;

        const [profileAssets, postAssets] = await Promise.all([
            db
                .select({
                    avatarPublicId: userProfile.avatarPublicId,
                    bannerPublicId: userProfile.bannerPublicId,
                })
                .from(userProfile)
                .where(eq(userProfile.userId, userId))
                .limit(1),
            db
                .select({ publicId: posts.imagePublicId })
                .from(posts)
                .where(eq(posts.userId, userId)),
        ]);

        const publicIds = [
            profileAssets[0]?.avatarPublicId,
            profileAssets[0]?.bannerPublicId,
            ...postAssets.map((asset) => asset.publicId),
        ].filter((value): value is string => Boolean(value));
        await Promise.all(
            publicIds.map((publicId) => destroyCloudinaryImage(publicId))
        );

        const [deletedUser] = await db
            .delete(users)
            .where(eq(users.id, userId))
            .returning({ id: users.id });

        if (!deletedUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Account deleted",
        });
    } catch (error) {
        console.error("Failed to delete account:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete account",
        });
    }
});

// Public profile of another user. Respects the target's privacy setting:
// private accounts expose baseline profile data. Posts are included only when
// the private account follows the viewer; detailed stats remain hidden.
ProfileRouter.get("/:userId", async (req: Request<PublicProfileParams>, res: Response) => {
    try {
        const viewerId = req.userId!.id;
        const targetId = parseUuidParam(req.params.userId);

        if (!targetId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }

        const [user, viewerRole] = await Promise.all([
            db
                .select({
                    id: users.id,
                    username: users.username,
                    role: users.role,
                    level: users.level,
                    xp: users.xp,
                    isPrivate: users.isPrivate,
                    createdAt: users.createdAt,
                })
                .from(users)
                .where(eq(users.id, targetId))
                .limit(1)
                .then((rows) => rows[0]),
            syncUserMembershipRole(viewerId),
        ]);

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        if (
            viewerId !== user.id &&
            viewerRole !== "admin" &&
            await areUsersBlocked(viewerId, user.id)
        ) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const isOwnProfile = viewerId === user.id;
        // Premium UI inside the detail cards (expand + extended timeframes) is gated
        // on the *viewer's* plan, never the target's. Own-profile unlocks viewing
        // the cards, but a freemium viewer must still see them locked.
        const viewerIsPremium = viewerRole === "premium" || viewerRole === "admin";
        const targetHasPremium = user.role === "premium" || user.role === "admin";
        const canViewDetails = targetHasPremium && (isOwnProfile || viewerIsPremium);
        const detailsLockReason = !targetHasPremium
            ? "target_not_premium"
            : !viewerIsPremium && !isOwnProfile
                ? "viewer_not_premium"
                : null;
        const profileDateKey = resolveDateKey(req.query.date);
        const [{ currentStreak, longestStreak, resetsRemaining, resetDate }, customization, followSummary] = await Promise.all([
            getStreaks(user.id, profileDateKey),
            getProfileCustomization(user.id),
            getFollowSummary(viewerId, user.id),
        ]);

        // Always-visible baseline (shown even for private accounts)
        const baseProfile = {
            id: user.id,
            username: user.username,
            role: user.role,
            avatarUrl: customization.avatarUrl,
            bannerUrl: customization.bannerUrl,
            activeFrame: customization.activeFrame,
            level: user.level,
                currentStreak,
                streakResetsRemaining: resetsRemaining,
                streakResetDate: resetDate,
            isPrivate: user.isPrivate,
            isOwnProfile,
            joinedAt: user.createdAt,
            ...followSummary,
        };

        // Private and not the owner → return the limited view only
        if (user.isPrivate && !isOwnProfile && viewerRole !== "admin") {
            return res.status(200).json({
                success: true,
                profile: {
                    ...baseProfile,
                    isAccessible: false,
                },
            });
        }

        // Public (or own) → return the full profile
        const xpForNextLevel = user.level * 100;
        // Viewer's local day so "today's diet" lines up with their calendar, not UTC.
        const dietDateKey = profileDateKey;
        const [auraActivity, details, recentWorkouts] = await Promise.all([
            // Other-user profiles expose the same rolling weekly Aura graph as
            // the owner profile, without querying longer premium history.
            getProfileAuraActivity(user.id, false),
            canViewDetails ? getPublicProfileDetails(user.id, dietDateKey) : Promise.resolve(null),
            // Timing and volume only, for the recovery chart.
            getRecentWorkouts(user.id),
        ]);

        return res.status(200).json({
            success: true,
            profile: {
                ...baseProfile,
                isAccessible: true,
                xp: user.xp,
                xpForNextLevel,
                longestStreak,
                streakResetsRemaining: resetsRemaining,
                streakResetDate: resetDate,
                auraActivity,
                recentWorkouts,
                detailsUnlocked: canViewDetails,
                detailsLockReason,
                viewerIsPremium,
                ...(details ? details : {}),
            },
        });
    } catch (error) {
        console.error("Failed to fetch public profile:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch profile",
        });
    }
});
