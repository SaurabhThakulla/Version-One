import { createNativeStackNavigator } from "@react-navigation/native-stack";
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
import SubscriptionPaywallScreen from "../screens/PublicScreens/SubscriptionPaywallScreen";
import SubscriptionAccessLoadingScreen from "../screens/PublicScreens/SubscriptionAccessLoadingScreen";
import WorkoutBreakdownScreen from "../screens/workout/WorkoutBreakdownScreen";
import WorkoutCompleteScreen from "../screens/workout/WorkoutCompleteScreen";
import WorkoutLogScreen from "../screens/workout/ExerciseScreen";
import AddExerciseScreen from "../screens/workout/AddExerciseScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import BarcodeScannerScreen from "../screens/FoodDiary/BarcodeScannerScreen";
import MealScanScreen from "../screens/FoodDiary/MealScanScreen";
import UserProfileScreen from "../screens/HomeScreen/UserProfileScreen";
import RankingLeaderboardScreen from "../screens/HomeScreen/RankingLeaderboardScreen";
import SettingsScreen from "../screens/HomeScreen/SettingsScreen";
import EditProfileScreen from "../screens/HomeScreen/EditProfileScreen";
import { resolveAppNavigationGate } from "../navigation/subscriptionGate";
import type { SubscriptionAccessPhase } from "../store/subscriptionAccessStore";
import type { RootStackParamList } from "../types/types";
import {
    getFoodStackScreenOptions,
    getOverlayStackScreenOptions,
    getStackScreenOptions,
} from "../styling/navigationTheme";
import { useThemeStore } from "../store/themeStore";
import { useAuthStore } from "../store/authStore";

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
const ThemeAwareForgotPasswordScreen = withThemeRefresh(ForgotPasswordScreen);
const ThemeAwareResetOtpScreen = withThemeRefresh(ResetOtpScreen);
const ThemeAwareNewPasswordScreen = withThemeRefresh(NewPasswordScreen);
const ThemeAwareSubscriptionPaywallScreen = withThemeRefresh(SubscriptionPaywallScreen);
const ThemeAwareSubscriptionAccessLoadingScreen = withThemeRefresh(SubscriptionAccessLoadingScreen);
const ThemeAwareWorkoutBreakdownScreen = withThemeRefresh(WorkoutBreakdownScreen);
const ThemeAwareWorkoutCompleteScreen = withThemeRefresh(WorkoutCompleteScreen);
const ThemeAwareWorkoutLogScreen = withThemeRefresh(WorkoutLogScreen);
const ThemeAwareAddExerciseScreen = withThemeRefresh(AddExerciseScreen);
const ThemeAwareDiaryScreen = withThemeRefresh(DiaryScreen);
const ThemeAwareBarcodeScannerScreen = withThemeRefresh(BarcodeScannerScreen);
const ThemeAwareMealScanScreen = withThemeRefresh(MealScanScreen);
const ThemeAwareUserProfileScreen = withThemeRefresh(UserProfileScreen);
const ThemeAwareRankingLeaderboardScreen = withThemeRefresh(RankingLeaderboardScreen);
const ThemeAwareSettingsScreen = withThemeRefresh(SettingsScreen);
const ThemeAwareEditProfileScreen = withThemeRefresh(EditProfileScreen);

type AppNavigatorProps = {
    token: string | null;
    accessPhase: SubscriptionAccessPhase;
    serverAuthorized: boolean;
};

