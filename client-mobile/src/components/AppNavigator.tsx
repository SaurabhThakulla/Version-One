import { createNativeStackNavigator }
    from "@react-navigation/native-stack";
import type { ComponentType } from "react";

import MainShell from "./MainShell";
import ResponsiveScreenLayout from "./ui/ResponsiveScreenLayout";
import AuthLandingScreen from "../screens/PublicScreens/AuthLandingScreen";
import PreSignupScreen from "../screens/PublicScreens/PreSignupScreen";
import LoginScreen from "../screens/PublicScreens/LoginScreen";
import SignupScreen from "../screens/PublicScreens/SignupScreen";
import OtpScreen from "../screens/PublicScreens/OtpScreen";
import SignupDetailsScreen from "../screens/PublicScreens/SignupDetailsScreen";
import ForgotPasswordScreen from "../screens/PublicScreens/ForgotPasswordScreen";
import ResetOtpScreen from "../screens/PublicScreens/ResetOtpScreen";
import NewPasswordScreen from "../screens/PublicScreens/NewPasswordScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import WorkoutBreakdownScreen from "../screens/workout/WorkoutBreakdownScreen";
import WorkoutLogScreen from "../screens/workout/ExerciseScreen";
import AddExerciseScreen from "../screens/workout/AddExerciseScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import SelectMealScreen from "../screens/FoodDiary/SelectMealScreen";
import BarcodeScannerScreen from "../screens/FoodDiary/BarcodeScannerScreen";
import MealScanScreen from "../screens/FoodDiary/MealScanScreen";
import CreateFoodScreen from "../screens/FoodDiary/CreateFoodScreen";
import CreateRecipeScreen from "../screens/FoodDiary/CreateRecipeScreen";
import StepCounterScreen from "../screens/HomeScreen/StepCounterScreen";
import HydrationScreen from "../screens/HomeScreen/HydrationScreen";
import TaskScreen from "../screens/HomeScreen/TaskScreen";
import UserProfileScreen from "../screens/HomeScreen/UserProfileScreen";
import RankingLeaderboardScreen from "../screens/HomeScreen/RankingLeaderboardScreen";
import SettingsScreen from "../screens/HomeScreen/SettingsScreen";
import { RootStackParamList } from "../types/types";
import {
    getFoodEntryStackScreenOptions,
    getFoodStackScreenOptions,
    getOverlayStackScreenOptions,
    getStackScreenOptions,
} from "../styling/navigationTheme";
import { useThemeStore } from "../store/themeStore";

const Stack = createNativeStackNavigator<RootStackParamList>();

const withThemeRefresh = <Props extends object>(
    ScreenComponent: ComponentType<Props>
) => function ThemeAwareScreen(props: Props) {
    useThemeStore((state) => state.scheme);
    return <ScreenComponent {...props} />;
};

const ThemeAwareMainShell = withThemeRefresh(MainShell);
const ThemeAwareAuthLandingScreen = withThemeRefresh(AuthLandingScreen);
const ThemeAwarePreSignupScreen = withThemeRefresh(PreSignupScreen);
const ThemeAwareLoginScreen = withThemeRefresh(LoginScreen);
const ThemeAwareSignupScreen = withThemeRefresh(SignupScreen);
const ThemeAwareOtpScreen = withThemeRefresh(OtpScreen);
const ThemeAwareSignupDetailsScreen = withThemeRefresh(SignupDetailsScreen);
const ThemeAwareWorkoutScreen = withThemeRefresh(WorkoutScreen);
const ThemeAwareWorkoutBreakdownScreen = withThemeRefresh(WorkoutBreakdownScreen);
const ThemeAwareWorkoutLogScreen = withThemeRefresh(WorkoutLogScreen);
const ThemeAwareAddExerciseScreen = withThemeRefresh(AddExerciseScreen);
const ThemeAwareDiaryScreen = withThemeRefresh(DiaryScreen);
const ThemeAwareSelectMealScreen = withThemeRefresh(SelectMealScreen);
const ThemeAwareBarcodeScannerScreen = withThemeRefresh(BarcodeScannerScreen);
const ThemeAwareMealScanScreen = withThemeRefresh(MealScanScreen);
const ThemeAwareCreateFoodScreen = withThemeRefresh(CreateFoodScreen);
const ThemeAwareCreateRecipeScreen = withThemeRefresh(CreateRecipeScreen);
const ThemeAwareStepCounterScreen = withThemeRefresh(StepCounterScreen);
const ThemeAwareHydrationScreen = withThemeRefresh(HydrationScreen);
const ThemeAwareTaskScreen = withThemeRefresh(TaskScreen);
const ThemeAwareUserProfileScreen = withThemeRefresh(UserProfileScreen);
const ThemeAwareRankingLeaderboardScreen = withThemeRefresh(RankingLeaderboardScreen);
const ThemeAwareSettingsScreen = withThemeRefresh(SettingsScreen);
const ThemeAwareForgotPasswordScreen = withThemeRefresh(ForgotPasswordScreen);
const ThemeAwareResetOtpScreen = withThemeRefresh(ResetOtpScreen);
const ThemeAwareNewPasswordScreen = withThemeRefresh(NewPasswordScreen);

