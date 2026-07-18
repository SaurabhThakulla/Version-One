import { useQuery } from "@tanstack/react-query";

import { getLeaderboard } from "../../api/leaderboard";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useLeaderboardQuery() {
    const token = useAuthStore((state) => state.accessToken);
    const isHydrated = useAuthStore((state) => state.isHydrated);

    return useQuery({
        queryKey: queryKeys.leaderboard,
        enabled: Boolean(isHydrated && token),
        staleTime: 60_000,
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getLeaderboard(token);
        },
    });
}

