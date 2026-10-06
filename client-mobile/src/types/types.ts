declare module "*.css";

import { FoodDiaryMeal } from "../api/foodDiary";

export type MainTabKey =
    | "Home"
    | "Workout"
    | "Meal"
    | "Profile"
    | "Shop";

export type RankingPeriod = "daily" | "weekly" | "monthly";

/**
 * The three things the Activity hub tracks. Steps stay part of it: the step
 * counter was here first and is still the only metric that accumulates without
 * the user starting anything.
 */
export type ActivityMode = "steps" | "run" | "ride";

export type RootStackParamList = {
    AuthLanding: undefined;
    PreSignup: { adminEntry?: boolean } | undefined;
    Login: undefined;
    Signup: undefined;
    SignupOtp: { email: string; username: string; password: string };
    SignupDetails: { email: string };
    ForgotPassword: undefined;
    ResetOtp: { email: string };
    NewPassword: { resetToken: string; email: string };
    SubscriptionPaywall: undefined;
    SubscriptionAccessLoading: undefined;
    WorkoutBreakdownScreen: {
        completedSessionId?: string;
    } | undefined;
    /**
     * The celebration shown straight after a workout is finished. Takes the
     * session id the finish flow just wrote locally, which may still be a
     * pending offline id rather than a server one.
     */
    WorkoutCompleteScreen: {
        sessionId?: string;
    } | undefined;
    StepCounterScreen: undefined;
    /** Activity hub: steps, runs, rides and their history. */
    ActivityScreen: {
        initialMode?: ActivityMode;
    } | undefined;
    /** Live run/ride recording. */
    ActivityTrackingScreen: {
        type: "run" | "ride";
    };
    /** Celebration shown when a run or ride is finished. */
    ActivityCompleteScreen: {
        activityId: string;
    };
    ActivityDetailScreen: {
        activityId: string;
    };
    ActivityHistoryScreen: undefined;
    DiaryScreen: undefined;
    SelectMealScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
        initialTab?: "all" | "recent" | "recipes" | "foods";
        // Set when arriving from the barcode scanner: seeds the search box and
        // auto-opens the serving selector for the matched food.
        initialQuery?: string;
        autoSelectFoodId?: string;
    };
    BarcodeScannerScreen: {
        // Both optional: launched from a meal context (SelectMealScreen) the meal is
        // known; launched from the Home quick action neither is known, so the scanner
        // asks which meal before opening the camera and defaults the date to today.
        mealType?: FoodDiaryMeal["mealType"];
        diaryDate?: string;
    } | undefined;
    MealScanScreen: {
        // Same optional contract as the barcode scanner: a meal context opens
        // straight into the camera; the Home quick action passes neither, so the
        // screen asks which meal first and defaults the date to today.
        mealType?: FoodDiaryMeal["mealType"];
        diaryDate?: string;
    } | undefined;
    CreateFoodScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
        // Prefilled when the scanned product is not found and the user adds it manually.
        barcode?: string;
    };
    CreateRecipeScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
    };
    SettingsScreen: undefined;
    EditProfileScreen: undefined;
    UserProfile: {
        userId: string;
        username?: string;
    };
    RankingLeaderboard: {
        period: RankingPeriod;
    };
    WorkoutLogScreen: {
        splitId: string;
        splitTitle: string;
        mode?: "active" | "view";
    };
    WorkoutExerciseSelectScreen: {
        splitId?: string;
        splitTitle?: string;
        newRoutine?: boolean;
        replaceExerciseId?: string;
        replaceExerciseTitle?: string;
        replaceOrderIndex?: number;
    };
    Main:
    | {
        initialTab?: MainTabKey;
    }
    | undefined;
};
