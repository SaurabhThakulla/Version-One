declare module "*.css";

export type MainTabKey =
    | "Home"
    | "Category"
    | "Posts"
    | "Profile"
    | "Shop";

export type RootStackParamList = {
    PreSignup: undefined;
    Login: undefined;
    Signup: undefined;
    WorkoutScreen: undefined;
    WorkoutBreakdownScreen: undefined;
    StepCounterScreen: undefined;
    HydrationScreen: undefined;
    DiaryScreen: undefined;
    Tasks: {
        categoryId: string;
    };
    WorkoutLogScreen: {
        splitId: string;
        splitTitle: string;
    };
    Main:
    | {
        initialTab?: MainTabKey;
    }
    | undefined;
};
