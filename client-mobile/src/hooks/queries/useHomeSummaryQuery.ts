import { useQuery } from "@tanstack/react-query";

import { getHomeSummary } from "../../api/home";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useHomeSummaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.home.summary(date),
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getHomeSummary(token, date);
        },
    });
}
