import type { WorkoutSet, WorkoutSplit } from "../../api/workout";
import type {
    OfflineWorkoutCompletionPayload,
    OfflineWorkoutPerformedExercise,
    OfflineWorkoutSetUpdate,
} from "../../db/offlineWorkout";

/**
 * Turning a workout in progress into the record of one that happened.
 *
 * Pure, and deliberately so. Finishing a workout is the one moment where losing
 * the user's work is unrecoverable -- the sets exist nowhere but this device --
 * and it now happens from two places: the finish button, and the six-hour
 * auto-finish for a workout someone walked away from. Both must produce
 * identical records, which they cannot if each builds its own.
 *
 * Everything here reads from the active workout draft, so it can run without a
 * screen mounted.
 */

/** What the inline row inputs hold for one set, as typed. */
export type WorkoutSetDraft = {
    reps: string;
    weight: string;
    distanceKm?: string;
    durationMinutes?: string;
};

export type LoggedSetValues = {
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
};

/**
 * How long a workout may run before it finishes itself.
 *
 * Long enough to cover a genuinely long session plus a break, short enough that
 * a workout someone walked away from is recorded on the day they did it rather
 * than lingering until they next open the app. The server closes its own side
 * of a session on the same six-hour rule.
 */
export const AUTO_FINISH_AFTER_MS = 6 * 60 * 60 * 1000;

export function isWorkoutDraftStale(startedAt: string, now: Date) {
    const started = new Date(startedAt);
    if (Number.isNaN(started.getTime())) {
        // An unreadable start cannot be aged. Leaving it alone keeps a broken
        // timestamp from finishing a workout the user is still doing.
        return false;
    }

    return now.getTime() - started.getTime() >= AUTO_FINISH_AFTER_MS;
}

/**
 * What a set was actually logged with.
 *
 * The typed draft wins over the set's stored values, because during a workout
 * nothing typed is written back to the plan -- the draft is the only record of
 * it. An empty or unparseable field falls back to the stored value rather than
 * to zero: a blank weight box means "unchanged", not "lifted nothing".
 */
export function resolveLoggedSet(
    set: WorkoutSet,
    draft: WorkoutSetDraft | undefined
): LoggedSetValues {
    const readNumber = (raw: string | undefined, fallback: number, round: boolean) => {
        const trimmed = (raw ?? "").trim();

        // Checked before parsing, because `Number("")` is 0 and 0 is finite --
        // so a blank box used to read as "lifted nothing" rather than as
        // "unchanged", and silently rewrote the set to zero.
        if (!trimmed) {
            return fallback;
        }

        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
            return fallback;
        }

        return round ? Math.max(0, Math.round(parsed)) : Math.max(0, parsed);
    };

    if (!draft) {
        return {
            reps: set.reps,
            weight: set.weight,
            distanceKm: set.distanceKm,
            durationMinutes: set.durationMinutes,
        };
    }

    return {
        reps: readNumber(draft.reps, set.reps, true),
        weight: readNumber(draft.weight, set.weight, false),
        distanceKm: readNumber(draft.distanceKm, set.distanceKm, false),
        durationMinutes: readNumber(draft.durationMinutes, set.durationMinutes, true),
    };
}

export type BuildCompletionInput = {
    split: WorkoutSplit;
    checkedSets: Record<string, boolean>;
    setEditDrafts: Record<string, WorkoutSetDraft>;
    sessionId: string | null;
    startedAt: string;
    finishedAt: string;
    localDate: string;
    durationMinutes: number;
};

export type BuiltWorkoutCompletion = {
    payload: OfflineWorkoutCompletionPayload;
    /** The exercises as performed, for the on-device history entry. */
    performedExercises: OfflineWorkoutPerformedExercise[];
    totals: {
        totalSets: number;
        totalReps: number;
        totalVolume: number;
        totalDistanceKm: number;
        totalCardioMinutes: number;
    };
};

/**
 * The queued record of a finished workout.
 *
 * Only ticked sets count. An exercise with nothing ticked is dropped entirely
 * rather than recorded with zero sets, so a workout where three of eight
 * exercises were actually done reads as three.
 */
export function buildWorkoutCompletion(
    input: BuildCompletionInput
): BuiltWorkoutCompletion {
    const { split, checkedSets, setEditDrafts } = input;

    const completedSets: Array<{ set: WorkoutSet; logged: LoggedSetValues }> = [];
    const performedExercises: OfflineWorkoutPerformedExercise[] = [];

    for (const exercise of split.exercises ?? []) {
        const sets = (exercise.sets ?? [])
            .filter((set) => checkedSets[set.id])
            .map((set) => ({ set, logged: resolveLoggedSet(set, setEditDrafts[set.id]) }));

        if (sets.length === 0) {
            continue;
        }

        completedSets.push(...sets);
        performedExercises.push({
            workoutExerciseId: exercise.id,
            exerciseCatalogId: exercise.exerciseCatalogId ?? null,
            nameSnapshot: exercise.title,
            orderIndex: exercise.orderIndex ?? 0,
            sets: sets.map(({ set, logged }) => ({
                setNumber: set.setNumber,
                reps: logged.reps,
                weight: logged.weight,
                distanceKm: logged.distanceKm,
                durationMinutes: logged.durationMinutes,
                isCompleted: true,
            })),
        });
    }

    // Only sets whose logged values differ from the plan need correcting on the
    // server. Sent alongside the performed snapshot for older server builds
    // that still rebuild the workout from the plan.
    const setUpdates: OfflineWorkoutSetUpdate[] = completedSets
        .filter(({ set, logged }) =>
            logged.reps !== set.reps ||
            logged.weight !== set.weight ||
            logged.distanceKm !== set.distanceKm ||
            logged.durationMinutes !== set.durationMinutes
        )
        .map(({ set, logged }) => ({ id: set.id, ...logged }));

    const totals = completedSets.reduce(
        (acc, { logged }) => ({
            totalSets: acc.totalSets + 1,
            totalReps: acc.totalReps + logged.reps,
            totalVolume: acc.totalVolume + logged.reps * logged.weight,
            totalDistanceKm: acc.totalDistanceKm + logged.distanceKm,
            totalCardioMinutes: acc.totalCardioMinutes + logged.durationMinutes,
        }),
        {
            totalSets: 0,
            totalReps: 0,
            totalVolume: 0,
            totalDistanceKm: 0,
            totalCardioMinutes: 0,
        }
    );

    return {
        payload: {
            sessionId: input.sessionId,
            startedAt: input.startedAt,
            finishedAt: input.finishedAt,
            durationMinutes: input.durationMinutes,
            localDate: input.localDate,
            completedSetIds: completedSets.map(({ set }) => set.id),
            setUpdates,
            exercises: performedExercises,
        },
        performedExercises,
        totals,
    };
}

/**
 * Minutes elapsed between two instants, floored at zero.
 *
 * An auto-finished workout is capped rather than reported at its full age: a
 * session left running overnight did not last fourteen hours, and recording
 * that would corrupt every duration average the profile draws.
 */
export function resolveWorkoutDuration(
    startedAt: string,
    finishedAt: string,
    options: { capMs?: number } = {}
) {
    const started = new Date(startedAt).getTime();
    const finished = new Date(finishedAt).getTime();

    if (!Number.isFinite(started) || !Number.isFinite(finished)) {
        return 0;
    }

    const elapsed = Math.max(0, finished - started);
    const capped = options.capMs ? Math.min(elapsed, options.capMs) : elapsed;

    return Math.round(capped / 60000);
}
