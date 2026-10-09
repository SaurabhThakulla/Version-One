import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { styles } from "../../styling/Page/homeStyles";
import BannerAdCard from "../../components/ads/BannerAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useAuthStore } from "../../store/authStore";
import { useHomeSummaryQuery } from "../../hooks/queries/useHomeSummaryQuery";
import {
    useChallengesQuery,
    useClaimChallengeMutation,
} from "../../hooks/queries/useChallengesQuery";
import type { Challenge, ChallengeCadence } from "../../api/challenges";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { colors } from "../../styling/theme";
import type { MainTabKey } from "../../types/types";
import { logAnalyticsEvent } from "../../services/analytics";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../types/types";
import { useStartEmptyWorkout } from "../../hooks/useStartEmptyWorkout";

// What a first workout's quick-log box starts with: edited or replaced by the
// user before sending, or sent as it is.
const FIRST_WORKOUT_EXAMPLE = "bench press 3x10 40kg";

const workoutAthleteImage = require("../../../assets/workout-athlete.png");
const nutritionBowlImage = require("../../../assets/nutrition-bowl.webp");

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
    const { width } = useWindowDimensions();
    const user = useAuthStore((state) => state.user);
    const token = useAuthStore((state) => state.accessToken);
    const { isPremiumUser } = useAdEligibility();
    const todayDate = getLocalDateKey();
    const homeSummaryQuery = useHomeSummaryQuery(todayDate);
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const challengesQuery = useChallengesQuery(todayDate);
    const claimChallengeMutation = useClaimChallengeMutation(todayDate);
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const startEmptyWorkout = useStartEmptyWorkout();
    // Shown until the first workout is finished: the shortest way from a new
    // account to something logged.
    const hasNoWorkoutsYet = workoutHistoryQuery.isSuccess
        && (workoutHistoryQuery.data?.sessions?.length ?? 0) === 0;
    // Replaying onboarding is for reviewing it, so only admins and dev builds see it.
    const canReviewOnboarding = __DEV__ || user?.role === "admin";
    const [currentTime, setCurrentTime] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 60_000);
        return () => clearInterval(timer);
    }, []);
    const [planActivityLayout, setPlanActivityLayout] = useState<PlanActivityLayout>("list");
    const nutrition = homeSummaryQuery.data?.nutrition;
    const nutritionLoading = homeSummaryQuery.isLoading && !nutrition;
    const homeHasCachedData = Boolean(homeSummaryQuery.data);
    const showHomeError = homeSummaryQuery.isError;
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
    useRefreshOnFocus(homeSummaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(workoutHistoryQuery.refetch, Boolean(token));
    // A workout or scan finished on another screen can complete a challenge, so
    // the collect buttons (and the Home tab's dot) need the fresh state.
    useRefreshOnFocus(challengesQuery.refetch, Boolean(token));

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
        ]);
    };

    const handleWorkoutPress = () => {
        onTabPress?.("Workout");
    };
    const handleNutritionPress = () => {
        onTabPress?.("Meal");
    };
    const workoutsToday = (workoutHistoryQuery.data?.sessions ?? []).filter((session) => {
        const reference = session.finishedAt ?? session.startedAt;
        return reference ? getLocalDateKey(new Date(reference)) === todayDate : false;
    });
    const workoutMinutes = workoutsToday.reduce(
        (sum, session) => sum + (session.durationMinutes || 0),
        0
    );
    const workoutDone = workoutsToday.length > 0;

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

                    {canReviewOnboarding ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="View the onboarding screens"
                            hitSlop={8}
                            style={styles.reviewOnboardingLink}
                            onPress={() => navigation.navigate("PreSignup", { adminEntry: true })}
                        >
                            <Ionicons name="eye-outline" size={14} color={colors.accent} />
                            <Text style={styles.reviewOnboardingText}>View onboarding</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                {hasNoWorkoutsYet ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Log your first workout"
                        activeOpacity={0.88}
                        disabled={startEmptyWorkout.isStarting}
                        style={styles.firstWorkoutCard}
                        onPress={() => {
                            void logAnalyticsEvent("first_workout_prompt_tapped");
                            void startEmptyWorkout.start({ quickLogPrefill: FIRST_WORKOUT_EXAMPLE });
                        }}
                    >
                        <View style={styles.firstWorkoutIcon}>
                            <Ionicons name="flash" size={20} color={colors.onAccent} />
                        </View>
                        <View style={styles.firstWorkoutCopy}>
                            <Text style={styles.firstWorkoutTitle}>Log your first workout</Text>
                            <Text style={styles.firstWorkoutSubtitle}>
                                Type it like "{FIRST_WORKOUT_EXAMPLE}" and you are done.
                            </Text>
                        </View>
                        {startEmptyWorkout.isStarting ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <Ionicons name="arrow-forward" size={20} color={colors.onAccent} />
                        )}
                    </TouchableOpacity>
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
                            icon="barbell"
                            label="workout"
                            value={workoutDone ? `${workoutMinutes} min` : "--"}
                            color={colors.accent}
                            onPress={handleWorkoutPress}
                        />
                    </View>

                    <View style={styles.heroProgressTrack}>
                        <View style={[styles.heroProgressFill, { width: `${nutritionPercent}%` }]} />
                    </View>
                </View>

                <BannerAdCard enabled={!isPremiumUser} />

                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Your Plan</Text>
                    <View style={styles.layoutToggle} accessibilityRole="tablist" accessibilityLabel="Plan layout">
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