export default function AppNavigator({
    token,
    accessPhase,
    serverAuthorized,
}: AppNavigatorProps) {
    const stackScreenOptions = getStackScreenOptions();
    const foodStackScreenOptions = getFoodStackScreenOptions();
    const overlayStackScreenOptions = getOverlayStackScreenOptions();
    const gate = resolveAppNavigationGate({
        authenticated: Boolean(token),
        accessPhase,
        serverAuthorized,
    });
    // The account comes first: a guest starts on the landing screen (Google,
    // email signup, or log in). A signed-in account that has not answered the
    // questions yet -- every new one -- goes to onboarding before Home, which
    // ends with the plan and then the paywall.
    const isOnboardingPending = useAuthStore((state) => state.pendingSignupOnboarding);
    const initialRouteName: keyof RootStackParamList =
        gate === "guest"
            ? "AuthLanding"
            : gate === "checking-access"
              ? "SubscriptionAccessLoading"
              : gate === "paywall"
                ? "SubscriptionPaywall"
                : isOnboardingPending
                  ? "PreSignup"
                  : "Main";

    return (
        <Stack.Navigator
            key={gate}
            initialRouteName={initialRouteName}
            screenOptions={stackScreenOptions}
            screenLayout={({ children }) => (
                <ResponsiveScreenLayout>{children}</ResponsiveScreenLayout>
            )}
        >
            {gate === "guest" ? (
                <>
                    <Stack.Screen name="PreSignup" component={ThemeAwarePreSignupScreen} options={{ sheetResizeAnimationEnabled: false }} />
                    <Stack.Screen name="AuthLanding" component={ThemeAwareAuthLandingScreen} options={{ sheetResizeAnimationEnabled: false }} />
                    <Stack.Screen name="Login" component={ThemeAwareLoginScreen} />
                    <Stack.Screen name="Signup" component={ThemeAwareSignupScreen} />
                    <Stack.Screen name="SignupOtp" component={ThemeAwareOtpScreen} />
                    <Stack.Screen name="SignupDetails" component={ThemeAwareSignupDetailsScreen} />
                    <Stack.Screen name="ForgotPassword" component={ThemeAwareForgotPasswordScreen} />
                    <Stack.Screen name="ResetOtp" component={ThemeAwareResetOtpScreen} />
                    <Stack.Screen name="NewPassword" component={ThemeAwareNewPasswordScreen} />
                </>
            ) : null}
            {gate === "checking-access" ? (
                <Stack.Screen name="SubscriptionAccessLoading" component={ThemeAwareSubscriptionAccessLoadingScreen} options={{ headerShown: false }} />
            ) : null}
            {gate === "paywall" ? (
                <Stack.Screen name="SubscriptionPaywall" component={ThemeAwareSubscriptionPaywallScreen} options={{ headerShown: false }} />
            ) : null}
            {gate === "authorized" ? (
                <>
                    <Stack.Screen name="Main" component={ThemeAwareMainShell} options={{ sheetResizeAnimationEnabled: false }} />
                    <Stack.Screen name="SubscriptionPaywall" component={ThemeAwareSubscriptionPaywallScreen} options={{ headerShown: false }} />
                    <Stack.Screen name="PreSignup" component={ThemeAwarePreSignupScreen} options={{ sheetResizeAnimationEnabled: false }} />
                    <Stack.Screen name="SettingsScreen" component={ThemeAwareSettingsScreen} options={{ ...stackScreenOptions, animation: "slide_from_bottom" }} />
                    <Stack.Screen name="EditProfileScreen" component={ThemeAwareEditProfileScreen} options={stackScreenOptions} />
                    <Stack.Screen name="RankingLeaderboard" component={ThemeAwareRankingLeaderboardScreen} />
                    <Stack.Screen name="WorkoutBreakdownScreen" component={ThemeAwareWorkoutBreakdownScreen} options={overlayStackScreenOptions} />
                    {/* The celebration replaces the workout it came from, so a
                        back gesture here would land on a finished session. */}
                    <Stack.Screen
                        name="WorkoutCompleteScreen"
                        component={ThemeAwareWorkoutCompleteScreen}
                        options={{ ...overlayStackScreenOptions, gestureEnabled: false }}
                    />
                    <Stack.Screen name="WorkoutLogScreen" component={ThemeAwareWorkoutLogScreen} options={overlayStackScreenOptions} />
                    <Stack.Screen name="WorkoutExerciseSelectScreen" component={ThemeAwareAddExerciseScreen} options={overlayStackScreenOptions} />
                    <Stack.Screen name="DiaryScreen" component={ThemeAwareDiaryScreen} options={foodStackScreenOptions} />
                    <Stack.Screen name="BarcodeScannerScreen" component={ThemeAwareBarcodeScannerScreen} options={foodStackScreenOptions} />
                    <Stack.Screen name="MealScanScreen" component={ThemeAwareMealScanScreen} options={foodStackScreenOptions} />
                    <Stack.Screen name="UserProfile" component={ThemeAwareUserProfileScreen} />
                </>
            ) : null}
        </Stack.Navigator>
    );
}
