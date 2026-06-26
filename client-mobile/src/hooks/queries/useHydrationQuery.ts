import { useQuery } from "@tanstack/react-query";

import { getHydration } from "../../api/hydration";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { queryKeys } from "./queryKeys";

export function useHydrationQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    // Local day key so hydration rolls over at the user's midnight, not UTC's.
    const dateKey = getLocalDateKey();

    return useQuery({
        queryKey: [...queryKeys.hydration, dateKey],
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getHydration(token, dateKey);
        },
    });
}
