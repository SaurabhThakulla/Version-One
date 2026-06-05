import { useQuery } from "@tanstack/react-query";

import { getShop } from "../../api/shop";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useShopQuery() {
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);

    return useQuery({
        queryKey: queryKeys.shop,
        enabled: Boolean(isHydrated && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getShop(token);
        },
    });
}
