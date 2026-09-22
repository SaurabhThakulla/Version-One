import { createThemedStyles } from "../styling/theme";
import React, {
    useState,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from "react";
import { Keyboard, Platform, View, StyleSheet, useWindowDimensions } from "react-native";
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
import { useQueryClient } from "@tanstack/react-query";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import ProfileScreen from "../screens/HomeScreen/ProfileScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import { useDiaryComposerStore } from "../store/diaryComposerStore";
import BottomNavbar, { BOTTOM_NAV_TAB_ORDER } from "./NavBar";
import TopNavbar from "./TopNavbar";
import QuickActionModal from "./QuickActionModal";
import { TUTORIALS } from "./tutorial/tutorials";
import { useTutorialStore } from "../store/tutorialStore";
import { useCompletedTutorials } from "../hooks/queries/useCompletedTutorials";
import { useTutorialProgressMutation } from "../hooks/mutations/useProfileMutation";
import { MainTabKey, RootStackParamList } from "../types/types";
import HomeScreen from "../screens/HomeScreen/HomeScreen";
import ShopScreen from "../screens/HomeScreen/ShopScreen";
import { useChallengesQuery } from "../hooks/queries/useChallengesQuery";
import { useAutoCollectAura } from "../hooks/useAutoCollectAura";
import { queryKeys } from "../hooks/queries/queryKeys";
import { useAuthStore } from "../store/authStore";
import { getLocalDateKey } from "../utils/date";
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
    { key: "Workout", component: WorkoutScreen },
    { key: "Meal", component: DiaryScreen },
    { key: "Profile", component: ProfileScreen },
    { key: "Shop", component: ShopScreen },
];

