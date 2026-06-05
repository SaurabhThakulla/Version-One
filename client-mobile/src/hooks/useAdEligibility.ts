import { useProfileQuery } from "./queries/useProfileQuery";
import { useAuthStore } from "../store/authStore";

export function useAdEligibility() {
    const user = useAuthStore(function getUser(state) {
        return state.user;
    });
    const profileQuery = useProfileQuery();
    const role = profileQuery.data?.profile.role ?? user?.role;

    return {
        isFreeUser: role === "freemium",
        isPremiumUser: role === "premium" || role === "admin",
        isRoleLoading: !role && profileQuery.isLoading,
    };
}
