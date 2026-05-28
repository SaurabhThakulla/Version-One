declare module "*.css";

export type MainTabKey =
    | "Home"
    | "Scan"
    | "Category"
    | "Posts"
    | "Profile";

export type RootStackParamList = {
    PreSignup: undefined;
    Login: undefined;
    Signup: undefined;
    WorkoutScreen: undefined;
    WorkoutBreakdownScreen: undefined;
    DiaryScreen: undefined;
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
