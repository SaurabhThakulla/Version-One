import NetInfo from "@react-native-community/netinfo";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { getHydration } from "../../api/hydration";
import { getLocalHydration, saveHydrationMirror } from "../../db/syncQueue";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { useAdEligibility } from "../useAdEligibility";
import { queryKeys } from "./queryKeys";

export function useHydrationQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const { isPremiumUser } = useAdEligibility();
    // Local day key so hydration rolls over at the user's midnight, not UTC's.
    const dateKey = getLocalDateKey();

    const query = useQuery({
        queryKey: [...queryKeys.hydration, dateKey],
        enabled: Boolean(token),
        networkMode: "always",
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return NetInfo.fetch().then(async (state) => {
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;

                if (!isOnline && isPremiumUser && userId) {
                    const localHydration = await getLocalHydration(userId, dateKey);
                    if (localHydration) {
                        return {
                            success: true,
                            message: "Fetched offline hydration",
                            hydration: localHydration,
                        };
                    }
                }

                return getHydration(token, dateKey);
            });
        },
    });

    useEffect(() => {
        if (!isPremiumUser || !userId || !query.data?.hydration) {
            return;
        }

        void saveHydrationMirror(userId, query.data.hydration);
    }, [isPremiumUser, query.data?.hydration, userId]);

    return query;
}
