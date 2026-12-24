import { createThemedStyles } from "../styling/theme";
import React, {
    useState,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from "react";
import { Keyboard, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
    cancelAnimation,
    runOnJS,
    type SharedValue,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { RouteProp, useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import ProfileScreen from "../screens/HomeScreen/ProfileScreen";
import WorkoutScreen from "../screens/workout/SpiltsScreen";
import DiaryScreen from "../screens/FoodDiary/DiaryScreen";
import { useDiaryComposerStore } from "../store/diaryComposerStore";
import BottomNavbar, { BOTTOM_NAV_TAB_ORDER } from "./NavBar";
import TopNavbar from "./TopNavbar";
import QuickActionModal from "./QuickActionModal";
import { getTutorial, isNavTarget, TUTORIALS } from "./tutorial/tutorials";
import TutorialLayer from "./tutorial/TutorialLayer";
import { getCurrentStep, useTutorialStore } from "../store/tutorialStore";
import { useCompletedTutorials } from "../hooks/queries/useCompletedTutorials";
import { useHomeSummaryQuery } from "../hooks/queries/useHomeSummaryQuery";
import { useWorkoutHistoryQuery } from "../hooks/queries/useWorkoutQuery";
import { useAdEligibility } from "../hooks/useAdEligibility";
import { resolveFirstLogOffer } from "../navigation/subscriptionGate";
import { isFirstLogOfferPending, setFirstLogOfferPending } from "../store/firstLogOffer";
import { useTutorialProgressMutation } from "../hooks/mutations/useProfileMutation";
import { MainTabKey, RootStackParamList } from "../types/types";
import HomeScreen from "../screens/HomeScreen/HomeScreen";
import ShopScreen from "../screens/HomeScreen/ShopScreen";
import { useChallengesQuery } from "../hooks/queries/useChallengesQuery";
import { useAutoCollectAura } from "../hooks/useAutoCollectAura";
import { queryKeys } from "../hooks/queries/queryKeys";
import { useAuthStore } from "../store/authStore";
import { getLocalDateKey } from "../utils/date";
import { colors, fonts, radii, spacing } from "../styling/theme";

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
    tutorialChromeDim: {
        backgroundColor: "rgba(0, 0, 0, 0.62)",
    },
    tip: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        marginHorizontal: spacing.lg,
        marginTop: spacing.sm,
        paddingLeft: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
    },
    tipText: {
        flex: 1,
        paddingVertical: spacing.sm,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
    },
    tipButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    tipButtonText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    navTutorialLayer: {
        ...StyleSheet.absoluteFill,
        zIndex: 40,
        elevation: 40,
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
    const runningStep = useTutorialStore(getCurrentStep);
    const endedTutorialId = useTutorialStore((state) => state.endedId);

    // Waits for the profile, so a returning user is never shown a tip they
    // already closed (on this device, if the server keeps no list).
    const completedTutorials = useCompletedTutorials();
    const tip = runningTutorialId || !completedTutorials
        ? null
        : TUTORIALS.find(
            (item) => item.tab === activeTab && !completedTutorials.includes(item.id)
        ) ?? null;
    const runningTutorial = TUTORIALS.find((item) => item.id === runningTutorialId) ?? null;
    // Each tutorial opens by pointing at a tab bar control (the +, Workout,
    // Meal) for the user to tap, so the tab bar stays up for that step.
    const isOnNavStep = Boolean(runningStep && isNavTarget(runningStep.target));
    // After it, while one runs on a tab, the tab bar is hidden and the top
    // bar is covered, so it can only be left through Skip.
    const isTabTutorialRunning = runningTutorial?.trigger === "tab" && !isOnNavStep;
    // Closing the menu mid-tour (back button) counts as skipping it, so the
    // tour does not come back every time the menu opens. Settings replays it.
    const handleQuickActionsClose = useCallback(() => {
        setQuickActionsVisible(false);
        if (useTutorialStore.getState().activeId === "quick_actions") {
            useTutorialStore.getState().skip();
        }
    }, []);

    // Finished or skipped, from here or a replay in Settings: save it as seen.
    // Skipping counts too; Settings is where it can be played again.
    useEffect(() => {
        if (!endedTutorialId) return;
        tutorialProgress.mutate({ tutorialId: endedTutorialId, completed: true });
        useTutorialStore.getState().clearEnded();
    }, [endedTutorialId, tutorialProgress]);

    // The plans, once, after a new user's first log. HomeScreen runs the same
    // two queries, so these read its cache.
    const isFocused = useIsFocused();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const { isPremiumUser, isRoleLoading } = useAdEligibility();
    const homeSummary = useHomeSummaryQuery(getLocalDateKey()).data;
    const workoutHistory = useWorkoutHistoryQuery(Boolean(token)).data;
    const [isOfferPending, setOfferPending] = useState(false);
    useEffect(() => {
        if (!userId) return;
        void isFirstLogOfferPending(userId).then(setOfferPending);
    }, [userId]);
    const firstLogOffer = resolveFirstLogOffer({
        pending: isOfferPending,
        onHome: isFocused && activeTab === "Home" && !quickActionsVisible && !runningTutorialId,
        hasLogged:
            (homeSummary?.nutrition?.caloriesConsumed ?? 0) > 0 ||
            (workoutHistory?.sessions?.length ?? 0) > 0,
        accessKnown: !isRoleLoading,
        isPremium: isPremiumUser,
    });
    useEffect(() => {
        if (!userId || firstLogOffer === "wait") return;
        setOfferPending(false);
        void setFirstLogOfferPending(userId, false);
        if (firstLogOffer === "show") navigation.navigate("SubscriptionPaywall");
    }, [firstLogOffer, navigation, userId]);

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

    useEffect(() => {
        if (!runningTutorial || !runningStep) return;

        const isThere = runningTutorial.trigger === "quickActions"
            ? quickActionsVisible
            : activeTab === runningTutorial.tab;

        // The tab bar step ends by getting there: the user tapped it, or a
        // replay from Settings already brought them.
        if (isNavTarget(runningStep.target)) {
            if (isThere) {
                useTutorialStore.getState().completeTarget(runningStep.target);
            }
            return;
        }

        // Past it, keep the user where the tutorial runs.
        if (runningTutorial.tab !== activeTab) {
            handleTabPress(runningTutorial.tab);
        }
        if (runningTutorial.trigger === "quickActions" && !quickActionsVisible) {
            setQuickActionsVisible(true);
        }
    }, [activeTab, handleTabPress, outgoingTab, quickActionsVisible, runningStep, runningTutorial]);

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
            {/* On every tab, Workout included: without it the Workout tab read
                as a separate screen rather than part of the app. */}
            <SafeAreaView
                edges={["top", "left", "right"]}
                style={styles.topNavbarShell}
            >
                <TopNavbar containerStyle={styles.topNavbarContent} />
                {isTabTutorialRunning ? (
                    // Same dim as the spotlight, and it swallows taps.
                    <View style={[StyleSheet.absoluteFill, styles.tutorialChromeDim]} />
                ) : null}
            </SafeAreaView>

            {tip ? (
                <View style={styles.tip}>
                    <Text style={styles.tipText}>{tip.tip}</Text>
                    <TouchableOpacity
                        accessibilityRole="button"
                        style={styles.tipButton}
                        onPress={() => useTutorialStore.getState().start(tip.id)}
                    >
                        <Text style={styles.tipButtonText}>Show me</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Close tip"
                        style={styles.tipButton}
                        onPress={() => tutorialProgress.mutate({ tutorialId: tip.id, completed: true })}
                    >
                        <Ionicons name="close" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                </View>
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

            {isKeyboardVisible || isTabTutorialRunning ? null : (
                <BottomNavbar
                    activeTab={activeTab}
                    onTabPress={handleTabPress}
                    onCenterPress={() => setQuickActionsVisible(true)}
                    badges={navBadges}
                />
            )}

            {/* Over the tab bar, for the step that points at it. */}
            <View pointerEvents="box-none" style={styles.navTutorialLayer}>
                <TutorialLayer targets={["nav.quickActions", "nav.workout", "nav.meal"]} />
            </View>

            <QuickActionModal
                visible={quickActionsVisible}
                onClose={handleQuickActionsClose}
                onOpenDiary={handleOpenDiary}
                onOpenWorkout={handleOpenWorkout}
                onOpenBarcodeScan={handleOpenBarcodeScan}
                onOpenMealScan={handleOpenMealScan}
                onOpenDailyRanking={handleOpenDailyRanking}
                onOpenEarnCoins={handleOpenEarnCoins}
            />

        </View>
    );
}
