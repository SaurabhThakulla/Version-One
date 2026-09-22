import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    Animated,
    ActivityIndicator,
    AppState,
    ScrollView,
    Image,
    StyleProp,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
    ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { styles } from "../../styling/Page/homeStyles";
import BannerAdCard from "../../components/ads/BannerAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useAuthStore } from "../../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { useHomeSummaryQuery } from "../../hooks/queries/useHomeSummaryQuery";
import {
    useChallengesQuery,
    useClaimChallengeMutation,
} from "../../hooks/queries/useChallengesQuery";
import type { Challenge, ChallengeCadence } from "../../api/challenges";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useActivitiesQuery } from "../../hooks/queries/useActivityQuery";
import { formatDistanceKm } from "../../services/activity/activityMath";
import ActivityMapArt from "../../components/activity/ActivityMapArt";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { colors } from "../../styling/theme";
import type { ActivityMode, MainTabKey, RootStackParamList } from "../../types/types";
import { logAnalyticsEvent } from "../../services/analytics";
import { StepTrackingService } from "../../services/health/StepTrackingService";
import { TUTORIALS } from "../../components/tutorial/tutorials";
import { useTutorialProgressMutation } from "../../hooks/mutations/useProfileMutation";
import { useTutorialStore } from "../../store/tutorialStore";

const workoutAthleteImage = require("../../../assets/workout-athlete.png");
const nutritionBowlImage = require("../../../assets/nutrition-bowl.webp");

const DEFAULT_STEP_GOAL = 10000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

// Mirrors the mode selector on the Activity screen this card opens.
const ACTIVITY_MODES: Array<{
    key: ActivityMode;
    label: string;
    icon: React.ComponentProps<typeof Ionicons>["name"];
}> = [
    { key: "steps", label: "STEPS", icon: "footsteps" },
    { key: "run", label: "RUN", icon: "walk" },
    { key: "ride", label: "RIDE", icon: "bicycle" },
];

const formatLiters = (ml: number) => {
    const liters = ml / 1000;
    return Number.isInteger(liters) ? liters.toFixed(0) : liters.toFixed(1);
};

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const formatRoundedNumber = (value: number) => Math.round(value).toLocaleString();
const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

const formatRemainingTime = (diffMs: number) => {
    const totalMinutes = Math.max(0, Math.floor(diffMs / (1000 * 60)));
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minutes = totalMinutes % 60;

    if (days > 0) {
        return `Resets in ${days}d ${hours}h`;
    }
    if (hours > 0) {
        return `Resets in ${hours}h ${minutes}m`;
    }
    return `Resets in ${minutes}m`;
};

const getDailyResetTimeText = (now = new Date()) => {
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return formatRemainingTime(endOfDay.getTime() - now.getTime());
};

const getWeeklyResetTimeText = (now = new Date()) => {
    const day = now.getDay(); // 0 is Sunday, 1 is Monday ... 6 is Saturday
    const daysUntilNextMonday = day === 0 ? 1 : 8 - day;
    const nextMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilNextMonday, 0, 0, 0, 0);
    return formatRemainingTime(nextMonday.getTime() - now.getTime());
};

type ActionButtonProps = {
    title: string;
    variant?: "dark" | "outline" | "accent";
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
};

function ActionButton({
    title,
    variant = "dark",
    onPress,
    style,
}: ActionButtonProps) {
    const buttonStyles = [
        styles.actionButton,
        variant === "dark" && styles.actionButtonDark,
        variant === "outline" && styles.actionButtonOutline,
        variant === "accent" && styles.actionButtonAccent,
    ];

    const textStyles = [
        styles.actionButtonText,
        variant === "dark" && styles.actionButtonDarkText,
        variant === "accent" && styles.actionButtonAccentText,
    ];
    return (
        <TouchableOpacity
            activeOpacity={0.86}
            style={[buttonStyles, style]}
            onPress={onPress}
        >
            <Text style={textStyles}>{title}</Text>
        </TouchableOpacity>
    );
}

type CircularProgressProps = {
    progress: number;
    size: number;
    strokeWidth: number;
    progressColor: string;
    trackColor: string;
    children: React.ReactNode;
};

