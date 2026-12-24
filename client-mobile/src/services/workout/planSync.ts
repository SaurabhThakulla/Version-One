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
    applyServerIds,
    claimNextPlanEdit,
    countPendingPlanEdits,
    deletePlanEdit,
    enqueueServerSetRemoval,
    isLocalPlanId,
    recordPlanEditAttempt,
    recordServerId,
    toServerPlanId,
    type WorkoutPlanEditRow,
} from "../../db/workoutPlanEdits";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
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
    /** Set when plan rows took on their server ids, so cached plans are out of date. */
    idsChanged: boolean;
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
 * A device id that is still not resolved by the time the edit comes round means
 * the create it depended on never reached the server -- it was rejected and
 * dropped. Sending this would be a write against a row that does not exist, so
 * the edit goes with it. The next downward sync replaces the local plan with the
 * server's, which is what puts the two back in agreement.
 *
 * A create's own target is always a device id -- that is the row it is about to
 * make -- so for those only the parent counts.
 */
const isCreate = (row: WorkoutPlanEditRow) => row.kind.startsWith("create_");
const hasUnresolvedReference = (row: WorkoutPlanEditRow) =>
    (!isCreate(row) && isLocalPlanId(row.targetId)) || isLocalPlanId(row.parentId);

/** A running workout, or one that may be: the draft is read from disk on launch. */
const isWorkoutRunning = (userId: string) => {
    const { draft, hydratedUserId } = useActiveWorkoutDraftStore.getState();
    return hydratedUserId !== userId || draft?.userId === userId;
};

async function pushEdit(
    token: string,
    userId: string,
    row: WorkoutPlanEditRow
): Promise<void> {
    const payload = readPayload(row);
    const targetId = row.targetId ?? "";
    const parentId = row.parentId ?? "";
    // The device id never changes between attempts, so a create whose answer was
    // lost gets back the row it already made instead of making another.
    const clientMutationId = row.localId ?? undefined;

    switch (row.kind) {
        case "create_split": {
            // Fitted to the server's limits rather than sent as typed: a split
            // created before the inputs enforced them (a one-letter name) would
            // otherwise be rejected, discarded, and wiped off the device by the
            // next downward sync -- taking the user's plan with it.
            const response = await createWorkoutSplit(token, {
                clientMutationId,
                title: toServerSplitTitle(asString(payload.title)),
                description: toServerSplitDescription(asString(payload.description)),
            });
            const serverId = response.split?.id ?? response.splitId;
            if (serverId && row.localId) {
                await recordServerId(userId, row.localId, serverId);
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
                clientMutationId,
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
                await recordServerId(userId, row.localId, serverId);
            }
            // Blank ones only: on a repeat, the sets may have been filled in elsewhere.
            for (const set of response.exercise?.sets ?? []) {
                if (!set.reps && !set.weight && !set.distanceKm && !set.durationMinutes) {
                    await enqueueServerSetRemoval(userId, set.id);
                }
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
                clientMutationId,
                setNumber: asNumber(payload.setNumber) ?? 1,
                reps: asNumber(payload.reps) ?? 0,
                weight: asNumber(payload.weight) ?? 0,
                distanceKm: asNumber(payload.distanceKm) ?? 0,
                durationMinutes: asNumber(payload.durationMinutes) ?? 0,
            });
            const serverId = response.set?.id;
            if (serverId && row.localId) {
                await recordServerId(userId, row.localId, serverId);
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
    let pushedCount = 0;
    let stoppedOnAuth = false;

    // One at a time from the queue rather than from a list read up front, so
    // each edit sees the ids the ones before it were given and the latest values.
    for (;;) {
        const queued = await claimNextPlanEdit(userId);
        if (!queued) {
            break;
        }

        const row = {
            ...queued,
            targetId: queued.targetId && (await toServerPlanId(userId, queued.targetId)),
            parentId: queued.parentId && (await toServerPlanId(userId, queued.parentId)),
        };

        // Created already, but the app closed before the edit was cleared.
        if (isCreate(row) && row.localId && !isLocalPlanId(await toServerPlanId(userId, row.localId))) {
            await deletePlanEdit(row.seq);
            continue;
        }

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
                getNextAttemptAt(row.attemptCount, new Date()).toISOString(),
                error
            );
            stoppedOnAuth = failure === "auth";
            break;
        }
    }

    const idsChanged = await applyServerIds(userId, () => isWorkoutRunning(userId));

    return {
        pushedCount,
        remainingCount: await countPendingPlanEdits(userId),
        stoppedOnAuth,
        idsChanged,
    };
}
