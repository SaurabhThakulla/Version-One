import type { Activity } from "../../api/activity";
import type { FoodDiaryMeal, NutritionSummaryResponse } from "../../api/foodDiary";
import type { CompletedWorkoutSession } from "../../api/workout";
import {
    formatDistanceKm,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
    type GeoPoint,
} from "../../services/activity/activityMath";
import { getActivityRouteSegments } from "../../services/activity/activityRoute";
import {
    ACTIVITY_TEMPLATES,
    DIET_TEMPLATES,
    EXERCISE_TEMPLATES,
    WORKOUT_TEMPLATES,
} from "./shareTemplates";
import type { SharePayload, ShareField, ShareRadar } from "./shareTypes";

/**
 * Turns app data into share payloads.
 *
 * Every field is read from something the app actually recorded. Where a number
 * is not available -- no goal set, no personal record, no elevation from the
 * device -- the field is left out of the payload entirely rather than shown as
 * a zero, because a zero on a share card reads as a measurement.
 */

const MEAL_TYPES: Array<FoodDiaryMeal["mealType"]> = [
    "breakfast",
    "lunch",
    "dinner",
    "snack",
];

const formatDate = (value: string | Date) =>
    new Date(value).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
    });

const round = (value: number) => Math.round(value);

/**
 * Percentage of the day's targets that were met, averaged across calories and
 * the three macros, each capped at 100.
 *
 * Deliberately a plain average of goal completion rather than a proprietary
 * "score": it can be explained in one sentence, and it cannot flatter a day
 * that went over on everything.
 */
export function getNutritionGoalCompletion(
    summary: NutritionSummaryResponse
): number | null {
    const pairs: Array<[number, number]> = [
        [summary.caloriesConsumed, summary.calorieGoal],
        [summary.proteinGrams, summary.proteinGoal],
        [summary.carbsGrams, summary.carbsGoal],
        [summary.fatGrams, summary.fatGoal],
    ];

    const scored = pairs.filter(([, goal]) => goal > 0);
    if (scored.length === 0) {
        return null;
    }

    const total = scored.reduce(
        (sum, [actual, goal]) => sum + Math.min(100, (actual / goal) * 100),
        0
    );

    return Math.round(total / scored.length);
}

export type DietShareInput = {
    summary?: NutritionSummaryResponse | undefined;
    meals?: FoodDiaryMeal[];
    dateKey?: string;
    periodLabel?: string;
    /** The nutrition-balance web, for the graph templates. */
    radar?: ShareRadar | null;
    defaultTemplateId?: string;
};

export function buildDietSharePayload(
    input: DietShareInput
): SharePayload | null {
    const {
        summary,
        meals = [],
        dateKey,
        periodLabel,
        radar = null,
        defaultTemplateId,
    } = input;

    if (!summary && (!radar || radar.metrics.length === 0) && meals.length === 0) {
        return null;
    }

    const isMultiDay = Boolean(periodLabel && periodLabel !== "Today");
    const label = periodLabel ?? (dateKey ? formatDate(dateKey) : "Nutrition");

    const mealsLogged = MEAL_TYPES.filter((mealType) =>
        meals.some((meal) => meal.mealType === mealType)
    ).length;

    const fields: ShareField[] = [];
    const defaultFieldIds: string[] = [];

    if (summary && !isMultiDay) {
        const caloriesRemaining =
            summary.calorieGoal > 0
                ? Math.max(0, summary.calorieGoal - summary.caloriesConsumed)
                : null;
        const goalCompletion = getNutritionGoalCompletion(summary);

        fields.push(
            {
                id: "calories",
                label: "Calories",
                value: round(summary.caloriesConsumed).toLocaleString(),
                unit: "kcal",
                emphasis: true,
            },
            {
                id: "protein",
                label: "Protein",
                value: String(round(summary.proteinGrams)),
                unit: "g",
            },
            {
                id: "carbs",
                label: "Carbs",
                value: String(round(summary.carbsGrams)),
                unit: "g",
            },
            {
                id: "fat",
                label: "Fat",
                value: String(round(summary.fatGrams)),
                unit: "g",
            },
            {
                id: "meals",
                label: "Meals logged",
                value: `${mealsLogged}/${MEAL_TYPES.length}`,
            }
        );
        defaultFieldIds.push("calories", "protein", "carbs", "fat");

        if (caloriesRemaining !== null) {
            fields.push({
                id: "calories_remaining",
                label: "Calories left",
                value: round(caloriesRemaining).toLocaleString(),
                unit: "kcal",
            });
        }

        if (goalCompletion !== null) {
            fields.push({
                id: "nutrition_score",
                label: "Goals met",
                value: String(goalCompletion),
                unit: "%",
            });
        }

        if (summary.calorieGoal > 0) {
            fields.push({
                id: "calorie_goal",
                label: "Daily calorie goal",
                value: round(summary.calorieGoal).toLocaleString(),
                unit: "kcal",
                sensitive: true,
            });
        }
    } else if (radar && radar.metrics.length > 0) {
        const proteinMetric = radar.metrics.find((m) => m.label === "Protein");
        const carbsMetric = radar.metrics.find((m) => m.label === "Carbs");
        const fatMetric = radar.metrics.find((m) => m.label === "Fats" || m.label === "Fat");
        const fiberMetric = radar.metrics.find((m) => m.label === "Fiber");
        const sugarMetric = radar.metrics.find((m) => m.label === "Sugar");
        const cholesterolMetric = radar.metrics.find((m) => m.label === "Cholesterol");

        if (proteinMetric) {
            fields.push({
                id: "protein",
                label: "Protein",
                value: `${proteinMetric.value}%`,
                unit: "cals",
                emphasis: true,
            });
            defaultFieldIds.push("protein");
        }
        if (carbsMetric) {
            fields.push({
                id: "carbs",
                label: "Carbs",
                value: `${carbsMetric.value}%`,
                unit: "cals",
            });
            defaultFieldIds.push("carbs");
        }
        if (fatMetric) {
            fields.push({
                id: "fat",
                label: "Fat",
                value: `${fatMetric.value}%`,
                unit: "cals",
            });
            defaultFieldIds.push("fat");
        }
        if (fiberMetric) {
            fields.push({
                id: "fiber",
                label: "Fiber",
                value: `${fiberMetric.value}%`,
                unit: "goal",
            });
            defaultFieldIds.push("fiber");
        }
        if (sugarMetric) {
            fields.push({
                id: "sugar",
                label: "Sugar",
                value: `${sugarMetric.value}%`,
                unit: "limit",
            });
        }
        if (cholesterolMetric) {
            fields.push({
                id: "cholesterol",
                label: "Cholesterol",
                value: `${cholesterolMetric.value}%`,
                unit: "limit",
            });
        }
    }

    return {
        kind: "diet",
        title: isMultiDay ? "Nutrition balance" : "Today's nutrition",
        subtitle: label,
        fields,
        defaultFieldIds:
            defaultFieldIds.length > 0 ? defaultFieldIds : ["protein", "carbs", "fat"],
        templates: DIET_TEMPLATES,
        defaultTemplateId,
        radar,
        shareText: `My Aurax nutrition ${isMultiDay ? `balance: ${label}` : `for ${label}`}`,
    };
}

