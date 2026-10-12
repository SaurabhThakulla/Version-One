import type { QuickLogEntry } from "./parseQuickLog";

/**
 * Where a quick-logged line lands in the running workout.
 *
 * Fills the exercise's next unticked sets first, in order, and only asks for
 * new sets once those run out -- so logging "bench 10 10" and later "bench 8"
 * reads as sets one to three, and the plan's sets are used before it grows.
 * Values the line left out (no weight, or "3 sets" with no reps) keep what the
 * set already holds, which is the plan's value unless the user typed over it.
 *
 * Pure: the screen applies the result with its own add-set and tick code.
 */

export type QuickLogSetValues = {
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
};

type PlanSet = {
    id: string;
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
};

type PlanExercise = {
    trackingType: "strength" | "cardio";
    sets: PlanSet[];
};

type PlanDraft = {
    reps: string;
    weight: string;
    distanceKm?: string;
    durationMinutes?: string;
};

export type QuickLogSetPlan = {
    /** Existing sets to fill in and tick. */
    fills: Array<{ setId: string; values: QuickLogSetValues }>;
    /** Sets to add after the existing ones, already ticked. */
    creates: QuickLogSetValues[];
};

export type QuickLogPlanResult =
    | { ok: true; plan: QuickLogSetPlan }
    | { ok: false; reason: "no-sets" | "no-reps" | "no-cardio" };

// Same reading as the finish step: a blank or junk box keeps the stored value.
const readDraft = (raw: string | undefined, fallback: number) => {
    const trimmed = (raw ?? "").trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

function currentValues(set: PlanSet, draft: PlanDraft | undefined): QuickLogSetValues {
    return {
        reps: readDraft(draft?.reps, set.reps),
        weight: readDraft(draft?.weight, set.weight),
        distanceKm: readDraft(draft?.distanceKm, set.distanceKm),
        durationMinutes: readDraft(draft?.durationMinutes, set.durationMinutes),
    };
}

export function planQuickLogSets(
    entry: QuickLogEntry,
    exercise: PlanExercise,
    state: { drafts: Record<string, PlanDraft | undefined>; checked: Record<string, boolean | undefined> }
): QuickLogPlanResult {
    const openSets = [...exercise.sets]
        .sort((left, right) => left.setNumber - right.setNumber)
        .filter((set) => !state.checked[set.id]);
    const lastSet = [...exercise.sets].sort((left, right) => right.setNumber - left.setNumber)[0];
    // What an added set starts from: the most recent values on this exercise.
    let carry: QuickLogSetValues = lastSet
        ? currentValues(lastSet, state.drafts[lastSet.id])
        : { reps: 0, weight: 0, distanceKm: 0, durationMinutes: 0 };

    const fills: QuickLogSetPlan["fills"] = [];
    const creates: QuickLogSetValues[] = [];

    if (exercise.trackingType === "cardio") {
        if (entry.distanceKm === null && entry.durationMinutes === null) {
            return { ok: false, reason: "no-cardio" };
        }

        const target = openSets[0];
        const base = target ? currentValues(target, state.drafts[target.id]) : carry;
        const values: QuickLogSetValues = {
            ...base,
            reps: 0,
            weight: 0,
            distanceKm: entry.distanceKm ?? base.distanceKm,
            durationMinutes: Math.round(entry.durationMinutes ?? base.durationMinutes),
        };

        if (target) {
            fills.push({ setId: target.id, values });
        } else {
            creates.push(values);
        }
        return { ok: true, plan: { fills, creates } };
    }

    if (entry.sets.length === 0) {
        return { ok: false, reason: "no-sets" };
    }

    entry.sets.forEach((logged, index) => {
        const target = openSets[index];
        const base = target ? currentValues(target, state.drafts[target.id]) : carry;
        const values: QuickLogSetValues = {
            reps: logged.reps ?? base.reps,
            weight: logged.weightKg ?? base.weight,
            distanceKm: 0,
            durationMinutes: 0,
        };

        if (target) {
            fills.push({ setId: target.id, values });
        } else {
            creates.push(values);
        }
        carry = values;
    });

    // A ticked set with no reps would be recorded as a set of nothing.
    const all = [...fills.map((fill) => fill.values), ...creates];
    if (all.some((values) => values.reps <= 0)) {
        return { ok: false, reason: "no-reps" };
    }

    return { ok: true, plan: { fills, creates } };
}