function CircularProgress({
    progress,
    size,
    strokeWidth,
    progressColor,
    trackColor,
    children,
}: CircularProgressProps) {
    return (
        <View style={{ width: size, height: size }}>
            <AnimatedProgressRing
                progress={progress}
                size={size}
                strokeWidth={strokeWidth}
                progressColor={progressColor}
                trackColor={trackColor}
            />

            <View style={StyleSheet.absoluteFill}>
                <View style={styles.progressRingCenter}>
                    {children}
                </View>
            </View>
        </View>
    );
}

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type QuickActionProps = {
    icon: IoniconName;
    title: string;
    subtitle: string;
    color: string;
    onPress: () => void;
};

function QuickAction({
    icon,
    title,
    subtitle,
    color,
    onPress,
}: QuickActionProps) {
    return (
        <TouchableOpacity
            activeOpacity={0.86}
            style={styles.quickAction}
            onPress={onPress}
        >
            <View style={[styles.quickActionIcon, { backgroundColor: `${color}1F` }]}>
                <Ionicons name={icon} size={20} color={color} />
            </View>
            <View style={styles.quickActionCopy}>
                <Text style={styles.quickActionTitle} numberOfLines={1} ellipsizeMode="tail">
                    {title}
                </Text>
                <Text style={styles.quickActionSubtitle} numberOfLines={2} ellipsizeMode="tail">
                    {subtitle}
                </Text>
            </View>
        </TouchableOpacity>
    );
}

type InfoChipProps = {
    icon: IoniconName;
    label: string;
    value: string;
    color: string;
    onPress?: () => void;
};


function InfoChip({
    icon,
    label,
    value,
    color,
    onPress,
}: InfoChipProps) {
    const content = (
        <>
            <Ionicons name={icon} size={16} color={color} />
            <View>
                <Text style={styles.infoChipValue}>{value}</Text>
                <Text style={styles.infoChipLabel}>{label}</Text>
            </View>
        </>
    );

    if (onPress) {
        return (
            <TouchableOpacity
                activeOpacity={0.84}
                style={styles.infoChip}
                onPress={onPress}
            >
                {content}
            </TouchableOpacity>
        );
    }

    return (
        <View style={styles.infoChip}>
            {content}
        </View>
    );
}

type HomeScreenProps = {
    onTabPress?: (tab: MainTabKey) => void;
};

type PlanActivityLayout = "list" | "swipe";

