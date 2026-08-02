declare module "*.css";

import { FoodDiaryMeal } from "../api/foodDiary";

export type MainTabKey =
    | "Home"
    | "Tasks"
    | "Posts"
    | "Profile"
    | "Shop";

export type RankingPeriod = "daily" | "weekly" | "monthly";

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
    WorkoutScreen: undefined;
    WorkoutBreakdownScreen: {
        completedSessionId?: string;
        promptShare?: boolean;
    } | undefined;
    StepCounterScreen: undefined;
    HydrationScreen: undefined;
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
        // asks for the meal after a successful scan and defaults the date to today.
        mealType?: FoodDiaryMeal["mealType"];
        diaryDate?: string;
    } | undefined;
    MealScanScreen: {
        // Same optional contract as the barcode scanner: a meal context skips the
        // meal picker after a scan; the Home quick action passes neither, so the
        // screen asks which meal and defaults the date to today.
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
    Tasks: undefined;
    SettingsScreen: undefined;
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
        splitId: string;
        splitTitle: string;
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
