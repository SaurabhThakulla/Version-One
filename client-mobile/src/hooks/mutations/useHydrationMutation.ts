import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    HydrationAction,
    HydrationResponse,
    setHydrationGoal,
    updateHydration,
} from "../../api/hydration";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { queryKeys } from "../queries/queryKeys";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

export function useUpdateHydrationMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (action: HydrationAction) {
            return updateHydration(requireToken(token), action, getLocalDateKey());
        },
        onSuccess: function (response: HydrationResponse) {
            queryClient.setQueryData(
                [...queryKeys.hydration, response.hydration.entryDate],
                response
            );
            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.hydration });
        },
    });
}

export function useSetHydrationGoalMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (goalMl: number) {
            return setHydrationGoal(requireToken(token), goalMl, getLocalDateKey());
        },
        onSuccess: function (response: HydrationResponse) {
            queryClient.setQueryData(
                [...queryKeys.hydration, response.hydration.entryDate],
                response
            );
            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.hydration });
        },
    });
}
