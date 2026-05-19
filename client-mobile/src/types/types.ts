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
    Main:
    | {
        initialTab?: MainTabKey;
    }
    | undefined;
};
