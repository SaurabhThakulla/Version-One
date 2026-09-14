import type {
    CompletedWorkoutExercise,
    CompletedWorkoutSession,
} from "../api/workout";

/**
 * Shared workout statistics.
 *
 * The streak rule and the personal-record rule were previously computed inside
 * the breakdown screen. The completion screen has to agree with it exactly --
 * two different answers to "what is my streak" one tap apart is worse than
 * either answer alone -- so both now read from here.
 */

const WORKOUT_FREE_DAYS_PER_WEEK = 2;
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const getWorkoutCompletedAt = (session: CompletedWorkoutSession) =>
    new Date(session.finishedAt ?? session.startedAt);

const getStartOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getDayNumber = (date: Date) =>
    Math.floor(getStartOfDay(date).getTime() / MS_PER_DAY);

export type WorkoutStreakStatus = {
    streak: number;
    restDaysRemaining: number;
};

/**
 * Workout streaks are daily, but up to two rest days preserve each 7-day
 * streak window.
 */
export function calculateStreakStatus(
    sessions: readonly CompletedWorkoutSession[]
): WorkoutStreakStatus {
    const workoutDays = Array.from(
        new Set(sessions.map((session) => getDayNumber(getWorkoutCompletedAt(session))))
    ).sort((left, right) => right - left);

    const latestWorkoutDay = workoutDays[0];

    if (latestWorkoutDay === undefined) {
        return { streak: 0, restDaysRemaining: 0 };
    }

    const today = getDayNumber(new Date());
    const restDaysUsedSinceLatestWorkout = Math.max(0, today - latestWorkoutDay);

    if (restDaysUsedSinceLatestWorkout > WORKOUT_FREE_DAYS_PER_WEEK) {
        return { streak: 0, restDaysRemaining: 0 };
    }

    const workoutDaySet = new Set(workoutDays);
    const earliestWorkoutDay = workoutDays[workoutDays.length - 1] as number;
    let streakDays = 0;
    let daysInWindow = 0;
    let freeDaysUsed = 0;

    for (let day = latestWorkoutDay; day >= earliestWorkoutDay; day -= 1) {
        if (!workoutDaySet.has(day)) {
            freeDaysUsed += 1;

            if (freeDaysUsed > WORKOUT_FREE_DAYS_PER_WEEK) {
                break;
            }
        }

        streakDays += 1;
        daysInWindow += 1;

        if (daysInWindow === DAYS_PER_WEEK) {
            daysInWindow = 0;
            freeDaysUsed = 0;
        }
    }

    return {
        streak: streakDays,
        restDaysRemaining: Math.max(
            0,
            WORKOUT_FREE_DAYS_PER_WEEK - restDaysUsedSinceLatestWorkout
        ),
    };
}

export type PersonalRecord = {
    exerciseTitle: string;
    weight: number;
    reps: number;
    /** The weight this beat, or null when the exercise had never been logged. */
    previousBest: number | null;
};

const getBestSet = (exercise: CompletedWorkoutExercise) =>
    exercise.sets
        .filter((set) => set.completed && set.weight > 0)
        .reduce<{ weight: number; reps: number } | null>((best, set) => {
            if (!best || set.weight > best.weight) {
                return { weight: set.weight, reps: set.reps };
            }
            // Same weight for more reps is the better set of the two.
            if (set.weight === best.weight && set.reps > best.reps) {
                return { weight: set.weight, reps: set.reps };
            }
            return best;
        }, null);

/**
 * Personal records set in `session`, judged against `history`.
 *
 * A record means a heavier top set for that exercise than the user has ever
 * logged before. An exercise performed for the first time counts, because a
 * first entry genuinely is the best so far -- but `previousBest` is null, so
 * the UI can word it as a first rather than as beating something.
 *
 * Bodyweight work is excluded: every set of it would "tie" at zero kilograms
 * and the screen would fill with records nobody earned.
 */
export function findSessionPersonalRecords(
    session: CompletedWorkoutSession,
    history: readonly CompletedWorkoutSession[]
): PersonalRecord[] {
    const exercises = session.snapshot?.exercises ?? [];
    if (exercises.length === 0) {
        return [];
    }

    const bestByExercise = new Map<string, number>();

    for (const past of history) {
        if (past.id === session.id) {
            continue;
        }
        // Only sessions that came before this one can be beaten by it.
        if (getWorkoutCompletedAt(past) >= getWorkoutCompletedAt(session)) {
            continue;
        }

        for (const exercise of past.snapshot?.exercises ?? []) {
            const best = getBestSet(exercise);
            if (!best) continue;

            const current = bestByExercise.get(exercise.title) ?? 0;
            bestByExercise.set(exercise.title, Math.max(current, best.weight));
        }
    }

    const records: PersonalRecord[] = [];

    for (const exercise of exercises) {
        const best = getBestSet(exercise);
        if (!best) continue;

        const previousBest = bestByExercise.get(exercise.title);

        if (previousBest === undefined || best.weight > previousBest) {
            records.push({
                exerciseTitle: exercise.title,
                weight: best.weight,
                reps: best.reps,
                previousBest: previousBest ?? null,
            });
        }
    }

    return records.sort((left, right) => right.weight - left.weight);
}

/** The session's heaviest set, formatted for a share card or a headline. */
export function getBestSetLine(
    session: CompletedWorkoutSession
): string | null {
    const exercises = session.snapshot?.exercises ?? [];
    let best: { title: string; weight: number; reps: number } | null = null;

    for (const exercise of exercises) {
        const exerciseBest = getBestSet(exercise);
        if (!exerciseBest) continue;

        if (!best || exerciseBest.weight > best.weight) {
            best = {
                title: exercise.title,
                weight: exerciseBest.weight,
                reps: exerciseBest.reps,
            };
        }
    }

    return best ? `${best.title} · ${best.weight} kg × ${best.reps}` : null;
}

export function formatRecordLine(record: PersonalRecord): string {
    return `${record.exerciseTitle} · ${record.weight} kg × ${record.reps}`;
}
