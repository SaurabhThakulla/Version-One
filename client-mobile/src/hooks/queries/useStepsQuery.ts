import { useQuery } from "@tanstack/react-query";

import {
    estimateStepCalories,
    readStoredStepsForDateKey,
} from "../../services/health/stepHistory";
import { queryKeys } from "./queryKeys";

/**
 * Calories burned from the steps cached for a given `YYYY-MM-DD` date. Reads from
 * the same local store the step counter writes to, so the diary stays in sync
 * with what the user sees on the steps screen.
 */
export function useStepCaloriesQuery(dateKey: string) {
    return useQuery({
        queryKey: queryKeys.steps.caloriesByDate(dateKey),
        queryFn: async function () {
            const steps = await readStoredStepsForDateKey(dateKey);
            return estimateStepCalories(steps);
        },
    });
}
