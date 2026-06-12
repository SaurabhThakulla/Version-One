import { createNativeStackNavigator }
    from "@react-navigation/native-stack";

import MainShell from "./MainShell";
import PreSignupScreen from "../screens/PublicScreens/PreSignupScreen";
import LoginScreen from "../screens/PublicScreens/LoginScreen";
import SignupScreen from "../screens/PublicScreens/SignupScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import WorkoutBreakdownScreen from "../screens/workout/WorkoutBreakdownScreen";
import WorkoutLogScreen from "../screens/workout/ExerciseScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import SelectMealScreen from "../screens/FoodDiary/SelectMealScreen";
import CreateFoodScreen from "../screens/FoodDiary/CreateFoodScreen";
import CreateRecipeScreen from "../screens/FoodDiary/CreateRecipeScreen";
import StepCounterScreen from "../screens/HomeScreen/StepCounterScreen";
import HydrationScreen from "../screens/HomeScreen/HydrationScreen";
import TaskScreen from "../screens/HomeScreen/TaskScreen";
import { RootStackParamList } from "../types/types";
import {
    foodEntryStackScreenOptions,
    foodStackScreenOptions,
    overlayStackScreenOptions,
    stackScreenOptions,
} from "../styling/navigationTheme";

const Stack = createNativeStackNavigator<RootStackParamList>();

type AppNavigatorProps = {
    token: string | null;
};

export default function AppNavigator({ token }: AppNavigatorProps) {
    return (
        <Stack.Navigator
            key={token ? "authenticated" : "guest"}
            initialRouteName={token ? "Main" : "PreSignup"}
            screenOptions={stackScreenOptions}
        >
            <Stack.Screen
                name="WorkoutScreen"
                component={WorkoutScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="WorkoutBreakdownScreen"
                component={WorkoutBreakdownScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="WorkoutLogScreen"
                component={WorkoutLogScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="DiaryScreen"
                component={DiaryScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="SelectMealScreen"
                component={SelectMealScreen}
                options={foodStackScreenOptions}
            />
            <Stack.Screen
                name="CreateFoodScreen"
                component={CreateFoodScreen}
                options={foodEntryStackScreenOptions}
            />
            <Stack.Screen
                name="CreateRecipeScreen"
                component={CreateRecipeScreen}
                options={foodEntryStackScreenOptions}
            />
            <Stack.Screen
                name="StepCounterScreen"
                component={StepCounterScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="HydrationScreen"
                component={HydrationScreen}
                options={overlayStackScreenOptions}
            />
            <Stack.Screen
                name="Tasks"
                component={TaskScreen}
                options={overlayStackScreenOptions}
            />
            {token ? (
                <Stack.Screen
                    name="Main"
                    component={MainShell}
                    options={{
                        sheetResizeAnimationEnabled: false,
                    }}
                />
            ) : (
                <>
                    <Stack.Screen
                        name="PreSignup"
                        component={PreSignupScreen}
                        options={{
                            sheetResizeAnimationEnabled: false,
                        }}
                    />
                    <Stack.Screen
                        name="Login"
                        component={LoginScreen}
                    />
                    <Stack.Screen
                        name="Signup"
                        component={SignupScreen}
                    />
                </>
            )}
        </Stack.Navigator>
    );
}
