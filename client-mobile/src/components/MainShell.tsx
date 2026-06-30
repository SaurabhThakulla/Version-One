import AsyncStorage from "@react-native-async-storage/async-storage";
import { createThemedStyles } from "../styling/theme";
import React, {
    useState,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
} from "react";
import { Linking, View, StyleSheet, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
    cancelAnimation,
    runOnJS,
    type SharedValue,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import ProfileScreen from "../screens/HomeScreen/ProfileScreen";
import PostsScreen from "../screens/HomeScreen/PostsScreen";
import CategoriesScreen from "../screens/HomeScreen/CategoryScreen";
import BottomNavbar, { BOTTOM_NAV_TAB_ORDER } from "./NavBar";
import TopNavbar from "./TopNavbar";
import QuickActionModal from "./QuickActionModal";
import TopToast from "./TopToast";
import { MainTabKey, RootStackParamList } from "../types/types";
import HomeScreen from "../screens/HomeScreen/HomeScreen";
import ShopScreen from "../screens/HomeScreen/ShopScreen";
import { colors, spacing } from "../styling/theme";

type MainRouteProp = RouteProp<RootStackParamList, "Main">;

// Screen container that preserves state by staying mounted
type ScreenContainerProps = {
    isActive: boolean;
    isOutgoing: boolean;
    direction: number;
    screenWidth: number;
    transitionProgress: SharedValue<number>;
    children: React.ReactNode;
};

const ScreenContainer = React.memo(({
    isActive,
    isOutgoing,
    direction,
    screenWidth,
    transitionProgress,
    children,
}: ScreenContainerProps) => {
    const slideStyle = useAnimatedStyle(() => {
        if (isActive) {
            return {
                opacity: transitionProgress.value,
                zIndex: 2,
                transform: [{
                    translateX: direction * screenWidth * (1 - transitionProgress.value),
                }],
            };
        }

        if (isOutgoing) {
            return {
                opacity: 1 - transitionProgress.value,
                zIndex: 1,
                transform: [{
                    translateX: -direction * screenWidth * transitionProgress.value,
                }],
            };
        }

        return {
            opacity: 0,
            zIndex: 0,
            transform: [{ translateX: 0 }],
        };
    }, [direction, isActive, isOutgoing, screenWidth, transitionProgress]);

    return (
        <Animated.View
            style={[
                styles.screenContainer,
                !isActive && !isOutgoing && styles.screenContainerInactive,
                slideStyle,
            ]}
            pointerEvents={isActive ? "auto" : "none"}
        >
            {children}
        </Animated.View>
    );
});

ScreenContainer.displayName = "ScreenContainer";

// Centralized screen definitions for bottom-nav screens
type TabScreenConfig = {
    key: MainTabKey;
    component: React.ComponentType<any>;
};

const REGULAR_SCREENS: TabScreenConfig[] = [
    { key: "Home", component: HomeScreen },
    { key: "Posts", component: PostsScreen },
    { key: "Category", component: CategoriesScreen },
    { key: "Profile", component: ProfileScreen },
    { key: "Shop", component: ShopScreen },
];

const TAB_TRANSITION_DURATION = 260;
const TAB_ORDER: MainTabKey[] = [...BOTTOM_NAV_TAB_ORDER, "Shop"];
const WEBSITE_REMINDER_INTERVAL_MS = 6 * 60 * 60 * 1000;
const WEBSITE_REMINDER_LAST_SHOWN_KEY = "aura:website-reminder:last-shown";
const WEBSITE_LOGIN_URL = "https://dashboard.aurax.fit/login";

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    screenStack: {
        flex: 1,
        overflow: "hidden",
    },
    topNavbarShell: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
        zIndex: 20,
    },
    topNavbarContent: {
        marginBottom: 0,
    },
    screenContainer: {
        flex: 1,
        ...StyleSheet.absoluteFillObject,
        backgroundColor: colors.background,
    },
    screenContainerInactive: {
        display: "none",
    },
}));

