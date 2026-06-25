import { useQuery } from "@tanstack/react-query";

import { getProfileFrames, getShop } from "../../api/shop";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useShopQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);
    const isHydrated = useAuthStore((state) => state.isHydrated);

    return useQuery({
        queryKey: queryKeys.shop,
        enabled: Boolean(enabled && isHydrated && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getShop(token);
        },
    });
}

export function useProfileFramesQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);
    const isHydrated = useAuthStore((state) => state.isHydrated);

    return useQuery({
        queryKey: queryKeys.profileFrames,
        enabled: Boolean(enabled && isHydrated && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getProfileFrames(token);
        },
    });
}