type AppNavigatorProps = {
    token: string | null;
    pendingSignupOnboarding: boolean;
};

export default function AppNavigator({ token, pendingSignupOnboarding }: AppNavigatorProps) {
    const stackScreenOptions = getStackScreenOptions();
    const foodStackScreenOptions = getFoodStackScreenOptions();
    const foodEntryStackScreenOptions = getFoodEntryStackScreenOptions();
    const overlayStackScreenOptions = getOverlayStackScreenOptions();

    return (
        <Stack.Navigator
            key={token ? "authenticated" : "guest"}
            initialRouteName={token ? pendingSignupOnboarding ? "PreSignup" : "Main" : "AuthLanding"}
            screenOptions={stackScreenOptions}
            screenLayout={({ children }) => (
                <ResponsiveScreenLayout>{children}</ResponsiveScreenLayout>
            )}
        >
            {/* ── Shared overlay screens (accessible from both states) ── */}
            <Stack.Screen
                name="WorkoutScreen"
                component={ThemeAwareWorkoutScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="WorkoutBreakdownScreen"
                component={ThemeAwareWorkoutBreakdownScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="WorkoutLogScreen"
                component={ThemeAwareWorkoutLogScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="WorkoutExerciseSelectScreen"
                component={ThemeAwareAddExerciseScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="DiaryScreen"
                component={ThemeAwareDiaryScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="SelectMealScreen"
                component={ThemeAwareSelectMealScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="BarcodeScannerScreen"
                component={ThemeAwareBarcodeScannerScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="MealScanScreen"
                component={ThemeAwareMealScanScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="CreateFoodScreen"
                component={ThemeAwareCreateFoodScreen}
                options={foodEntryStackScreenOptions}
            />
            <Stack.Screen
                name="CreateRecipeScreen"
                component={ThemeAwareCreateRecipeScreen}
                options={foodEntryStackScreenOptions}
            />
            <Stack.Screen
                name="StepCounterScreen"
                component={ThemeAwareStepCounterScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="HydrationScreen"
                component={ThemeAwareHydrationScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="Tasks"
                component={ThemeAwareTaskScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="UserProfile"
                component={ThemeAwareUserProfileScreen}
            />

            {token ? (
                <>
                    <Stack.Screen
                        name="PreSignup"
                        component={ThemeAwarePreSignupScreen}
                        options={{ sheetResizeAnimationEnabled: false }}
                    />
                    <Stack.Screen
                        name="Main"
                        component={ThemeAwareMainShell}
                        options={{ sheetResizeAnimationEnabled: false }}
                    />
                    {/*
                      SettingsScreen MUST be authenticated-only. If it's a shared
                      route it stays a valid destination after logout, so clearing
                      the token leaves the user stranded on it instead of returning
                      to the landing screen. It's also a full-screen opaque page, so
                      it must NOT be a transparentModal — a native modal presentation
                      suppresses the RN <Modal>s rendered inside it. Present it as a
                      card that slides up to keep the sheet-like feel.
                    */}
                    <Stack.Screen
                        name="SettingsScreen"
                        component={ThemeAwareSettingsScreen}
                        options={{ ...stackScreenOptions, animation: "slide_from_bottom" }}
                    />
                    <Stack.Screen
                        name="RankingLeaderboard"
                        component={ThemeAwareRankingLeaderboardScreen}
                    />
                </>
            ) : (
                <>
                    {/* Landing — first screen for unauthenticated users */}
                    <Stack.Screen
                        name="AuthLanding"
                        component={ThemeAwareAuthLandingScreen}
                        options={{ sheetResizeAnimationEnabled: false }}
                    />
                    <Stack.Screen
                        name="Login"
                        component={ThemeAwareLoginScreen}
                    />
                    {/* Signup flow: email → OTP → details → PreSignup */}
                    <Stack.Screen
                        name="Signup"
                        component={ThemeAwareSignupScreen}
                    />
                    <Stack.Screen
                        name="SignupOtp"
                        component={ThemeAwareOtpScreen}
                    />
                    <Stack.Screen
                        name="SignupDetails"
                        component={ThemeAwareSignupDetailsScreen}
                    />

                    {/* Reset password flow: forgot → OTP → new password */}
                    <Stack.Screen
                        name="ForgotPassword"
                        component={ThemeAwareForgotPasswordScreen}
                    />
                    <Stack.Screen
                        name="ResetOtp"
                        component={ThemeAwareResetOtpScreen}
                    />
                    <Stack.Screen
                        name="NewPassword"
                        component={ThemeAwareNewPasswordScreen}
                    />
                </>
            )}
        </Stack.Navigator>
    );
}


