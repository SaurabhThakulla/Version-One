import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { claimChallenge, getChallenges } from "../../api/challenges";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useChallengesQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.challenges.byDate(date),
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getChallenges();
        },
    });
}

export function useClaimChallengeMutation(date?: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (challengeId: string) => claimChallenge(challengeId),
        onSuccess: (result) => {
            // Swap in the claimed challenge rather than refetching, so the
            // button settles immediately after the tap.
            queryClient.setQueryData(
                queryKeys.challenges.byDate(date),
                (current: { challenges?: unknown[] } | undefined) => {
                    if (!current?.challenges) return current;
                    return {
                        ...current,
                        challenges: current.challenges.map((challenge) =>
                            (challenge as { id: string }).id === result.challenge.id
                                ? result.challenge
                                : challenge
                        ),
                    };
                }
            );
            // Aura and level changed, so the profile header is now stale.
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
        },
        onSettled: () => {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.challenges.all,
            });
        },
    });
}
