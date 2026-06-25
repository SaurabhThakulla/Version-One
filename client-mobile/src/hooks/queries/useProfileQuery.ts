import { useQuery } from "@tanstack/react-query";

import { getProfile } from "../../api/profile";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useProfileQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const isHydrated = useAuthStore(function (state) {
        return state.isHydrated;
    });

    return useQuery({
        queryKey: queryKeys.profile,
        enabled: Boolean(isHydrated && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getProfile(token);
        },
    });
}
