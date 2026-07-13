import type { workoutSessions } from "../db/workout.schema.js";
import type {
    SnapshotExercise,
    WorkoutSnapshot,
} from "../controllers/workout/workout.service.js";

export type SharedWorkoutSnapshot = {
    workoutTitle: string;
    category: string;
    durationMinutes: number;
    caloriesBurned: number;
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
    completedExerciseCount: number;
    finishedAt: string;
    activityDate: string | null;
    exercises: SnapshotExercise[];
    muscleGroups: WorkoutSnapshot["muscleGroups"];
};

export type WorkoutPostSummary = Pick<
    SharedWorkoutSnapshot,
    | "workoutTitle"
    | "durationMinutes"
    | "caloriesBurned"
    | "totalSets"
    | "totalVolume"
    | "totalDistanceKm"
    | "completedExerciseCount"
>;

const round2 = (value: number) => Math.round(value * 100) / 100;

export const buildSharedWorkoutSnapshot = (
    session: typeof workoutSessions.$inferSelect
): SharedWorkoutSnapshot | null => {
    const snapshot = session.snapshot as WorkoutSnapshot | null;
    if (!snapshot || !Array.isArray(snapshot.exercises)) {
        return null;
    }

    const exercises = snapshot.exercises
        .map((exercise) => ({
            ...exercise,
            sets: exercise.sets.filter((set) => set.completed),
        }))
        .filter((exercise) => exercise.sets.length > 0);

    if (exercises.length === 0) {
        return null;
    }

    const completedSets = exercises.flatMap((exercise) => exercise.sets);
    const totalReps = completedSets.reduce((sum, set) => sum + set.reps, 0);
    const totalVolume = completedSets.reduce(
        (sum, set) => sum + set.reps * set.weight,
        0
    );
    const totalDistanceKm = completedSets.reduce((sum, set) => sum + set.distanceKm, 0);
    const totalCardioMinutes = completedSets.reduce(
        (sum, set) => sum + set.durationMinutes,
        0
    );

    return {
        workoutTitle: snapshot.title || "Workout Session",
        category: snapshot.category || "Workout",
        durationMinutes: Math.max(0, session.durationMinutes),
        caloriesBurned: Math.max(0, Number(session.caloriesBurned) || 0),
        totalSets: completedSets.length,
        totalReps,
        totalVolume: round2(totalVolume),
        totalDistanceKm: round2(totalDistanceKm),
        totalCardioMinutes,
        completedExerciseCount: exercises.length,
        finishedAt: (session.finishedAt ?? session.startedAt).toISOString(),
        activityDate: session.activityDate,
        exercises,
        muscleGroups: snapshot.muscleGroups.filter((muscle) => muscle.sets > 0),
    };
};

export const getWorkoutPostSummary = (
    value: unknown
): WorkoutPostSummary | null => {
    const snapshot = value as SharedWorkoutSnapshot | null;
    if (
        !snapshot
        || typeof snapshot.workoutTitle !== "string"
        || typeof snapshot.caloriesBurned !== "number"
        || typeof snapshot.totalVolume !== "number"
        || typeof snapshot.completedExerciseCount !== "number"
    ) {
        return null;
    }

    return {
        workoutTitle: snapshot.workoutTitle,
        durationMinutes: snapshot.durationMinutes,
        caloriesBurned: snapshot.caloriesBurned,
        totalSets: snapshot.totalSets,
        totalVolume: snapshot.totalVolume,
        totalDistanceKm: snapshot.totalDistanceKm,
        completedExerciseCount: snapshot.completedExerciseCount,
    };
};

export const getWorkoutPostCaption = (caption: string | undefined, workoutTitle: string) => {
    const trimmedCaption = caption?.trim() ?? "";
    return trimmedCaption || `Completed ${workoutTitle}.`;
};
