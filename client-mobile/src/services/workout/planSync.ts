import {
    createWorkoutExercise,
    createWorkoutSet,
    createWorkoutSplit,
    deleteWorkoutExercise,
    deleteWorkoutSet,
    deleteWorkoutSplit,
    toServerSplitDescription,
    toServerSplitTitle,
    updateWorkoutExercise,
    updateWorkoutSet,
    updateWorkoutSplit,
} from "../../api/workout";
import {
    applyServerId,
    deletePlanEdit,
    getDuePlanEdits,
    isLocalPlanId,
    recordPlanEditAttempt,
    type WorkoutPlanEditRow,
} from "../../db/workoutPlanEdits";
import { classifyUploadFailure } from "../sync/uploadFailure";
import { getNextAttemptAt } from "./syncBackoff";

/**
 * Replays the plan edits made on the device against the server.
 *
 * Strictly in the order they were made, and stopping at the first one that will
 * not go through. The order is not a preference: an exercise added to a split
 * created a moment earlier is described entirely by a device id until the
 * split's own create comes back with a real one, so running the queue out of
 * order would post an exercise into a split the server has never heard of.
 *
 * Nothing here is shown to the user. A plan edit is finished, from their point
 * of view, the moment the local row is written -- this is bookkeeping that
 * happens afterwards, and a run that fails leaves the queue exactly as it found
 * it for the next trigger to pick up.
 */

export type PlanSyncOutcome = {
    /** Edits the server accepted in this run. */
    pushedCount: number;
    /** Edits still queued, either failed or waiting behind one that did. */
    remainingCount: number;
    /** Set when the run stopped on something that will not resolve by itself. */
    stoppedOnAuth: boolean;
};

type EditPayload = Record<string, unknown>;

const readPayload = (row: WorkoutPlanEditRow): EditPayload => {
    try {
        return JSON.parse(row.payloadJson) as EditPayload;
    } catch {
        return {};
    }
};

const asString = (value: unknown) => (typeof value === "string" ? value : "");
const asNumber = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : undefined;

/**
 * Whether this edit can be sent at all.
 *
 * A device id still sitting in `targetId` or `parentId` by the time the edit
 * comes round means the create it depended on never reached the server -- it
 * was rejected and dropped. Sending this would be a write against a row that
 * does not exist, so the edit goes with it. The next downward sync replaces the
 * local plan with the server's, which is what puts the two back in agreement.
 */
const hasUnresolvedReference = (row: WorkoutPlanEditRow) =>
    isLocalPlanId(row.targetId) || isLocalPlanId(row.parentId);

