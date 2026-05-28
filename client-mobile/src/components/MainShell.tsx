import React, { useState, useCallback } from "react";
import { View, StyleSheet } from "react-native";
import { RouteProp, useRoute } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ProfileScreen from "../screens/HomeScreen/ProfileScreen";
import ScanScreen from "../screens/HomeScreen/ScanScreen";
import PostsScreen from "../screens/HomeScreen/PostsScreen";
import CategoriesScreen from "../screens/HomeScreen/CategoryScreen";
import TaskScreen from "../screens/HomeScreen/TaskScreen";
import BottomNavbar from "./NavBar";
import StepCounterScreen from "../screens/HomeScreen/StepCounterScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import { MainTabKey, RootStackParamList } from "../types/types";
import HomeScreen from "../screens/HomeScreen/HomeScreen";

type MainRouteProp = RouteProp<RootStackParamList, "Main">;

const CategoryStack = createNativeStackNavigator();
const Home = createNativeStackNavigator()

const CategoryNavigator = React.memo(() => (
    <CategoryStack.Navigator
        screenOptions={{
            headerShown: false,
        }}
    >
        <CategoryStack.Screen 
            name="Categories" 
            component={CategoriesScreen}
        />
        <CategoryStack.Screen 
            name="Tasks" 
            component={TaskScreen}
        />
        <CategoryStack.Screen
            name="WorkoutScreen"
            component={WorkoutScreen}
        />
        <CategoryStack.Screen
            name="DiaryScreen"
            component={DiaryScreen}
        />
    </CategoryStack.Navigator>
));


const HomeNavigator = React.memo(() => (
    <Home.Navigator
        screenOptions={{
            headerShown: false,
        }}
    >
        <Home.Screen
            name="HomeScreen"
            component={HomeScreen} />
        
        <Home.Screen
            name="StepCounterScreen"
            component={StepCounterScreen}
        />
        <Home.Screen
            name="DiaryScreen"
            component={DiaryScreen}
        />
    </Home.Navigator>
));
HomeNavigator.displayName = "HomeNavigator";
CategoryNavigator.displayName = "CategoryNavigator";

// Screen container that preserves state by staying mounted
type ScreenContainerProps = {
    isActive: boolean;
    children: React.ReactNode;
};

const ScreenContainer = React.memo(({ isActive, children }: ScreenContainerProps) => (
    <View
        style={[
            styles.screenContainer,
            !isActive && styles.screenContainerInactive,
        ]}
        pointerEvents={isActive ? "auto" : "none"}
    >
        {children}
    </View>
));

ScreenContainer.displayName = "ScreenContainer";

// Centralized screen definitions for regular (non-navigator) screens
// Navigators are rendered conditionally inline to avoid React Navigation conflicts
type TabScreenConfig = {
    key: MainTabKey;
    component: React.ComponentType<any>;
};

const REGULAR_SCREENS: TabScreenConfig[] = [
    { key: "Posts", component: PostsScreen },
    { key: "Scan", component: ScanScreen },
    { key: "Profile", component: ProfileScreen },
];

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#050A14",
    },
    screenStack: {
        flex: 1,
        overflow: "hidden",
    },
    screenContainer: {
        flex: 1,
        ...StyleSheet.absoluteFillObject,
    },
    screenContainerInactive: {
        display: "none",
    },
});

export default function MainShell() {
    const route = useRoute<MainRouteProp>();
    const [activeTab, setActiveTab] = useState<MainTabKey>(
        route.params?.initialTab ?? "Home"
    );

    // Use useCallback to prevent BottomNavbar re-rendering
    const handleTabPress = useCallback((tab: MainTabKey) => {
        setActiveTab(tab);
    }, []);

    return (
        <View style={styles.container}>
            <View style={styles.screenStack}>
                {activeTab === "Home" && (
                    <ScreenContainer key="Home" isActive={true}>
                        <HomeNavigator />
                    </ScreenContainer>
                )}
                {activeTab === "Category" && (
                    <ScreenContainer key="Category" isActive={true}>
                        <CategoryNavigator />
                    </ScreenContainer>
                )}

                {/* REGULAR SCREENS: Kept mounted for state preservation
                   - Scroll position preserved
                   - Form inputs/state retained
                   - Smooth re-entry on tab switch
                */}
                {REGULAR_SCREENS.map((screen) => (
                    <ScreenContainer
                        key={screen.key}
                        isActive={activeTab === screen.key}
                    >
                        <screen.component />
                    </ScreenContainer>
                ))}
            </View>

            <BottomNavbar
                activeTab={activeTab}
                onTabPress={handleTabPress}
            />
        </View>
    );
}
