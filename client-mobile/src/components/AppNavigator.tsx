import { createNativeStackNavigator }
    from "@react-navigation/native-stack";
import type { ComponentType } from "react";

import MainShell from "./MainShell";
import PreSignupScreen from "../screens/PublicScreens/PreSignupScreen";
import LoginScreen from "../screens/PublicScreens/LoginScreen";
import SignupScreen from "../screens/PublicScreens/SignupScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import WorkoutBreakdownScreen from "../screens/workout/WorkoutBreakdownScreen";
import WorkoutLogScreen from "../screens/workout/ExerciseScreen";
import AddExerciseScreen from "../screens/workout/AddExerciseScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import SelectMealScreen from "../screens/FoodDiary/SelectMealScreen";
import CreateFoodScreen from "../screens/FoodDiary/CreateFoodScreen";
import CreateRecipeScreen from "../screens/FoodDiary/CreateRecipeScreen";
import StepCounterScreen from "../screens/HomeScreen/StepCounterScreen";
import HydrationScreen from "../screens/HomeScreen/HydrationScreen";
import TaskScreen from "../screens/HomeScreen/TaskScreen";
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
const ThemeAwarePreSignupScreen = withThemeRefresh(PreSignupScreen);
const ThemeAwareLoginScreen = withThemeRefresh(LoginScreen);
const ThemeAwareSignupScreen = withThemeRefresh(SignupScreen);
const ThemeAwareWorkoutScreen = withThemeRefresh(WorkoutScreen);
const ThemeAwareWorkoutBreakdownScreen = withThemeRefresh(WorkoutBreakdownScreen);
const ThemeAwareWorkoutLogScreen = withThemeRefresh(WorkoutLogScreen);
const ThemeAwareAddExerciseScreen = withThemeRefresh(AddExerciseScreen);
const ThemeAwareDiaryScreen = withThemeRefresh(DiaryScreen);
const ThemeAwareSelectMealScreen = withThemeRefresh(SelectMealScreen);
const ThemeAwareCreateFoodScreen = withThemeRefresh(CreateFoodScreen);
const ThemeAwareCreateRecipeScreen = withThemeRefresh(CreateRecipeScreen);
const ThemeAwareStepCounterScreen = withThemeRefresh(StepCounterScreen);
const ThemeAwareHydrationScreen = withThemeRefresh(HydrationScreen);
const ThemeAwareTaskScreen = withThemeRefresh(TaskScreen);

type AppNavigatorProps = {
    token: string | null;
};

export default function AppNavigator({ token }: AppNavigatorProps) {
    const stackScreenOptions = getStackScreenOptions();
    const foodStackScreenOptions = getFoodStackScreenOptions();
    const foodEntryStackScreenOptions = getFoodEntryStackScreenOptions();
    const overlayStackScreenOptions = getOverlayStackScreenOptions();

    return (
        <Stack.Navigator
            key={token ? "authenticated" : "guest"}
            initialRouteName={token ? "Main" : "PreSignup"}
            screenOptions={stackScreenOptions}
        >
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
            {token ? (
                <Stack.Screen
                    name="Main"
                    component={ThemeAwareMainShell}
                    options={{
                        sheetResizeAnimationEnabled: false,
                    }}
                />
            ) : (
                <>
                    <Stack.Screen
                        name="PreSignup"
                        component={ThemeAwarePreSignupScreen}
                        options={{
                            sheetResizeAnimationEnabled: false,
                        }}
                    />
                    <Stack.Screen
                        name="Login"
                        component={ThemeAwareLoginScreen}
                    />
                    <Stack.Screen
                        name="Signup"
                        component={ThemeAwareSignupScreen}
                    />
                </>
            )}
        </Stack.Navigator>
    );
}