export default function HomeScreen({ onTabPress }: HomeScreenProps) {
    const navigation = useNavigation<NavigationProp>();
    const { width } = useWindowDimensions();
    const user = useAuthStore((state) => state.user);
    const token = useAuthStore((state) => state.accessToken);
    const { isPremiumUser } = useAdEligibility();
    const todayDate = getLocalDateKey();
    const homeSummaryQuery = useHomeSummaryQuery(todayDate);
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const activitiesQuery = useActivitiesQuery();
    const challengesQuery = useChallengesQuery(todayDate);
    const claimChallengeMutation = useClaimChallengeMutation(todayDate);
    const tutorialProgress = useTutorialProgressMutation();
    const [tutorialTestMessage, setTutorialTestMessage] = useState<string | null>(null);
    const [todaySteps, setTodaySteps] = useState<number | null>(null);
    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [currentTime, setCurrentTime] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 60_000);
        return () => clearInterval(timer);
    }, []);
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const [planActivityLayout, setPlanActivityLayout] = useState<PlanActivityLayout>("list");
    const nutrition = homeSummaryQuery.data?.nutrition;
    const nutritionLoading = homeSummaryQuery.isLoading && !nutrition;
    const homeHasCachedData = Boolean(homeSummaryQuery.data);
    const showHomeError = homeSummaryQuery.isError;
    const isAdmin = user?.role === 'admin';
    const fullName = user?.username || "User";
    const planActivityCardWidth = Math.min(Math.max(width * 0.72, 236), 286);
    const planActivityListCardWidth = Math.max(width - 32, 0);
    const caloriesConsumed = nutrition?.caloriesConsumed ?? 0;
    const calorieGoal = nutrition?.calorieGoal ?? 0;
    const calorieBalance = calorieGoal - caloriesConsumed;
    const caloriesRemaining = Math.max(calorieBalance, 0);
    const formattedCaloriesRemaining = formatRoundedNumber(caloriesRemaining);
    const nutritionRemainingValue = nutritionLoading
        ? "--"
        : calorieGoal > 0
            ? `${formattedCaloriesRemaining} kcal`
            : "Set goal";
    const nutritionCardRemainingValue = nutritionLoading || calorieGoal <= 0
        ? "--"
        : formattedCaloriesRemaining;
    const nutritionCardRemainingLabel = calorieGoal > 0 ? "remaining calories" : "set calorie goal";
    // The hero previously tracked habit completion. The daily focus is now the
    // calorie goal, which the Meal tab owns.
    const nutritionPercent = calorieGoal > 0
        ? Math.max(0, Math.min(Math.round((caloriesConsumed / calorieGoal) * 100), 100))
        : 0;
    const loadTodaySteps = useCallback(async () => {
        try {
            if (!user?.id) {
                setTodaySteps(null);
                return;
            }

            const [snapshot, rawGoal, plan] = await Promise.all([
                StepTrackingService.refresh(user.id),
                AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY),
                getLocalOnboardingPlan(),
            ]);

            const parsedGoal = rawGoal != null ? Number(rawGoal) : NaN;
            const fallbackStepGoal = plan?.stepGoal ?? DEFAULT_STEP_GOAL;

            setTodaySteps(snapshot.steps);
            setStepGoal(
                Number.isFinite(parsedGoal) && parsedGoal > 0
                    ? Math.round(parsedGoal)
                    : fallbackStepGoal
            );
        } catch {
            setTodaySteps(null);
            setStepGoal(DEFAULT_STEP_GOAL);
        }
    }, [user?.id]);

    useEffect(() => {
        let isMounted = true;

        void getLocalOnboardingPlan().then((plan) => {
            if (isMounted) {
                setLocalPlan(plan);
            }
        });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        void loadTodaySteps();
    }, [loadTodaySteps]);

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (state) => {
            if (state === "active") {
                void loadTodaySteps();
            }
        });

        return () => subscription.remove();
    }, [loadTodaySteps]);

    useRefreshOnFocus(homeSummaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(workoutHistoryQuery.refetch, Boolean(token));
    // A workout or scan finished on another screen can complete a challenge, so
    // the collect buttons (and the Home tab's dot) need the fresh state.
    useRefreshOnFocus(challengesQuery.refetch, Boolean(token));
    useRefreshOnFocus(loadTodaySteps, true);

    useEffect(() => {
        if (homeSummaryQuery.isError) {
            void logAnalyticsEvent("home_summary_error", {
                has_cached_data: homeHasCachedData,
            });
        }
    }, [homeHasCachedData, homeSummaryQuery.isError]);

    const handleHomeRetry = async () => {
        void logAnalyticsEvent("home_summary_retry");
        await Promise.all([
            homeSummaryQuery.refetch(),
            workoutHistoryQuery.refetch(),
            loadTodaySteps(),
        ]);
    };

    const handleActivityModePress = (mode: ActivityMode) => {
        navigation.navigate("ActivityScreen", { initialMode: mode });
    };
    const handleStepsPress = () => handleActivityModePress("steps");
    const handleWorkoutPress = () => {
        onTabPress?.("Workout");
    };
    const handleNutritionPress = () => {
        onTabPress?.("Meal");
    };
    // TEMP (testing): clears every tutorial so each plays again on its tab.
    const handleResetTutorials = async () => {
        try {
            // One at a time, so the last response carries the final list.
            for (const tutorial of TUTORIALS) {
                await tutorialProgress.mutateAsync({ tutorialId: tutorial.id, completed: false });
            }
            // Also forget this session's offers, so either tab starts its
            // tutorial straight away, in any order.
            useTutorialStore.getState().resetSession();
            setTutorialTestMessage("Tutorials reset. They start again in order.");
        } catch {
            setTutorialTestMessage("Could not reset tutorials. Check your connection.");
        }
    };
    const handleOnboardingPress = () => {
        navigation.navigate('PreSignup', { adminEntry: true });
    };
    const workoutsToday = (workoutHistoryQuery.data?.sessions ?? []).filter((session) => {
        const reference = session.finishedAt ?? session.startedAt;
        return reference ? getLocalDateKey(new Date(reference)) === todayDate : false;
    });
    const workoutCaloriesBurned = Math.round(
        workoutsToday.reduce((sum, session) => sum + (session.caloriesBurned || 0), 0)
    );
    const workoutMinutes = workoutsToday.reduce(
        (sum, session) => sum + (session.durationMinutes || 0),
        0
    );
    const workoutDone = workoutsToday.length > 0;
    const stepValueText = todaySteps == null ? "--" : formatRoundedNumber(todaySteps);
    const stepGoalText = formatRoundedNumber(stepGoal);
    const lastActivity = activitiesQuery.data?.activities?.[0] ?? null;
    const lastActivityText = lastActivity
        ? `Last ${lastActivity.type} · ${formatDistanceKm(lastActivity.distanceMeters)} km · ${new Date(
            lastActivity.startedAt
        ).toLocaleDateString(undefined, { weekday: "short" })}`
        : "No runs or rides yet";
    const hasMacroGoals = [
        nutrition?.proteinGoal ?? 0,
        nutrition?.carbsGoal ?? 0,
        nutrition?.fatGoal ?? 0,
    ].some((goal) => goal > 0);
    const macroShortfalls = [
        {
            key: "protein",
            label: "Protein",
            value: nutrition?.proteinGrams ?? 0,
            goal: nutrition?.proteinGoal ?? 0,
        },
        {
            key: "carbs",
            label: "Carbs",
            value: nutrition?.carbsGrams ?? 0,
            goal: nutrition?.carbsGoal ?? 0,
        },
        {
            key: "fat",
            label: "Fat",
            value: nutrition?.fatGrams ?? 0,
            goal: nutrition?.fatGoal ?? 0,
        },
    ].filter((macro) => macro.goal > 0 && macro.value < macro.goal);
    const topMacroShortfall = macroShortfalls[0];

    const challenges: Challenge[] = challengesQuery.data?.challenges ?? [];
    const challengesLoading = challengesQuery.isLoading && challenges.length === 0;
    const claimableCount = challenges.filter((challenge) => challenge.claimable).length;
    const isClaiming = claimChallengeMutation.isPending;
    const dailyResetText = getDailyResetTimeText(currentTime);
    const weeklyResetText = getWeeklyResetTimeText(currentTime);
    const challengeGroups = (["daily", "weekly"] as ChallengeCadence[])
        .map((cadence) => ({
            cadence,
            items: challenges.filter((challenge) => challenge.cadence === cadence),
            resetText: cadence === "daily" ? dailyResetText : weeklyResetText,
        }))
        .filter((group) => group.items.length > 0);
    const claimChallengeReward = (challengeId: string) => {
        if (isClaiming) return;
        claimChallengeMutation.mutate(challengeId);
    };

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
            >
                {showHomeError ? (
                    <View style={styles.homeErrorBanner} accessibilityRole="alert">
                        <View style={styles.homeErrorIcon}>
                            <Ionicons name="cloud-offline-outline" size={20} color={colors.warning} />
                        </View>
                        <View style={styles.homeErrorCopy}>
                            <Text style={styles.homeErrorTitle}>
                                {homeHasCachedData ? "Could not refresh your progress" : "Could not load your progress"}
                            </Text>
                            <Text style={styles.homeErrorDetail}>
                                {homeHasCachedData
                                    ? "Showing your last saved update."
                                    : "Check your connection and try again."}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.homeRetryButton}
                            accessibilityRole="button"
                            accessibilityLabel="Retry loading home progress"
                            disabled={homeSummaryQuery.isFetching}
                            onPress={() => void handleHomeRetry()}
                        >
                            {homeSummaryQuery.isFetching ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Text style={styles.homeRetryText}>Retry</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : null}
                <View style={styles.greetingBlock}>
                    <Text style={styles.greetingEyebrow}>
                        Hey {fullName}
                    </Text>

                    <Text style={styles.greetingTitle}>
                        Let's crush your goals today
                    </Text>

                </View>

                {/* TEMP (testing): remove before release. */}
                <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.86}
                    disabled={tutorialProgress.isPending}
                    onPress={() => void handleResetTutorials()}
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        minHeight: 44,
                        marginBottom: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderStyle: "dashed",
                        borderColor: colors.warning,
                    }}
                >
                    {tutorialProgress.isPending ? (
                        <ActivityIndicator size="small" color={colors.warning} />
                    ) : (
                        <Ionicons name="school-outline" size={16} color={colors.warning} />
                    )}
                    <Text style={{ color: colors.warning, fontWeight: "700", fontSize: 13 }}>
                        Test tutorials
                    </Text>
                </TouchableOpacity>
                {tutorialTestMessage ? (
                    <Text
                        style={{ color: colors.textMuted, fontSize: 12, textAlign: "center", marginBottom: 12 }}
                    >
                        {tutorialTestMessage}
                    </Text>
                ) : null}

                <View style={styles.heroCard}>
                    <View style={styles.heroTop}>
                        <View style={styles.heroCopy}>
                            <Text style={styles.heroEyebrow}>Today's Focus</Text>
                            <Text style={styles.heroTitle}>
                                {nutritionLoading
                                    ? "Syncing your day"
                                    : calorieGoal > 0
                                        ? `${formattedCaloriesRemaining} kcal Left`
                                        : "Set your calorie"}
                            </Text>
                            <Text style={styles.heroSubtitle}>
                                Blend training and meals into one clean streak.
                            </Text>
                        </View>

                        <CircularProgress
                            progress={nutritionPercent}
                            size={96}
                            strokeWidth={3}
                            progressColor={colors.accent}
                            trackColor={colors.border}
                        >
                            <Text style={styles.heroPercentText}>
                                {nutritionLoading ? "--" : `${nutritionPercent}%`}
                            </Text>
                            <Text style={styles.heroPercentLabel}>done</Text>
                        </CircularProgress>
                    </View>

                    <View style={styles.heroMetricRow}>
                        <InfoChip
                            icon="restaurant"
                            label="eaten"
                            value={nutritionLoading
                                ? "--"
                                : `${formatRoundedNumber(caloriesConsumed)} kcal`}
                            color={colors.accent}
                            onPress={handleNutritionPress}
                        />
                        <InfoChip
                            icon="flame"
                            label="remaining"
                            value={nutritionRemainingValue}
                            color={colors.warning}
                            onPress={handleNutritionPress}
                        />
                        <InfoChip
                            icon="footsteps"
                            label="steps"
                            value={stepValueText}
                            color={colors.accent}
                            onPress={handleStepsPress}
                        />
                    </View>

                    <View style={styles.heroProgressTrack}>
                        <View style={[styles.heroProgressFill, { width: `${nutritionPercent}%` }]} />
                    </View>
                </View>

                <BannerAdCard enabled={!isPremiumUser} />

                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Plan & Activity</Text>
                    <View style={styles.layoutToggle} accessibilityRole="tablist" accessibilityLabel="Plan and activity layout">
                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={[styles.layoutToggleOption, planActivityLayout === "list" && styles.layoutToggleOptionActive]}
                            accessibilityRole="tab"
                            accessibilityLabel="Show features in list mode"
                            accessibilityState={{ selected: planActivityLayout === "list" }}
                            onPress={() => setPlanActivityLayout("list")}
                        >
                            <Ionicons name="list-outline" size={14} color={planActivityLayout === "list" ? colors.onAccent : colors.textMuted} />
                            <Text style={[styles.layoutToggleText, planActivityLayout === "list" && styles.layoutToggleTextActive]}>List</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={[styles.layoutToggleOption, planActivityLayout === "swipe" && styles.layoutToggleOptionActive]}
                            accessibilityRole="tab"
                            accessibilityLabel="Show features in swipe mode"
                            accessibilityState={{ selected: planActivityLayout === "swipe" }}
                            onPress={() => setPlanActivityLayout("swipe")}
                        >
                            <Ionicons name="swap-horizontal-outline" size={15} color={planActivityLayout === "swipe" ? colors.onAccent : colors.textMuted} />
                            <Text style={[styles.layoutToggleText, planActivityLayout === "swipe" && styles.layoutToggleTextActive]}>Swipe</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <ScrollView
                    horizontal={planActivityLayout === "swipe"}
                    scrollEnabled={planActivityLayout === "swipe"}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={
                        planActivityLayout === "swipe"
                            ? styles.planActivityRailContent
                            : styles.planActivityListContent
                    }
                    style={
                        planActivityLayout === "swipe"
                            ? styles.planActivityRail
                            : styles.planActivityList
                    }
                >
                    <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={handleWorkoutPress}
                        style={[
                            styles.featureCard,
                            styles.planActivitySurface,
                            styles.workoutFeatureCard,
                            planActivityLayout === "swipe"
                                ? styles.planActivityRailCard
                                : styles.planActivityListCard,
                            { width: planActivityLayout === "swipe" ? planActivityCardWidth : planActivityListCardWidth },
                        ]}
                    >
                        <View style={styles.workoutGlow} />
                        <Image
                            source={workoutAthleteImage}
                            style={styles.workoutAthleteCardImage}
                            resizeMode="contain"
                        />
                        <View style={styles.nutritionCardHeader}>
                            <View style={styles.nutritionIconBox}>
                                <Ionicons name="barbell-outline" size={22} color={colors.accent} />
                            </View>
                            <Text style={styles.nutritionCardTitle} numberOfLines={1}>Workout</Text>
                        </View>
                        <View style={styles.nutritionDivider} />
                        <View style={styles.nutritionRemainingCopy}>
                            <Text style={styles.nutritionRemainingValue} numberOfLines={1}>
                                Today's
                            </Text>
                            <Text style={styles.nutritionRemainingUnit} numberOfLines={1}>
                                workout · Strength
                            </Text>
                        </View>
                        <View style={styles.nutritionDiaryButton}>
                            <View style={styles.nutritionDiaryButtonIcon}>
                                <Ionicons name="arrow-forward" size={15} color={colors.inverseText} />
                            </View>
                            <Text style={styles.nutritionDiaryButtonText}>Start workout</Text>
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                        activeOpacity={0.88}
                        style={[
                            styles.nutritionRemainingCard,
                            planActivityLayout === "swipe"
                                ? styles.planActivityRailCard
                                : styles.planActivityListCard,
                            { width: planActivityLayout === "swipe" ? planActivityCardWidth : planActivityListCardWidth },
                        ]}
                        onPress={handleNutritionPress}
                    >
                        <View style={styles.nutritionGlow} />
                        <Image
                            source={nutritionBowlImage}
                            style={styles.nutritionBowlImage}
                            resizeMode="cover"
                        />
                        <View style={styles.nutritionCardHeader}>
                            <View style={styles.nutritionIconBox}>
                                <Ionicons name="nutrition-outline" size={25} color={colors.accent} />
                            </View>
                            <Text style={styles.nutritionCardTitle} numberOfLines={1}>Nutrition</Text>
                        </View>
                        <View style={styles.nutritionDivider} />
                        <View style={styles.nutritionRemainingCopy}>
                            <Text style={styles.nutritionRemainingValue} numberOfLines={1}>
                                {nutritionCardRemainingValue}
                            </Text>
                            <Text
                                style={styles.nutritionRemainingUnit}
                                numberOfLines={2}
                            >
                                {nutritionCardRemainingLabel}
                            </Text>
                        </View>
                        <View style={styles.nutritionDiaryButton}>
                            <View style={styles.nutritionDiaryButtonIcon}>
                                <Ionicons name="add" size={15} color={colors.inverseText} />
                            </View>
                            <Text style={styles.nutritionDiaryButtonText}>Log meal</Text>
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        accessibilityRole="button"
                        accessibilityLabel={`Activity. ${stepValueText} of ${stepGoalText} steps today. ${lastActivityText}`}
                        style={[
                            styles.activityCard,
                            styles.planActivitySurface,
                            planActivityLayout === "swipe"
                                ? styles.planActivityRailCard
                                : styles.planActivityListCard,
                            { width: planActivityLayout === "swipe" ? planActivityCardWidth : planActivityListCardWidth },
                        ]}
                        onPress={handleStepsPress}
                    >
                        <View style={styles.activityArtworkGlow} />
                        <ActivityMapArt style={styles.activityMapArt} />
                        <View style={styles.activityHeader}>
                            <View style={[styles.activityIconBox, { backgroundColor: colors.accentSoft }]}>
                                <Ionicons name="pulse" size={20} color={colors.accent} />
                            </View>
                            <Text style={styles.activityTitle} numberOfLines={1}>Activity</Text>
                        </View>

                        <View style={styles.activityStepsBlock}>
                            <View style={styles.activityStepsRow}>
                                <Text style={styles.nutritionRemainingValue} numberOfLines={1}>
                                    {stepValueText}
                                </Text>
                                <Text style={styles.activityStepsGoal} numberOfLines={1}>
                                    / {stepGoalText} steps
                                </Text>
                            </View>
                            <Text style={styles.activityLastText} numberOfLines={1}>
                                {lastActivityText}
                            </Text>
                        </View>

                        <View style={styles.activityModeSelector}>
                            {ACTIVITY_MODES.map((option) => {
                                const isActive = option.key === "steps";

                                return (
                                    <TouchableOpacity
                                        key={option.key}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Open ${option.label.toLowerCase()}`}
                                        activeOpacity={0.85}
                                        style={[
                                            styles.activityModeOption,
                                            isActive && styles.activityModeOptionActive,
                                        ]}
                                        onPress={() => handleActivityModePress(option.key)}
                                    >
                                        <Ionicons
                                            name={option.icon}
                                            size={13}
                                            color={isActive ? colors.onAccent : colors.textMuted}
                                        />
                                        <Text
                                            style={[
                                                styles.activityModeLabel,
                                                isActive && styles.activityModeLabelActive,
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {option.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </TouchableOpacity>

                </ScrollView>

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle} numberOfLines={1} ellipsizeMode="tail">
                            Challenges
                        </Text>

                        <View style={styles.overviewBadge}>
                            <Text style={styles.overviewBadgeText} numberOfLines={1} ellipsizeMode="tail">
                                {challengesLoading ? "Syncing" : `${claimableCount} to collect`}
                            </Text>
                        </View>
                    </View>

                    <ScrollView
                        style={styles.overviewMessagesScroll}
                        contentContainerStyle={styles.overviewMessages}
                        showsVerticalScrollIndicator={false}
                        overScrollMode="never"
                        bounces={false}
                        nestedScrollEnabled
                    >
                        {challengeGroups.map((group) => (
                            <View key={group.cadence} style={styles.challengeGroup}>
                                <View style={styles.challengeGroupHeader}>
                                    <Text style={styles.challengeGroupLabel}>
                                        {group.cadence === "daily" ? "Daily" : "Weekly"}
                                    </Text>
                                    <Text style={styles.challengeGroupResetTime}>
                                        {group.resetText}
                                    </Text>
                                </View>

                                {group.items.map((challenge) => {
                                    const percent = clampPercent(
                                        (challenge.progress / Math.max(1, challenge.target)) * 100
                                    );
                                    const accent = challenge.claimed
                                        ? colors.success
                                        : challenge.claimable
                                            ? colors.accent
                                            : colors.textMuted;

                                    return (
                                        <View key={challenge.id} style={styles.overviewMessageRow}>
                                            <View style={[styles.overviewMessageAccent, { backgroundColor: accent }]} />
                                            <View style={styles.overviewMessageInner}>
                                                <View style={styles.overviewMessageCopy}>
                                                    <Text style={styles.overviewMessageTitle} numberOfLines={1} ellipsizeMode="tail">
                                                        {challenge.title}
                                                    </Text>
                                                    <View style={styles.overviewMessageBarTrack}>
                                                        <View
                                                            style={[
                                                                styles.overviewMessageBarFill,
                                                                { width: `${percent}%`, backgroundColor: accent },
                                                            ]}
                                                        />
                                                    </View>
                                                    <Text style={styles.overviewMessageDetail} numberOfLines={2} ellipsizeMode="tail">
                                                        {challenge.description} · {challenge.progress}/{challenge.target}
                                                    </Text>
                                                </View>

                                                {challenge.claimed ? (
                                                    <View style={styles.challengeClaimed}>
                                                        <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                                                    </View>
                                                ) : (
                                                    <TouchableOpacity
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Collect ${challenge.auraReward} Aura for ${challenge.title}`}
                                                        activeOpacity={0.86}
                                                        disabled={!challenge.claimable || isClaiming}
                                                        onPress={() => claimChallengeReward(challenge.id)}
                                                        style={[
                                                            styles.challengeCollectButton,
                                                            (!challenge.claimable || isClaiming) && styles.challengeCollectButtonDisabled,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.challengeCollectText,
                                                                (!challenge.claimable || isClaiming) &&
                                                                styles.challengeCollectTextDisabled,
                                                            ]}
                                                            numberOfLines={1}
                                                        >
                                                            Collect +{challenge.auraReward}
                                                        </Text>
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        ))}

                        {!challengesLoading && challengeGroups.length === 0 ? (
                            <Text style={styles.overviewMessageDetail}>
                                Challenges could not be loaded. Pull to refresh.
                            </Text>
                        ) : null}
                    </ScrollView>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
