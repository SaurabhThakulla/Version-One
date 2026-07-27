import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    Animated,
    ActivityIndicator,
    Alert,
    AppState,
    Easing,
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
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { styles } from "../../styling/Page/homeStyles";
import BannerAdCard from "../../components/ads/BannerAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { useAuthStore } from "../../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { useHomeSummaryQuery } from "../../hooks/queries/useHomeSummaryQuery";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { colors } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import { logAnalyticsEvent } from "../../services/analytics";
import { StepTrackingService } from "../../services/health/StepTrackingService";

const workoutAthleteImage = require("../../../assets/workout-athlete.png");
const nutritionBowlImage = require("../../../assets/nutrition-bowl.webp");

const DEFAULT_STEP_GOAL = 10000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const formatLiters = (ml: number) => {
    const liters = ml / 1000;
    return Number.isInteger(liters) ? liters.toFixed(0) : liters.toFixed(1);
};

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const formatRoundedNumber = (value: number) => Math.round(value).toLocaleString();
const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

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

            <View style={StyleSheet.absoluteFillObject}>
                <View style={styles.progressRingCenter}>
                    {children}
                </View>
            </View>
        </View>
    );
}

const AnimatedG = Animated.createAnimatedComponent(G);

function HydrationBottle({ progress }: { progress: number }) {
    const waterLevel = clampPercent(progress);
    const waterTop = 108 - (waterLevel / 100) * 72;
    const wave = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const animation = Animated.loop(
            Animated.timing(wave, {
                toValue: 1,
                duration: 2600,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
            })
        );

        animation.start();
        return () => animation.stop();
    }, [wave]);

    const waveTranslateX = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [-6, 6, -6],
    });
    const bubbleTranslateY = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [3, -4, 3],
    });

    return (
        <Svg width={68} height={112} viewBox="0 0 76 124">
            <Defs>
                <LinearGradient id="hydration-bottle-glass" x1="20%" y1="0%" x2="82%" y2="100%">
                    <Stop offset="0%" stopColor={colors.accentSoft} stopOpacity={0.95} />
                    <Stop offset="58%" stopColor={colors.surface} stopOpacity={0.78} />
                    <Stop offset="100%" stopColor={colors.card} stopOpacity={0.92} />
                </LinearGradient>
                <LinearGradient id="hydration-bottle-water" x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={colors.accent} stopOpacity={0.95} />
                    <Stop offset="100%" stopColor={colors.accentStrong} stopOpacity={1} />
                </LinearGradient>
                <ClipPath id="hydration-bottle-clip">
                    <Path d="M25 22V32C25 36 22 39 19 42C14 47 12 55 12 64V108C12 116 18 120 26 120H50C58 120 64 116 64 108V64C64 55 62 47 57 42C54 39 51 36 51 32V22H25Z" />
                </ClipPath>
            </Defs>

            <Rect
                x={22}
                y={6}
                width={32}
                height={16}
                rx={6}
                fill={colors.elevated}
                stroke={colors.accent}
                strokeWidth={3}
            />
            <Rect
                x={27}
                y={20}
                width={22}
                height={12}
                rx={4}
                fill={colors.elevated}
                stroke={colors.accentBorder}
                strokeWidth={2}
            />

            <Path
                d="M25 22V32C25 36 22 39 19 42C14 47 12 55 12 64V108C12 116 18 120 26 120H50C58 120 64 116 64 108V64C64 55 62 47 57 42C54 39 51 36 51 32V22"
                fill="url(#hydration-bottle-glass)"
                stroke={colors.accentBorder}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
            />

            <G clipPath="url(#hydration-bottle-clip)">
                <Rect x={10} y={waterTop} width={58} height={124 - waterTop} fill="url(#hydration-bottle-water)" />
                <AnimatedG transform={[{ translateX: waveTranslateX }]}>
                    <Path
                        d={`M2 ${waterTop} C14 ${waterTop - 8} 27 ${waterTop + 7} 40 ${waterTop} C52 ${waterTop - 6} 64 ${waterTop + 4} 76 ${waterTop - 2} V124H2Z`}
                        fill="url(#hydration-bottle-water)"
                    />
                    <Path
                        d={`M2 ${waterTop} C14 ${waterTop - 8} 27 ${waterTop + 7} 40 ${waterTop} C52 ${waterTop - 6} 64 ${waterTop + 4} 76 ${waterTop - 2}`}
                        fill="none"
                        stroke={colors.onAccent}
                        strokeOpacity={0.42}
                        strokeWidth={2.5}
                        strokeLinecap="round"
                    />
                </AnimatedG>
                <Path
                    d="M25 46C21 54 20 65 20 92"
                    fill="none"
                    stroke={colors.borderSoft}
                    strokeOpacity={0.7}
                    strokeWidth={5}
                    strokeLinecap="round"
                />
                <AnimatedG transform={[{ translateY: bubbleTranslateY }]}>
                    <Circle cx={48} cy={88} r={3} fill={colors.card} opacity={0.44} />
                    <Circle cx={55} cy={72} r={2} fill={colors.card} opacity={0.36} />
                    <Circle cx={31} cy={96} r={2} fill={colors.card} opacity={0.32} />
                </AnimatedG>
            </G>

            <Path
                d="M57 61H62M57 78H62M57 95H62"
                fill="none"
                stroke={colors.accentBorder}
                strokeWidth={2}
                strokeLinecap="round"
            />

            <Path
                d="M25 22V32C25 36 22 39 19 42C14 47 12 55 12 64V108C12 116 18 120 26 120H50C58 120 64 116 64 108V64C64 55 62 47 57 42C54 39 51 36 51 32V22"
                fill="none"
                stroke={colors.accent}
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
            />
        </Svg>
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


type ActivityOverviewMessage = {
    key: string;
    icon: IoniconName;
    title: string;
    detail: string;
    color: string;
    progress?: number;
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
    onTabPress?: (tab: "Tasks") => void;
};

type PlanActivityLayout = "list" | "swipe";

export default function HomeScreen({ onTabPress }: HomeScreenProps) {
    const navigation = useNavigation<NavigationProp>();
    const { width } = useWindowDimensions();
    const user = useAuthStore((state) => state.user);
    const token = useAuthStore((state) => state.accessToken);
    const todayDate = getLocalDateKey();
    const homeSummaryQuery = useHomeSummaryQuery(todayDate);
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const [todaySteps, setTodaySteps] = useState<number | null>(null);
    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const [planActivityLayout, setPlanActivityLayout] = useState<PlanActivityLayout>("list");
    const [showMoreDashboard, setShowMoreDashboard] = useState(false);
    const taskSummary = homeSummaryQuery.data?.tasks;
    const hydration = homeSummaryQuery.data?.hydration ?? null;
    const nutrition = homeSummaryQuery.data?.nutrition;
    const taskTotal = taskSummary?.total ?? 0;
    const taskCompleted = taskSummary?.completed ?? 0;
    const taskLoading = homeSummaryQuery.isLoading && !taskSummary;
    const hydrationLoading = homeSummaryQuery.isLoading && !hydration;
    const nutritionLoading = homeSummaryQuery.isLoading && !nutrition;
    const homeHasCachedData = Boolean(homeSummaryQuery.data);
    const showHomeError = homeSummaryQuery.isError;
    const fullName = user?.username || "User";
    const isAdmin = user?.role === "admin";
    const taskPercent = taskTotal > 0 ? Math.round((taskCompleted / taskTotal) * 100) : 0;
    const planActivityCardWidth = Math.min(Math.max(width * 0.72, 236), 286);
    const planActivityListCardWidth = Math.max(width - 32, 0);
    const tasksLeft = Math.max(taskTotal - taskCompleted, 0);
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
    const planHydrationGoalMl = localPlan?.hydrationGoalMl ?? 0;
    const hydrationGoalMl = hydration?.goalMl && hydration.goalMl > 0
        ? hydration.goalMl
        : planHydrationGoalMl;
    const hydrationProgress = hydrationGoalMl > 0
        ? Math.max(
            0,
            Math.min(
                hydration?.progressPercent ?? Math.round(((hydration?.intakeMl ?? 0) / hydrationGoalMl) * 100),
                100
            )
        )
        : 0;
    const hydrationIntakeText = hydrationLoading ? "--" : `${formatLiters(hydration?.intakeMl ?? 0)} L`;
    const hydrationGoalText = hydrationLoading
        ? "syncing"
        : hydrationGoalMl > 0
            ? `of ${formatLiters(hydrationGoalMl)} L`
            : "set goal";
   const hydrationMetaText = hydrationLoading
       ? "Syncing water"
       : hydrationGoalMl > 0
           ? `${hydrationProgress}% hydrated`
           : "Set your goal";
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

    const handleStepsPress = () => {
        navigation.navigate("StepCounterScreen");
    };
    const handleHydrationPress = () => {
        navigation.navigate("HydrationScreen");
    };
    const handleWorkoutPress = () => {
        navigation.navigate("WorkoutScreen");
    };
    const handleNutritionPress = () => {
        navigation.navigate("DiaryScreen");
    };
    const handleTaskChipPress = () => {
        onTabPress?.("Tasks");
    };
    const handleAdminOnboardingPress = () => {
        navigation.navigate("PreSignup");
    };
    const handleStartHerePress = () => tasksLeft > 0 ? onTabPress?.("Tasks") : handleWorkoutPress();
    const handleExplainPress = () => Alert.alert("Your progress, in plain language", "Calories are your daily energy target. Macros are protein, carbs, and fat. XP rewards consistency. Hydration tracks your water. Workouts record your training progress.", [{ text: "Got it" }]);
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
    const stepPercent = todaySteps != null && stepGoal > 0
        ? clampPercent((todaySteps / stepGoal) * 100)
        : 0;
    const stepValueText = todaySteps == null ? "--" : formatRoundedNumber(todaySteps);
    const stepGoalText = formatRoundedNumber(stepGoal);
   const stepMetaText = todaySteps == null
       ? "Open steps to sync"
       : `${Math.round(stepPercent)}% of goal`;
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
    const overviewMessages: ActivityOverviewMessage[] = [
        {
            key: "calories",
            icon: "restaurant-outline",
            title: calorieGoal > 0
                ? calorieBalance >= 0
                    ? `${formatRoundedNumber(calorieBalance)} kcal left today`
                    : `${formatRoundedNumber(Math.abs(calorieBalance))} kcal over target`
                : `${formatRoundedNumber(caloriesConsumed)} kcal taken today`,
            detail: calorieGoal > 0
                ? calorieBalance >= 0
                    ? "Use the remaining calories on meals that fix your macro gaps."
                    : "Keep the next meal lighter or add movement to balance the day."
                : "Set a calorie goal in the diary to get sharper guidance.",
            color: calorieGoal > 0 && calorieBalance < -150 ? colors.danger : colors.warning,
            progress: calorieGoal > 0
                ? clampPercent((caloriesConsumed / calorieGoal) * 100)
                : undefined,
            onPress: handleNutritionPress,
        },
        {
            key: "workout",
            icon: "barbell-outline",
            title: workoutDone
                ? `${formatRoundedNumber(workoutCaloriesBurned)} kcal burned in workout`
                : "No workout logged yet",
            detail: workoutDone
                ? `${workoutsToday.length} session${workoutsToday.length > 1 ? "s" : ""}, ${workoutMinutes} min completed today.`
                : "Start a short workout so today's overview has training burn too.",
            color: workoutDone ? colors.success : colors.danger,
            onPress: handleWorkoutPress,
        },
        {
            key: "steps",
            icon: "footsteps-outline",
            title: todaySteps == null
                ? "Steps not synced yet"
                : `${stepValueText} / ${stepGoalText} steps`,
            detail: todaySteps == null
                ? "Open the step counter once so Aurax.Fit can read today's steps."
                : stepPercent >= 100
                    ? "Step goal completed for today."
                    : `${formatRoundedNumber(Math.max(stepGoal - todaySteps, 0))} steps left to hit your goal.`,
            color: stepPercent >= 100 ? colors.success : colors.accent,
            progress: todaySteps == null ? undefined : stepPercent,
            onPress: handleStepsPress,
        },
        {
            key: "diet-focus",
            icon: topMacroShortfall?.key === "protein" ? "fitness-outline" : "nutrition-outline",
            title: topMacroShortfall
                ? `${topMacroShortfall.label} short by ${formatRoundedNumber(topMacroShortfall.goal - topMacroShortfall.value)}g`
                : "Macros look balanced",
            detail: topMacroShortfall
                ? topMacroShortfall.key === "protein"
                    ? "Add a protein-heavy meal or snack before the day ends."
                    : "Balance your next meal around this macro gap."
                : "Protein, carbs and fats are on track against your goals.",
            color: topMacroShortfall?.key === "protein" ? colors.danger : colors.success,
            onPress: handleNutritionPress,
        },
        {
            key: "hydration",
            icon: "water-outline",
            title: hydrationLoading
                ? "Water syncing"
                : hydration?.goalMl
                    ? `${hydrationProgress}% hydration done`
                    : "Set a water goal",
            detail: hydrationLoading
                ? "Checking today's water intake."
                : hydration?.goalMl
                    ? `${formatLiters(Math.max(hydration.goalMl - (hydration.intakeMl ?? 0), 0))} L left for today.`
                    : "Add a hydration goal so this message can guide you.",
            color: hydrationProgress >= 100 ? colors.success : colors.accent,
            progress: hydrationLoading || !hydration?.goalMl ? undefined : hydrationProgress,
            onPress: handleHydrationPress,
        },
    ];
    const visibleOverviewMessages = showMoreDashboard ? overviewMessages : overviewMessages.slice(0, 3);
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

                    {isAdmin ? (
                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={styles.adminOnboardingButton}
                            onPress={handleAdminOnboardingPress}
                        >
                            <Ionicons
                                name="albums-outline"
                                size={16}
                                color={colors.accent}
                            />
                            <Text style={styles.adminOnboardingButtonText}>
                                View onboarding
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                <View style={styles.heroCard}>
                    <View style={styles.heroTop}>
                        <View style={styles.heroCopy}>
                            <Text style={styles.heroEyebrow}>Today's Focus</Text>
                            <Text style={styles.heroTitle}>
                                {taskLoading ? "Syncing your day" : `${tasksLeft} Goals Left`}
                            </Text>
                            <Text style={styles.heroSubtitle}>
                                Blend training, meals, hydration, and habits into one clean streak.
                            </Text>
                        </View>

                        <CircularProgress
                            progress={taskPercent}
                            size={96}
                            strokeWidth={3}
                            progressColor={colors.accent}
                            trackColor={colors.border}
                        >
                            <Text style={styles.heroPercentText}>
                                {taskLoading ? "--" : `${taskPercent}%`}
                            </Text>
                            <Text style={styles.heroPercentLabel}>done</Text>
                        </CircularProgress>
                    </View>

                    <View style={styles.heroMetricRow}>
                        <InfoChip
                            icon="checkmark-done-circle"
                            label="tasks"
                            value={taskLoading ? "-- / --" : `${taskCompleted} / ${taskTotal}`}
                            color={colors.accent}
                            onPress={handleTaskChipPress}
                        />
                        <InfoChip
                            icon="flame"
                            label="remaining"
                            value={nutritionRemainingValue}
                            color={colors.warning}
                            onPress={handleNutritionPress}
                        />
                        <InfoChip
                            icon="water"
                            label="water"
                            value={hydrationIntakeText}
                            color={colors.accent}
                            onPress={handleHydrationPress}
                        />
                    </View>

                    <View style={styles.heroProgressTrack}>
                        <View style={[styles.heroProgressFill, { width: `${taskPercent}%` }]} />
                    </View>
                </View>

                <View style={styles.startHereCard}><View style={styles.startHereCopy}><Text style={styles.startHereEyebrow}>START HERE</Text><Text style={styles.startHereTitle}>{tasksLeft > 0 ? "Complete one small goal" : "Start your first workout"}</Text><Text style={styles.startHereSubtitle}>{tasksLeft > 0 ? "One completed goal is the easiest way to build momentum." : "A short session is enough to start tracking your progress."}</Text></View><TouchableOpacity style={styles.startHereButton} onPress={handleStartHerePress}><Text style={styles.startHereButtonText}>{tasksLeft > 0 ? "View goals" : "Start"}</Text><Ionicons name="arrow-forward" size={18} color={colors.onAccent} /></TouchableOpacity><TouchableOpacity onPress={handleExplainPress} accessibilityLabel="Explain Aurax progress"><Ionicons name="help-circle-outline" size={20} color={colors.accent} /></TouchableOpacity></View>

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
                    {planActivityLayout === "list" ? (
                        <View style={{ width: planActivityListCardWidth }}>
                            <BannerAdCard enabled />
                        </View>
                    ) : null}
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
                        <View style={styles.activityHeader}>
                            <View style={[styles.activityIconBox, { backgroundColor: colors.accentSoft }]}>
                                <Ionicons name="footsteps-outline" size={20} color={colors.accent} />
                            </View>
                            <Text style={styles.activityTitle} numberOfLines={1}>Steps</Text>
                        </View>

                        <View style={styles.stepsVisualRow}>
                            <View style={styles.stepsRingWrap}>
                                <CircularProgress
                                    progress={stepPercent}
                                    size={78}
                                    strokeWidth={3}
                                    progressColor={colors.accent}
                                    trackColor={colors.border}
                                >
                                    <Text style={styles.stepsValue}>{stepValueText}</Text>
                                    <Text style={styles.stepsGoal}>steps</Text>
                                </CircularProgress>
                            </View>

                            <View style={styles.stepsCopy}>
                                <Text style={styles.stepsCopyLabel}>Today</Text>
                                <Text style={styles.stepsCopyValue}>{stepValueText}</Text>
                                <Text style={styles.stepsTargetText}>Goal {stepGoalText}</Text>
                                <View style={styles.stepsProgressTrack}>
                                    <View style={[styles.stepsProgressFill, { width: `${stepPercent}%` }]} />
                                </View>
                            </View>
                        </View>

                        <View style={styles.activityFooter}>
                            <View style={styles.nutritionDiaryButton}>
                                <View style={styles.nutritionDiaryButtonIcon}>
                                    <Ionicons name="footsteps-outline" size={14} color={colors.inverseText} />
                                </View>
                                <Text style={styles.nutritionDiaryButtonText}>View steps</Text>
                            </View>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.86}
                        onPress={handleHydrationPress}
                        style={[
                            styles.activityCard,
                            styles.planActivitySurface,
                            planActivityLayout === "swipe"
                                ? styles.planActivityRailCard
                                : styles.planActivityListCard,
                            { width: planActivityLayout === "swipe" ? planActivityCardWidth : planActivityListCardWidth },
                        ]}
                    >
                        <View style={styles.activityHeader}>
                            <View style={[styles.activityIconBox, { backgroundColor: colors.accentSoft }]}>
                                <Ionicons name="water-outline" size={20} color={colors.accent} />
                            </View>
                            <Text style={styles.activityTitle} numberOfLines={1}>Hydration</Text>
                        </View>

                        <View style={styles.waterVisualRow}>
                            <View style={styles.activityBottleWrap}>
                                <HydrationBottle progress={hydrationProgress} />
                            </View>

                            <View style={styles.waterCopy}>
                                <Text style={styles.waterValue}>{hydrationIntakeText}</Text>
                                <Text style={styles.waterGoalText}>{hydrationGoalText}</Text>
                                <View style={styles.waterProgressTrack}>
                                    <View style={[styles.waterProgressFill, { width: `${hydrationProgress}%` }]} />
                                </View>
                            </View>
                        </View>

                        <View style={styles.activityFooter}>
                            <View style={styles.nutritionDiaryButton}>
                                <View style={styles.nutritionDiaryButtonIcon}>
                                    <Ionicons name="water-outline" size={14} color={colors.inverseText} />
                                </View>
                                <Text style={styles.nutritionDiaryButtonText}>Add water</Text>
                            </View>
                        </View>
                    </TouchableOpacity>
                </ScrollView>

                {planActivityLayout === "swipe" ? <BannerAdCard enabled /> : null}
                <BannerAdCard enabled />

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle} numberOfLines={1} ellipsizeMode="tail">
                            Activity Overview
                        </Text>

                        <View style={styles.overviewBadge}>
                            <Text style={styles.overviewBadgeText} numberOfLines={1} ellipsizeMode="tail">
                                Today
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
                        {visibleOverviewMessages.map((message) => (
                            <TouchableOpacity
                                key={message.key}
                                activeOpacity={0.86}
                                style={styles.overviewMessageRow}
                                onPress={message.onPress}
                                disabled={!message.onPress}
                            >
                                <View style={[styles.overviewMessageAccent, { backgroundColor: message.color }]} />
                                <View style={styles.overviewMessageInner}>
                                    <View style={[styles.overviewMessageIcon, { backgroundColor: `${message.color}1F` }]}>
                                        <Ionicons name={message.icon} size={18} color={message.color} />
                                    </View>
                                    <View style={styles.overviewMessageCopy}>
                                        <Text style={styles.overviewMessageTitle} numberOfLines={1} ellipsizeMode="tail">
                                            {message.title}
                                        </Text>
                                        {message.progress != null ? (
                                            <View style={styles.overviewMessageBarTrack}>
                                                <View
                                                    style={[
                                                        styles.overviewMessageBarFill,
                                                        {
                                                            width: `${clampPercent(message.progress)}%`,
                                                            backgroundColor: message.color,
                                                        },
                                                    ]}
                                                />
                                            </View>
                                        ) : null}
                                        <Text style={styles.overviewMessageDetail} numberOfLines={2} ellipsizeMode="tail">
                                            {message.detail}
                                        </Text>
                                    </View>
                                    {message.onPress ? (
                                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                                    ) : null}
                                </View>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}

