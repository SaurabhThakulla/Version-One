import { useQuery } from "@tanstack/react-query";

import { getHydration } from "../../api/hydration";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useHydrationQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.hydration,
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getHydration(token);
        },
    });
}
