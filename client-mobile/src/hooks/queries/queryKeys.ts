export const queryKeys = {
    home: {
        all: ["home"] as const,
        summary: function (date?: string | null) {
            return ["home", "summary", date ?? "today"] as const;
        },
    },
    hydration: {
        all: ["hydration"] as const,
        byDate: function (date?: string | null) {
            return ["hydration", date ?? "today"] as const;
        },
        loggedDatesMonth: function (monthKey?: string | null) {
            return ["hydration", "logged-dates", monthKey ?? "current"] as const;
        },
    },
    profile: ["profile", "detail-timeframes-v3"] as const,
    leaderboard: ["leaderboard", "v1"] as const,
    posts: ["posts"] as const,
    postsFeed: function (feed: "all" | "following") {
        return ["posts", "feed", feed] as const;
    },
    postComments: function (postId: string) {
        return ["posts", postId, "comments"] as const;
    },
    shop: ["shop", "hardened-v4"] as const,
    profileFrames: ["shop", "profile-frames"] as const,
    tasks: {
        all: ["tasks"] as const,
        byDate: function (date?: string | null) {
            return ["tasks", "date", date ?? "today"] as const;
        },
        loggedDatesMonth: function (monthKey?: string | null) {
            return ["tasks", "logged-dates", monthKey ?? "current"] as const;
        },
        summary: ["tasks", "summary"] as const,
    },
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