export type ExerciseShareInput = {
    /** Completed sessions inside the period being shared. */
    sessions: CompletedWorkoutSession[];
    periodLabel: string;
    streakDays: number | null;
    topMuscle: string | null;
    /** The muscle-focus web, for the graph templates. */
    radar?: ShareRadar | null;
    /** Template to open the sheet on, e.g. when entered from a graph button. */
    defaultTemplateId?: string;
};

/**
 * Always returns a payload, including for a period with no sessions.
 *
 * An empty week is still shareable -- the web graph is the point of the graph
 * templates, and it draws whether or not anything was logged. Returning null
 * here also took the share control off the card entirely, so the button
 * appeared and vanished depending on how recently the user had trained.
 */
export function buildExerciseSharePayload(
    input: ExerciseShareInput
): SharePayload {
    const {
        sessions,
        periodLabel,
        streakDays,
        topMuscle,
        radar = null,
        defaultTemplateId,
    } = input;

    const totalVolume = sessions.reduce(
        (sum, session) => sum + session.totalVolume,
        0
    );
    const totalMinutes = sessions.reduce(
        (sum, session) => sum + session.durationMinutes,
        0
    );
    const totalCalories = sessions.reduce(
        (sum, session) => sum + session.caloriesBurned,
        0
    );
    const totalSets = sessions.reduce(
        (sum, session) => sum + (session.snapshot?.totalSets ?? 0),
        0
    );
    const totalReps = sessions.reduce(
        (sum, session) => sum + (session.snapshot?.totalReps ?? 0),
        0
    );

    const fields: ShareField[] = [
        {
            id: "sessions",
            label: "Workouts",
            value: String(sessions.length),
            emphasis: true,
        },
        {
            id: "volume",
            label: "Volume",
            value: formatCompactNumber(totalVolume),
            unit: "kg",
        },
        {
            id: "duration",
            label: "Time trained",
            value: formatDurationCompact(totalMinutes * 60),
        },
    ];

    if (totalSets > 0) {
        fields.push({ id: "sets", label: "Sets", value: String(totalSets) });
    }
    if (totalReps > 0) {
        fields.push({ id: "reps", label: "Reps", value: String(totalReps) });
    }
    if (totalCalories > 0) {
        fields.push({
            id: "calories",
            label: "Calories",
            value: round(totalCalories).toLocaleString(),
            unit: "kcal",
        });
    }
    if (topMuscle) {
        fields.push({ id: "focus", label: "Main focus", value: topMuscle });
    }
    if (streakDays !== null && streakDays > 0) {
        fields.push({
            id: "streak",
            label: "Streak",
            value: String(streakDays),
            unit: streakDays === 1 ? "day" : "days",
        });
    }

    return {
        kind: "exercise",
        title: "Training summary",
        subtitle: periodLabel,
        fields,
        defaultFieldIds: ["sessions", "volume", "duration", "sets"],
        templates: EXERCISE_TEMPLATES,
        defaultTemplateId,
        radar,
        streakLine: streakDays !== null ? String(streakDays) : null,
        shareText: `My Aurax training: ${periodLabel}`,
    };
}