const TAB_TRANSITION_DURATION = 260;
const TAB_ORDER: MainTabKey[] = [...BOTTOM_NAV_TAB_ORDER, "Shop"];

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
        ...StyleSheet.absoluteFill,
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
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
    const transitionProgress = useSharedValue(1);
    const transitionId = useRef(0);
    const transitionInProgress = useRef(false);
    const activeTabRef = useRef(activeTab);
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const tutorialProgress = useTutorialProgressMutation();
    const runningTutorialId = useTutorialStore((state) => state.activeId);
    const endedTutorialId = useTutorialStore((state) => state.endedId);
    // Offered at most once per app session, even if saving it fails offline.
    const offeredTutorials = useRef(new Set<string>());

    // The first time the user lands on a tab that has a tutorial, show it.
    // Waits for the profile so a returning user is never shown one they
    // already finished (on this device, if the server keeps no list).
    const completedTutorials = useCompletedTutorials();
    const previousCompletedTutorials = useRef<string[] | undefined>(undefined);
    useEffect(() => {
        // Cleared on the server (e.g. the Home test button): allow it again.
        const previous = previousCompletedTutorials.current ?? [];
        previous
            .filter((id) => !completedTutorials?.includes(id))
            .forEach((id) => offeredTutorials.current.delete(id));
        previousCompletedTutorials.current = completedTutorials;
    }, [completedTutorials]);
    useEffect(() => {
        if (!completedTutorials || runningTutorialId) return;

        const tutorial = TUTORIALS.find((item) => item.tab === activeTab);
        if (
            !tutorial ||
            completedTutorials.includes(tutorial.id) ||
            offeredTutorials.current.has(tutorial.id)
        ) {
            return;
        }

        offeredTutorials.current.add(tutorial.id);
        useTutorialStore.getState().start(tutorial.id);
    }, [activeTab, completedTutorials, runningTutorialId]);

    // Finished or skipped, from here or a replay in Settings: save it as seen.
    // Skipping counts too; Settings is where it can be played again.
    useEffect(() => {
        if (!endedTutorialId) return;
        tutorialProgress.mutate({ tutorialId: endedTutorialId, completed: true });
        useTutorialStore.getState().clearEnded();
    }, [endedTutorialId, tutorialProgress]);

    // A tutorial runs on one tab. Leaving that tab cancels it without marking
    // it seen, so it is offered again next launch. Only a move *off* its tab
    // counts: a replay from Settings starts before the tab switches to it.
    const previousTab = useRef(activeTab);
    useEffect(() => {
        const leftTab = previousTab.current;
        previousTab.current = activeTab;
        const running = TUTORIALS.find((item) => item.id === runningTutorialId);
        if (running && leftTab === running.tab && activeTab !== running.tab) {
            useTutorialStore.getState().cancel();
        }
    }, [activeTab, runningTutorialId]);

    // Shares HomeScreen's query key, so this reads the cache rather than
    // costing a second request.
    const todayKey = getLocalDateKey();
    const challengesQuery = useChallengesQuery(todayKey);
    const hasUncollectedAura = (challengesQuery.data?.challenges ?? []).some(
        (challenge) => challenge.claimable
    );

    // Finished rewards left uncollected are taken for the user after a grace
    // period. It lives here rather than on Home so the wait keeps running while
    // they are off in another tab, which is when a reward gets forgotten.
    useAutoCollectAura(
        challengesQuery.data?.challenges,
        Boolean(token),
        todayKey
    );
    const navBadges = useMemo(
        () => (hasUncollectedAura ? { Home: "Aura ready to collect" } : {}),
        [hasUncollectedAura]
    );

    // Logging a meal in the Meal tab can complete a challenge without ever
    // leaving the shell, so re-check as Home comes forward. `stale` leaves the
    // query's own 30s window in charge, so flicking between tabs costs nothing.
    useEffect(() => {
        if (activeTab !== "Home" || !token) return;

        void queryClient.refetchQueries({
            queryKey: queryKeys.challenges.all,
            type: "active",
            stale: true,
        });
    }, [activeTab, queryClient, token]);

    // The navbar floats over the screens, and Android's `adjustResize` lifts it
    // onto whatever the keyboard is pushing up. Standing it down while typing
    // hands that space back to the focused input.
    useEffect(() => {
        const showSubscription = Keyboard.addListener(
            Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
            () => setIsKeyboardVisible(true)
        );
        const hideSubscription = Keyboard.addListener(
            Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
            () => setIsKeyboardVisible(false)
        );

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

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

    // "Text to Log": the diary opens the meal for the current time of day
    // with the keyboard up, ready to type.
    const handleOpenDiary = useCallback(() => {
        useDiaryComposerStore.getState().requestComposerFocus();
        handleTabPress("Meal");
    }, [handleTabPress]);

    const handleOpenWorkout = useCallback(() => {
        handleTabPress("Workout");
    }, [handleTabPress]);

    // The rewarded-ad flow lives on the Shop tab, with the session/claim
    // mutations it needs. The quick action opens it rather than rebuilding that
    // flow in the modal, which would duplicate the reward state in two places.
    const handleOpenEarnCoins = useCallback(() => {
        handleTabPress("Shop");
    }, [handleTabPress]);

    const handleOpenActivity = useCallback(() => {
        navigation.navigate("ActivityScreen");
    }, [navigation]);

    // Into the hub with the mode already selected rather than straight into
    // recording: starting a run costs coins or an ad, and the hub is where that
    // is priced, where the GPS fix is acquired, and where a start can still be
    // backed out of.
    const handleOpenRun = useCallback(() => {
        navigation.navigate("ActivityScreen", { initialMode: "run" });
    }, [navigation]);

    const handleOpenRide = useCallback(() => {
        navigation.navigate("ActivityScreen", { initialMode: "ride" });
    }, [navigation]);

    const handleOpenBarcodeScan = useCallback(() => {
        // No meal context from Home: the scanner asks which meal before opening the
        // camera and defaults the diary date to today.
        navigation.navigate("BarcodeScannerScreen", {});
    }, [navigation]);

    const handleOpenMealScan = useCallback(() => {
        // No meal context from Home: the screen asks which meal before opening the
        // camera and defaults the diary date to today.
        navigation.navigate("MealScanScreen", {});
    }, [navigation]);

    const handleOpenDailyRanking = useCallback(() => {
        navigation.navigate("RankingLeaderboard", { period: "daily" });
    }, [navigation]);

    return (
        <View style={styles.container}>
            {activeTab !== "Workout" ? (
                <SafeAreaView
                    edges={["top", "left", "right"]}
                    style={styles.topNavbarShell}
                >
                    <TopNavbar containerStyle={styles.topNavbarContent} />
                </SafeAreaView>
            ) : null}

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
                            {/* `embedded` tells a screen it is running as a tab
                                inside this shell rather than pushed onto the
                                stack, so it can drop chrome like a back arrow
                                that has nothing to return to. */}
                            <ScreenComponent onTabPress={handleTabPress} embedded />
                        </ScreenContainer>
                    );
                })}
            </View>

            {isKeyboardVisible ? null : (
                <BottomNavbar
                    activeTab={activeTab}
                    onTabPress={handleTabPress}
                    onCenterPress={() => setQuickActionsVisible(true)}
                    badges={navBadges}
                />
            )}

            <QuickActionModal
                visible={quickActionsVisible}
                onClose={() => setQuickActionsVisible(false)}
                onOpenDiary={handleOpenDiary}
                onOpenWorkout={handleOpenWorkout}
                onOpenActivity={handleOpenActivity}
                onOpenRun={handleOpenRun}
                onOpenRide={handleOpenRide}
                onOpenBarcodeScan={handleOpenBarcodeScan}
                onOpenMealScan={handleOpenMealScan}
                onOpenDailyRanking={handleOpenDailyRanking}
                onOpenEarnCoins={handleOpenEarnCoins}
            />

        </View>
    );
}
