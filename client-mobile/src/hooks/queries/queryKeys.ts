export const queryKeys = {
    home: {
        all: ["home"] as const,
        summary: function (date?: string | null) {
            return ["home", "summary", date ?? "today"] as const;
        },
    },
    challenges: {
        all: ["challenges"] as const,
        byDate: function (date?: string | null) {
            return ["challenges", date ?? "today"] as const;
        },
    },
    profile: ["profile", "detail-timeframes-v3"] as const,
    localTutorials: function (userId?: string | null) {
        return ["tutorials", "local", userId ?? "anonymous"] as const;
    },
    offlineQueue: function (userId?: string | null) {
        return ["offline-queue", userId ?? "anonymous"] as const;
    },
    leaderboard: ["leaderboard", "v1"] as const,
    shop: ["shop", "hardened-v4"] as const,
    membershipCatalogue: ["shop", "membership-catalogue"] as const,
    profileFrames: ["shop", "profile-frames"] as const,
    steps: {
        all: ["steps"] as const,
        caloriesByDate: function (
            userId?: string | null,
            date?: string | null
        ) {
            return [
                "steps",
                userId ?? "anonymous",
                "calories",
                date ?? "today",
            ] as const;
        },
    },
    activities: {
        all: ["activities"] as const,
        list: function (type?: "run" | "ride" | null) {
            return ["activities", "list", type ?? "all"] as const;
        },
        detail: function (activityId?: string | null) {
            return ["activities", "detail", activityId ?? "none"] as const;
        },
        summary: ["activities", "summary"] as const,
        startGate: ["activities", "start-gate"] as const,
    },
    workouts: {
        all: ["workouts"] as const,
        splits: ["workouts", "splits"] as const,
        split: function (splitId?: string | null) {
            return ["workouts", "split", splitId ?? "none"] as const;
        },
        sessions: ["workouts", "sessions"] as const,
        history: ["workouts", "history"] as const,
        catalog: ["workouts", "catalog"] as const,
    },
    foodDiary: {
        all: ["food-diary"] as const,
        customMeals: ["food-diary-custom-meals"] as const,
        myFoods: ["food-diary-my-foods"] as const,
        nutritionSummaries: ["nutrition-summary"] as const,
        byDate: function (date?: string | null) {
            return ["food-diary", date ?? "today"] as const;
        },
        loggedDatesMonth: function (monthKey?: string | null) {
            return ["food-diary", "logged-dates", monthKey ?? "current"] as const;
        },
        nutritionSummary: function (date?: string | null) {
            return ["nutrition-summary", date ?? "today"] as const;
        },
        search: function (query?: string | null) {
            return ["food-diary-search", query ?? ""] as const;
        },
    },
};
