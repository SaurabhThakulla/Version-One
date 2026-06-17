declare module "*.css";

import { FoodDiaryMeal } from "../api/foodDiary";

export type MainTabKey =
    | "Home"
    | "Category"
    | "Posts"
    | "Profile"
    | "Shop";

export type RootStackParamList = {
    AuthLanding: undefined;
    PreSignup: undefined;
    Login: undefined;
    Signup: undefined;
    SignupOtp: { email: string; username: string; password: string };
    SignupDetails: { email: string };
    WorkoutScreen: undefined;
    WorkoutBreakdownScreen: undefined;
    StepCounterScreen: undefined;
    HydrationScreen: undefined;
    DiaryScreen: undefined;
    SelectMealScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
        initialTab?: "all" | "meals" | "recipes" | "foods";
    };
    CreateFoodScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
    };
    CreateRecipeScreen: {
        mealType: FoodDiaryMeal["mealType"];
        diaryDate: string;
    };
    Tasks: {
        categoryId: string;
    };
    UserProfile: {
        userId: string;
        username?: string;
    };
    WorkoutLogScreen: {
        splitId: string;
        splitTitle: string;
        mode?: "active" | "view";
    };
    WorkoutExerciseSelectScreen: {
        splitId: string;
        splitTitle: string;
    };
    Main:
    | {
        initialTab?: MainTabKey;
    }
    | undefined;
};
