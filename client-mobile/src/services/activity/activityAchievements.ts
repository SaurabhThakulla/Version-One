import type { Activity, ActivityAchievement } from "../../api/activity";

/**
 * Achievements for a just-finished activity, judged against local history.
 *
 * The server computes the same set when the upload lands, but an activity is
 * saved local-first: the completion screen appears immediately, often before
 * there is any network. Rather than show nothing, or wait, the same comparisons
 * are made here against what the device already knows.
 *
 * The rules are deliberately identical to `resolveAchievements` on the server
 * (`server/src/controllers/activity/activity.service.ts`). Both compare against
 * activities that came strictly *before* this one, so an achievement is only
 * ever claimed when it is literally true -- no thresholds, no participation
 * awards.
 */

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

function startOfWeek(date: Date): Date {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    // Monday-first, matching every other weekly window in the app.
    const weekday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - weekday);
    return start;
}

export function resolveLocalAchievements(
    activity: Activity,
    history: readonly Activity[]
): ActivityAchievement[] {
    const typeLabel = activity.type === "run" ? "Run" : "Ride";
    const startedAt = Date.parse(activity.startedAt);

    const earlier = history.filter(
        (candidate) =>
            candidate.id !== activity.id &&
            Date.parse(candidate.startedAt) < startedAt
    );
    const sameType = earlier.filter(
        (candidate) => candidate.type === activity.type
    );

    const achievements: ActivityAchievement[] = [];

    if (sameType.length === 0) {
        achievements.push({
            key: activity.type === "run" ? "first_run" : "first_ride",
            label: `First ${typeLabel}`,
            description: `Your first recorded ${activity.type} on Aurax.`,
        });
    }

    const longestBefore = sameType.reduce(
        (longest, candidate) => Math.max(longest, candidate.distanceMeters),
        0
    );
    if (activity.distanceMeters > 0 && activity.distanceMeters > longestBefore) {
        achievements.push({
            key: activity.type === "run" ? "longest_run" : "longest_ride",
            label: `Longest ${typeLabel}`,
            description: `${(activity.distanceMeters / 1000).toFixed(2)} km, further than any ${activity.type} before it.`,
        });
    }

    const fastestBefore = sameType.reduce(
        (fastest, candidate) => Math.max(fastest, candidate.averageSpeed),
        0
    );
    if (activity.averageSpeed > 0 && activity.averageSpeed > fastestBefore) {
        achievements.push({
            key: activity.type === "run" ? "fastest_pace" : "highest_speed",
            label: activity.type === "run" ? "Fastest Pace" : "Highest Average Speed",
            description:
                activity.type === "run"
                    ? "Your quickest average pace over a full run."
                    : "Your quickest average speed over a full ride.",
        });
    }

    // Weekly distance record counts runs and rides together: a training week is
    // a training week, not a per-discipline one.
    const weekStart = startOfWeek(new Date(startedAt)).getTime();
    const thisWeekTotal =
        activity.distanceMeters +
        earlier
            .filter((candidate) => Date.parse(candidate.startedAt) >= weekStart)
            .reduce((sum, candidate) => sum + candidate.distanceMeters, 0);

    const totalsByWeek = new Map<number, number>();
    for (const candidate of earlier) {
        const candidateWeek = startOfWeek(
            new Date(candidate.startedAt)
        ).getTime();
        if (candidateWeek >= weekStart) {
            continue;
        }
        totalsByWeek.set(
            candidateWeek,
            (totalsByWeek.get(candidateWeek) ?? 0) + candidate.distanceMeters
        );
    }

    const bestPreviousWeek = Math.max(0, ...totalsByWeek.values());

    if (thisWeekTotal > 0 && bestPreviousWeek > 0 && thisWeekTotal > bestPreviousWeek) {
        achievements.push({
            key: "weekly_distance_record",
            label: "Weekly Distance Record",
            description: `${(thisWeekTotal / 1000).toFixed(1)} km this week, your best week yet.`,
        });
    }

    return achievements;
}

/** Whether two activities fall in the same Monday-start week. */
export function isSameWeek(left: string, right: string): boolean {
    return (
        Math.abs(
            startOfWeek(new Date(left)).getTime() -
                startOfWeek(new Date(right)).getTime()
        ) < MS_PER_WEEK / 2
    );
}