async function pushEdit(
    token: string,
    userId: string,
    row: WorkoutPlanEditRow
): Promise<void> {
    const payload = readPayload(row);
    const targetId = row.targetId ?? "";
    const parentId = row.parentId ?? "";

    switch (row.kind) {
        case "create_split": {
            // Fitted to the server's limits rather than sent as typed: a split
            // created before the inputs enforced them (a one-letter name) would
            // otherwise be rejected, discarded, and wiped off the device by the
            // next downward sync -- taking the user's plan with it.
            const response = await createWorkoutSplit(token, {
                title: toServerSplitTitle(asString(payload.title)),
                description: toServerSplitDescription(asString(payload.description)),
            });
            const serverId = response.split?.id ?? response.splitId;
            if (serverId && row.localId) {
                await applyServerId(userId, row.localId, serverId);
            }
            return;
        }

        case "update_split":
            // Only the fields the edit carries are sent, so the server fills the
            // rest from the row it already holds rather than from this payload.
            await updateWorkoutSplit(token, targetId, {
                ...(payload.title !== undefined ? { title: asString(payload.title) } : {}),
                ...(payload.description !== undefined
                    ? { description: asString(payload.description) }
                    : {}),
            });
            return;

        case "delete_split":
            await deleteWorkoutSplit(token, targetId);
            return;

        case "create_exercise": {
            const response = await createWorkoutExercise(token, parentId, {
                exerciseCatalogId:
                    typeof payload.exerciseCatalogId === "string"
                        ? payload.exerciseCatalogId
                        : null,
                title: asString(payload.title),
                targetMuscle: asString(payload.targetMuscle),
                orderIndex: asNumber(payload.orderIndex) ?? 0,
            });
            const serverId = response.exercise?.id ?? response.exerciseId;
            if (serverId && row.localId) {
                await applyServerId(userId, row.localId, serverId);
            }
            return;
        }

        case "update_exercise":
            await updateWorkoutExercise(token, targetId, {
                ...(payload.title !== undefined ? { title: asString(payload.title) } : {}),
                ...(payload.targetMuscle !== undefined
                    ? { targetMuscle: asString(payload.targetMuscle) }
                    : {}),
                ...(payload.orderIndex !== undefined
                    ? { orderIndex: asNumber(payload.orderIndex) ?? 0 }
                    : {}),
                ...(payload.exerciseCatalogId !== undefined
                    ? {
                        exerciseCatalogId:
                            typeof payload.exerciseCatalogId === "string"
                                ? payload.exerciseCatalogId
                                : null,
                    }
                    : {}),
            });
            return;

        case "delete_exercise":
            await deleteWorkoutExercise(token, targetId);
            return;

        case "create_set": {
            const response = await createWorkoutSet(token, parentId, {
                setNumber: asNumber(payload.setNumber) ?? 1,
                reps: asNumber(payload.reps) ?? 0,
                weight: asNumber(payload.weight) ?? 0,
                distanceKm: asNumber(payload.distanceKm) ?? 0,
                durationMinutes: asNumber(payload.durationMinutes) ?? 0,
            });
            const serverId = response.set?.id;
            if (serverId && row.localId) {
                await applyServerId(userId, row.localId, serverId);
            }
            return;
        }

        case "update_set":
            await updateWorkoutSet(token, targetId, {
                ...(payload.setNumber !== undefined
                    ? { setNumber: asNumber(payload.setNumber) ?? 1 }
                    : {}),
                ...(payload.reps !== undefined ? { reps: asNumber(payload.reps) ?? 0 } : {}),
                ...(payload.weight !== undefined
                    ? { weight: asNumber(payload.weight) ?? 0 }
                    : {}),
                ...(payload.distanceKm !== undefined
                    ? { distanceKm: asNumber(payload.distanceKm) ?? 0 }
                    : {}),
                ...(payload.durationMinutes !== undefined
                    ? { durationMinutes: asNumber(payload.durationMinutes) ?? 0 }
                    : {}),
            });
            return;

        case "delete_set":
            await deleteWorkoutSet(token, targetId);
            return;

        default:
            return;
    }
}

export async function pushWorkoutPlanEdits(
    token: string,
    userId: string
): Promise<PlanSyncOutcome> {
    const edits = await getDuePlanEdits(userId);
    let pushedCount = 0;
    let stoppedOnAuth = false;
    let stoppedAt = edits.length;

    for (const [index, row] of edits.entries()) {
        if (hasUnresolvedReference(row)) {
            console.warn(
                `Dropping plan edit ${row.seq}: the row it changes was never created on the server.`
            );
            await deletePlanEdit(row.seq);
            continue;
        }

        try {
            await pushEdit(token, userId, row);
            await deletePlanEdit(row.seq);
            pushedCount += 1;
        } catch (error) {
            const failure = classifyUploadFailure(error);

            // A rejected edit is dropped rather than retried forever: it would
            // block every edit queued behind it, and the next downward sync
            // restores agreement by replacing the local plan with the server's.
            if (failure === "discard") {
                console.error(`Discarding rejected plan edit ${row.seq}:`, error);
                await deletePlanEdit(row.seq);
                continue;
            }

            await recordPlanEditAttempt(
                row.seq,
                getNextAttemptAt(row.attemptCount + 1, new Date()).toISOString(),
                error
            );
            stoppedOnAuth = failure === "auth";
            stoppedAt = index;
            break;
        }
    }

    return {
        pushedCount,
        remainingCount: Math.max(edits.length - stoppedAt, 0),
        stoppedOnAuth,
    };
}
