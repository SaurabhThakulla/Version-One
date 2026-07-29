import { useQuery } from "@tanstack/react-query";

import {
    estimateStepCalories,
    readStoredStepsForDateKey,
} from "../../services/health/stepHistory";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

/**
 * Calories burned from the steps cached for a given `YYYY-MM-DD` date. Reads from
 * the same local store the step counter writes to, so the diary stays in sync
 * with what the user sees on the steps screen.
 */
export function useStepCaloriesQuery(dateKey: string) {
    const userId = useAuthStore((state) => state.user?.id ?? null);

    return useQuery({
        queryKey: queryKeys.steps.caloriesByDate(userId, dateKey),
        enabled: Boolean(userId),
        queryFn: async function () {
            if (!userId) {
                return 0;
            }

            const steps = await readStoredStepsForDateKey(userId, dateKey);
            return estimateStepCalories(steps);
        },
    });
}