export default function MainShell() {
    const route = useRoute<MainRouteProp>();
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const { width: screenWidth } = useWindowDimensions();
    const initialTab = route.params?.initialTab ?? "Home";
    const [activeTab, setActiveTab] = useState<MainTabKey>(initialTab);
    const [mountedTabs, setMountedTabs] = useState<MainTabKey[]>([initialTab]);
    const [outgoingTab, setOutgoingTab] = useState<MainTabKey | null>(null);
    const [direction, setDirection] = useState(1);
    const [quickActionsVisible, setQuickActionsVisible] = useState(false);
    const [websiteReminderVisible, setWebsiteReminderVisible] = useState(false);
    const transitionProgress = useSharedValue(1);
    const transitionId = useRef(0);
    const transitionInProgress = useRef(false);
    const activeTabRef = useRef(activeTab);

    const finishTransition = useCallback((completedTransitionId: number) => {
        if (transitionId.current === completedTransitionId) {
            transitionInProgress.current = false;
            setOutgoingTab(null);
        }
    }, []);

    const handleTabPress = useCallback((tab: MainTabKey) => {
        const currentTab = activeTabRef.current;

        if (tab === currentTab || transitionInProgress.current) {
            return;
        }

        const currentIndex = TAB_ORDER.indexOf(currentTab);
        const nextIndex = TAB_ORDER.indexOf(tab);
        const nextDirection = nextIndex >= currentIndex ? 1 : -1;
        const nextTransitionId = transitionId.current + 1;

        setMountedTabs((currentTabs) =>
            currentTabs.includes(tab) ? currentTabs : [...currentTabs, tab]
        );
        transitionId.current = nextTransitionId;
        transitionInProgress.current = true;
        activeTabRef.current = tab;
        setDirection(nextDirection);
        setOutgoingTab(currentTab);
        setActiveTab(tab);
    }, []);

    useLayoutEffect(() => {
        if (!outgoingTab) {
            return;
        }

        const currentTransitionId = transitionId.current;
        cancelAnimation(transitionProgress);
        transitionProgress.value = 0;

        const animationFrame = requestAnimationFrame(() => {
            transitionProgress.value = withTiming(
                1,
                { duration: TAB_TRANSITION_DURATION },
                (finished) => {
                    if (finished) {
                        runOnJS(finishTransition)(currentTransitionId);
                    }
                }
            );
        });

        return () => cancelAnimationFrame(animationFrame);
    }, [activeTab, direction, finishTransition, outgoingTab, transitionProgress]);

    useEffect(() => {
        if (route.params?.initialTab) {
            handleTabPress(route.params.initialTab);
            navigation.setParams({ initialTab: undefined });
        }
    }, [handleTabPress, navigation, route.params?.initialTab]);
    useEffect(() => {
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        let cancelled = false;

        const showReminder = async () => {
            if (cancelled) return;

            const now = Date.now();
            await AsyncStorage.setItem(
                WEBSITE_REMINDER_LAST_SHOWN_KEY,
                String(now)
            );
            setWebsiteReminderVisible(true);

            timeoutId = setTimeout(
                () => void showReminder(),
                WEBSITE_REMINDER_INTERVAL_MS
            );
        };

        const scheduleReminder = async () => {
            const storedValue = await AsyncStorage.getItem(
                WEBSITE_REMINDER_LAST_SHOWN_KEY
            );
            const lastShownAt = storedValue ? Number(storedValue) : 0;
            const elapsedMs = Date.now() - lastShownAt;
            const nextDelayMs = Math.max(
                0,
                WEBSITE_REMINDER_INTERVAL_MS - elapsedMs
            );

            timeoutId = setTimeout(
                () => void showReminder(),
                nextDelayMs
            );
        };

        void scheduleReminder();

        return () => {
            cancelled = true;
            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        };
    }, []);

    const handleOpenWebsite = useCallback(() => {
        void Linking.openURL(WEBSITE_LOGIN_URL).catch(() => {
            // Ignore: no handler available for the URL on this device.
        });
    }, []);

    const handleOpenHome = useCallback(() => {
        handleTabPress("Home");
    }, [handleTabPress]);

    const handleOpenTasks = useCallback(() => {
        handleTabPress("Category");
    }, [handleTabPress]);

    const handleOpenPosts = useCallback(() => {
        handleTabPress("Posts");
    }, [handleTabPress]);

    const handleOpenDiary = useCallback(() => {
        navigation.navigate("DiaryScreen");
    }, [navigation]);

    const handleOpenWorkout = useCallback(() => {
        navigation.navigate("WorkoutScreen");
    }, [navigation]);

    const handleOpenSteps = useCallback(() => {
        navigation.navigate("StepCounterScreen");
    }, [navigation]);

    const handleOpenHydration = useCallback(() => {
        navigation.navigate("HydrationScreen");
    }, [navigation]);

    const handleOpenBarcodeScan = useCallback(() => {
        // No meal context from Home: the scanner asks which meal after a successful
        // scan and defaults the diary date to today.
        navigation.navigate("BarcodeScannerScreen", {});
    }, [navigation]);

    const handleOpenMealScan = useCallback(() => {
        // Like the barcode scanner from Home: no meal context, so the screen asks
        // which meal after a successful scan and defaults the diary date to today.
        navigation.navigate("MealScanScreen", {});
    }, [navigation]);

    return (
        <View style={styles.container}>
            <SafeAreaView
                edges={["top", "left", "right"]}
                style={styles.topNavbarShell}
            >
                <TopNavbar containerStyle={styles.topNavbarContent} />
            </SafeAreaView>

            <View style={styles.screenStack}>
                {/* Screens stay mounted for state preservation
                   - Scroll position preserved
                   - Form inputs/state retained
                   - Smooth re-entry on tab switch
                */}
                {REGULAR_SCREENS.filter((screen) => mountedTabs.includes(screen.key)).map((screen) => {
                    const ScreenComponent = screen.component;

                    return (
                        <ScreenContainer
                            key={screen.key}
                            isActive={activeTab === screen.key}
                            isOutgoing={outgoingTab === screen.key}
                            direction={direction}
                            screenWidth={screenWidth}
                            transitionProgress={transitionProgress}
                        >
                            <ScreenComponent onTabPress={handleTabPress} />
                        </ScreenContainer>
                    );
                })}
            </View>

            <BottomNavbar
                activeTab={activeTab}
                onTabPress={handleTabPress}
                onCenterPress={() => setQuickActionsVisible(true)}
            />

            <QuickActionModal
                visible={quickActionsVisible}
                onClose={() => setQuickActionsVisible(false)}
                onOpenDiary={handleOpenDiary}
                onOpenTasks={handleOpenTasks}
                onOpenWorkout={handleOpenWorkout}
                onOpenPosts={handleOpenPosts}
                onOpenHome={handleOpenHome}
                onOpenSteps={handleOpenSteps}
                onOpenHydration={handleOpenHydration}
                onOpenBarcodeScan={handleOpenBarcodeScan}
                onOpenMealScan={handleOpenMealScan}
            />

            <TopToast
                title={websiteReminderVisible ? "Visit our website" : null}
                message={
                    websiteReminderVisible
                        ? "Open dashboard.aurax.fit/login for a better view."
                        : null
                }
                onHide={() => setWebsiteReminderVisible(false)}
                actions={
                    websiteReminderVisible
                        ? [
                              {
                                  label: "Later",
                                  onPress: () => setWebsiteReminderVisible(false),
                                  variant: "secondary",
                              },
                              {
                                  label: "Visit",
                                  onPress: handleOpenWebsite,
                              },
                          ]
                        : undefined
                }
            />
        </View>
    );
}