export type WorkoutShareInput = {
    session: CompletedWorkoutSession;
    streakDays: number | null;
    /** Best set of the session, e.g. "Bench Press · 60 kg × 8". */
    recordLine: string | null;
};

export function buildWorkoutSharePayload(
    input: WorkoutShareInput
): SharePayload | null {
    const { session, streakDays, recordLine } = input;
    const snapshot = session.snapshot;

    if (!snapshot) {
        return null;
    }

    const fields: ShareField[] = [
        {
            id: "duration",
            label: "Duration",
            value: formatDurationCompact(session.durationMinutes * 60),
            emphasis: true,
        },
        {
            id: "volume",
            label: "Volume",
            value: formatCompactNumber(session.totalVolume),
            unit: "kg",
        },
        {
            id: "exercises",
            label: "Exercises",
            value: String(snapshot.exercises.length),
        },
        { id: "sets", label: "Sets", value: String(snapshot.totalSets) },
        { id: "reps", label: "Reps", value: String(snapshot.totalReps) },
    ];

    if (session.caloriesBurned > 0) {
        fields.push({
            id: "calories",
            label: "Calories",
            value: round(session.caloriesBurned).toLocaleString(),
            unit: "kcal",
        });
    }

    if (recordLine) {
        fields.push({ id: "record", label: "Best set", value: recordLine });
    }

    if (streakDays !== null && streakDays > 0) {
        fields.push({
            id: "streak",
            label: "Streak",
            value: String(streakDays),
            unit: streakDays === 1 ? "day" : "days",
        });
    }

    const completedAt = session.finishedAt ?? session.startedAt;

    return {
        kind: "workout",
        title: snapshot.title || "Workout",
        subtitle: formatDate(completedAt),
        fields,
        defaultFieldIds: ["duration", "volume", "exercises", "sets"],
        templates: WORKOUT_TEMPLATES,
        recordLine,
        streakLine: streakDays !== null ? String(streakDays) : null,
        shareText: `${snapshot.title || "Workout"} — logged on Aurax`,
    };
}

export function buildActivitySharePayload(input: {
    activity: Activity;
    /** Overrides the decoded polyline, e.g. the full-resolution live route. */
    segments?: GeoPoint[][];
}): SharePayload {
    const { activity } = input;
    const isRun = activity.type === "run";
    const segments = input.segments ?? getActivityRouteSegments(activity);

    const tempo = isRun
        ? formatPaceFromSeconds(activity.averagePaceSecondsPerKm)
        : activity.averageSpeed > 0
            ? formatSpeedKph(activity.averageSpeed)
            : null;

    const fields: ShareField[] = [
        {
            id: "distance",
            label: "Distance",
            value: formatDistanceKm(activity.distanceMeters),
            unit: "km",
            emphasis: true,
        },
        {
            id: "duration",
            label: "Moving time",
            value: formatDurationCompact(activity.movingSeconds),
        },
    ];

    if (tempo) {
        fields.push({
            id: "tempo",
            label: isRun ? "Avg pace" : "Avg speed",
            value: tempo,
            unit: isRun ? "/km" : "km/h",
        });
    }

    if (activity.calories > 0) {
        fields.push({
            id: "calories",
            label: "Calories",
            value: round(activity.calories).toLocaleString(),
            unit: "kcal",
        });
    }

    // Only offered when the device actually reported altitude.
    if (activity.elevationGainMeters !== null && activity.elevationGainMeters > 0) {
        fields.push({
            id: "elevation",
            label: "Elevation gain",
            value: String(Math.round(activity.elevationGainMeters)),
            unit: "m",
        });
    }

    if (activity.maxSpeed > 0) {
        fields.push({
            id: "max_speed",
            label: "Max speed",
            value: formatSpeedKph(activity.maxSpeed),
            unit: "km/h",
        });
    }

    fields.push({
        id: "activity_type",
        label: "Activity",
        value: isRun ? "Run" : "Ride",
    });

    // The route drawing itself has no labels or coordinates on it, but the
    // start coordinate is a literal address. It is offered, never assumed.
    if (activity.startCoordinate) {
        fields.push({
            id: "start_location",
            label: "Start coordinates",
            value: `${activity.startCoordinate.latitude.toFixed(3)}, ${activity.startCoordinate.longitude.toFixed(3)}`,
            sensitive: true,
        });
    }

    return {
        kind: "activity",
        title: activity.title || (isRun ? "Run" : "Ride"),
        subtitle: formatDate(activity.startedAt),
        fields,
        defaultFieldIds: ["distance", "duration", "tempo", "calories"],
        templates: ACTIVITY_TEMPLATES,
        routeSegments: segments,
        shareText: `${formatDistanceKm(activity.distanceMeters)} km ${isRun ? "run" : "ride"} on Aurax`,
    };
}

function formatCompactNumber(value: number): string {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    }
    return String(Math.round(value));
}
