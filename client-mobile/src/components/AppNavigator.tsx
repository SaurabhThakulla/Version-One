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
import StepCounterScreen from "../screens/HomeScreen/StepCounterScreen";
import HydrationScreen from "../screens/HomeScreen/HydrationScreen";
import { RootStackParamList } from "../types/types";

const Stack = createNativeStackNavigator<RootStackParamList>();

type AppNavigatorProps = {
    token: string | null;
};

export default function AppNavigator({ token }: AppNavigatorProps) {
    return (
        <Stack.Navigator
            initialRouteName={token ? "Main" : "PreSignup"}
            screenOptions={{
                headerShown: false,
            }}
        >
            <Stack.Screen
                name="WorkoutScreen"
                component={WorkoutScreen}
            />
            <Stack.Screen
                name="WorkoutBreakdownScreen"
                component={WorkoutBreakdownScreen}
            />
            <Stack.Screen
                name="WorkoutLogScreen"
                component={WorkoutLogScreen}
            />
            <Stack.Screen
                name="DiaryScreen"
                component={DiaryScreen}
            />
            <Stack.Screen
                name="StepCounterScreen"
                component={StepCounterScreen}
            />
            <Stack.Screen
                name="HydrationScreen"
                component={HydrationScreen}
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
