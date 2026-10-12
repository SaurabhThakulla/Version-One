import AsyncStorage from "@react-native-async-storage/async-storage";

export type LocalOnboardingPlan = {
    measurementSystem?: "metric" | "us";
    calorieGoal: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
    goal: string;
    activity: string;
    generatedAt: string;
};

const KEY = "aurafix_local_onboarding_plan";

export async function saveLocalOnboardingPlan(plan: LocalOnboardingPlan) {
    await AsyncStorage.setItem(KEY, JSON.stringify(plan));
}

export async function getLocalOnboardingPlan() {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;

    try {
        return JSON.parse(raw) as LocalOnboardingPlan;
    } catch {
        await AsyncStorage.removeItem(KEY);
        return null;
    }
}
