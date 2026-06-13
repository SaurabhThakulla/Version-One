import React from "react";
import {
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
import Svg, {
    Circle,
    Line,
    Path,
} from "react-native-svg";

import { styles } from "../../styling/Page/homeStyles";
import BannerAdCard from "../../components/ads/BannerAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { useAuthStore } from "../../store/authStore";
import { useHydrationQuery } from "../../hooks/queries/useHydrationQuery";
import { useNutritionSummaryQuery } from "../../hooks/queries/useFoodDiaryQuery";
import { useOverallTaskCompletionQuery } from "../../hooks/queries/useTasksQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { colors } from "../../styling/theme";

const STEPS_PERCENT = 42;

type NavigationProp = NativeStackNavigationProp<any>;

const formatLiters = (ml: number) => {
    const liters = ml / 1000;
    return Number.isInteger(liters) ? liters.toFixed(0) : liters.toFixed(1);
};

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const formatRoundedNumber = (value: number) => Math.round(value).toLocaleString();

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

function AvocadoIcon() {
    return (
        <View style={styles.avocadoWrap}>
            <View style={styles.avocadoLeaf} />
            <View style={styles.avocadoOuter}>
                <View style={styles.avocadoInner}>
                    <View style={styles.avocadoPit} />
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
                <Text style={styles.quickActionTitle}>{title}</Text>
                <Text style={styles.quickActionSubtitle}>{subtitle}</Text>
            </View>
        </TouchableOpacity>
    );
}

type InfoChipProps = {
    icon: IoniconName;
    label: string;
    value: string;
    color: string;
};

function InfoChip({
    icon,
    label,
    value,
    color,
}: InfoChipProps) {
    return (
        <View style={styles.infoChip}>
            <Ionicons name={icon} size={16} color={color} />
            <View>
                <Text style={styles.infoChipValue}>{value}</Text>
                <Text style={styles.infoChipLabel}>{label}</Text>
            </View>
        </View>
    );
}

export default function HomeScreen() {
    const navigation = useNavigation<NavigationProp>();
    const { width } = useWindowDimensions();
    const user = useAuthStore((state) => state.user);
    const token = useAuthStore((state) => state.token);
    const { isFreeUser } = useAdEligibility();
    const todayDate = getLocalDateKey();
    const hydrationQuery = useHydrationQuery();
    const nutritionSummaryQuery = useNutritionSummaryQuery(todayDate);
    const taskSummaryQuery = useOverallTaskCompletionQuery();
    const taskSummary = taskSummaryQuery.data;
    const hydration = hydrationQuery.data?.hydration ?? null;
    const nutrition = nutritionSummaryQuery.data;
    const taskTotal = taskSummary?.total ?? 0;
    const taskCompleted = taskSummary?.completed ?? 0;
    const taskLoading = taskSummaryQuery.isLoading;
    const hydrationLoading = hydrationQuery.isLoading;
    const nutritionLoading = nutritionSummaryQuery.isLoading;
    const fullName = user?.username || "User";
    const taskPercent = taskTotal > 0 ? Math.round((taskCompleted / taskTotal) * 100) : 0;
    const isCompactLayout = width < 380;
    const responsiveCardStyle = isCompactLayout ? styles.featureCardFull : undefined;
    const tasksLeft = Math.max(taskTotal - taskCompleted, 0);
    const caloriesConsumed = nutrition?.caloriesConsumed ?? 0;
    const calorieGoal = nutrition?.calorieGoal ?? 0;
    const caloriesRemaining = Math.max(calorieGoal - caloriesConsumed, 0);
    const formattedCaloriesRemaining = formatRoundedNumber(caloriesRemaining);
    const nutritionRemainingValue = nutritionLoading
        ? "--"
        : calorieGoal > 0
            ? `${formattedCaloriesRemaining} kcal`
            : "Set goal";
    const nutritionFeatureValue = nutritionLoading
        ? "--"
        : calorieGoal > 0
            ? formattedCaloriesRemaining
            : "No goal";
    const nutritionFeatureLabel = calorieGoal > 0 ? "kcal remaining" : "set calorie goal";
    const hydrationProgress = Math.max(0, Math.min(hydration?.progressPercent ?? 0, 100));
    const hydrationIntakeText = hydrationLoading ? "--" : `${formatLiters(hydration?.intakeMl ?? 0)} L`;
    const hydrationGoalText = hydrationLoading
        ? "syncing"
        : hydration?.goalMl
            ? `of ${formatLiters(hydration.goalMl)} L`
            : "set goal";
    const hydrationMetaText = hydrationLoading
        ? "Syncing water"
        : hydration?.goalMl
            ? `${hydrationProgress}% hydrated`
            : "Set your goal";

    useRefreshOnFocus(taskSummaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(hydrationQuery.refetch, Boolean(token));
    useRefreshOnFocus(nutritionSummaryQuery.refetch, Boolean(token));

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
    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
            >
                <View style={styles.greetingBlock}>
                    <Text style={styles.greetingEyebrow}>
                        Hey {fullName}
                    </Text>

                    <Text style={styles.greetingTitle}>
                        Let's crush your goals today
                    </Text>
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
                        />
                        <InfoChip
                            icon="flame"
                            label="remaining"
                            value={nutritionRemainingValue}
                            color={colors.warning}
                        />
                        <InfoChip
                            icon="water"
                            label="water"
                            value={hydrationIntakeText}
                            color={colors.accent}
                        />
                    </View>

                    <View style={styles.heroProgressTrack}>
                        <View style={[styles.heroProgressFill, { width: `${taskPercent}%` }]} />
                    </View>
                </View>

                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Plan</Text>
                    <Text style={styles.sectionHint}>Today</Text>
                </View>

                <View style={styles.featureGrid}>
                    <View
                        style={[styles.featureCard, styles.workoutFeatureCard, responsiveCardStyle]}
                    >
                        <View style={styles.featureBadgeDark}>
                            <Ionicons name="barbell-outline" size={14} color={colors.inverseText} />
                            <Text style={styles.featureBadgeDarkText}>Workout</Text>
                        </View>

                        <View style={styles.workoutFeatureBody}>
                            <Text style={styles.workoutFeatureSubtitle}>Choose your training focus</Text>
                            <Ionicons name="barbell-outline" size={54} color={colors.onAccent} />
                        </View>

                        <ActionButton
                            title="Start Workout"
                            variant="dark"
                            onPress={handleWorkoutPress}
                            style={styles.featureButton}
                        />
                    </View>

                    <View style={[styles.featureCard, styles.nutritionFeatureCard, responsiveCardStyle]}>
                        <View style={styles.featureBadge}>
                            <Ionicons name="leaf-outline" size={14} color={colors.accent} />
                            <Text style={styles.featureBadgeText}>Nutrition</Text>
                        </View>

                        <View style={styles.nutritionFeatureTop}>
                            <AvocadoIcon />
                        </View>
                        <View style={styles.nutritionFeatureCopy}>
                            <Text style={styles.nutritionFeatureValue}>{nutritionFeatureValue}</Text>
                            <Text style={styles.nutritionFeatureLabel}>{nutritionFeatureLabel}</Text>
                        </View>
                        <View style={styles.macroStrip}>
                            <View style={[styles.macroStripPart, styles.macroProtein]} />
                            <View style={[styles.macroStripPart, styles.macroCarbs]} />
                            <View style={[styles.macroStripPart, styles.macroFats]} />
                        </View>

                        <ActionButton
                            title="Open Diary"
                            variant="outline"
                            onPress={handleNutritionPress}
                            style={styles.featureButton}
                        />
                    </View>
                </View>

                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Activity</Text>
                    <Text style={styles.sectionHint}>Live</Text>
                </View>

                <View style={styles.activityGrid}>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={[
                            styles.activityCard,
                            isCompactLayout && styles.activityCardFull,
                        ]}
                        onPress={handleStepsPress}
                    >
                        <View style={styles.activityHeader}>
                            <View style={[styles.activityIconBox, { backgroundColor: colors.accentSoft }]}>
                                <Ionicons name="footsteps-outline" size={20} color={colors.accent} />
                            </View>
                            <Text style={styles.activityTitle}>Steps</Text>
                        </View>

                        <View style={styles.stepsMiniWrap}>
                            <CircularProgress
                                progress={STEPS_PERCENT}
                                size={88}
                                strokeWidth={3}
                                progressColor={colors.accent}
                                trackColor={colors.border}
                            >
                                <Text style={styles.stepsValue}>840</Text>
                                <Text style={styles.stepsGoal}>/ 2000</Text>
                            </CircularProgress>
                        </View>

                        <View style={styles.activityFooter}>
                            <Text style={styles.activityMeta}>42% of goal</Text>
                            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.86}
                        onPress={handleHydrationPress}
                        style={[
                            styles.activityCard,
                            isCompactLayout && styles.activityCardFull,
                        ]}
                    >
                        <View style={styles.activityHeader}>
                            <View style={[styles.activityIconBox, { backgroundColor: colors.accentSoft }]}>
                                <Ionicons name="water-outline" size={20} color={colors.accent} />
                            </View>
                            <Text style={styles.activityTitle}>Hydration</Text>
                        </View>

                        <View style={styles.waterVisualRow}>
                            <View style={styles.activityBottleWrap}>
                                <View style={styles.activityBottleNeck} />
                                <View style={styles.activityBottleShell}>
                                    <View style={[styles.activityBottleFill, { height: `${hydrationProgress}%` }]} />
                                    <View style={styles.activityBottleShine} />
                                </View>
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
                            <Text style={styles.activityMeta}>{hydrationMetaText}</Text>
                            <Ionicons name="add-circle-outline" size={16} color={colors.accent} />
                        </View>
                    </TouchableOpacity>
                </View>

                {isFreeUser ? (
                    <BannerAdCard enabled={isFreeUser} />
                ) : (
                <View style={styles.qrCard}>
                    <View style={styles.qrIconBox}>
                        <Ionicons name="scan-outline" size={24} color={colors.accent} />
                    </View>

                    <View style={styles.qrCopy}>
                        <Text style={styles.qrTitle}>QR Check-in</Text>
                        <Text style={styles.qrSubtitle}>
                            Scan your gym or meal QR to auto-log tasks.
                        </Text>
                    </View>

                    <ActionButton title="Scan Now" variant="accent" />
                </View>
                )}

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>
                            Activity Overview
                        </Text>

                        <View style={styles.chartTabs}>
                            <View style={styles.chartTabActive}>
                                <Text style={styles.chartTabActiveText}>W</Text>
                            </View>

                            <Text style={styles.chartTabText}>M</Text>
                            <Text style={styles.chartTabText}>Y</Text>
                        </View>
                    </View>

                    <View style={styles.chartWrap}>
                        <Svg
                            width="100%"
                            height="130"
                            viewBox="0 0 330 130"
                            preserveAspectRatio="none"
                        >
                            <Line
                                x1="0"
                                y1="115"
                                x2="330"
                                y2="115"
                                stroke={colors.border}
                                strokeWidth="1"
                            />

                            <Path
                                d="M10 100 C 38 84, 54 62, 80 68 C 106 74, 124 82, 148 62 C 172 42, 198 58, 222 64 C 246 70, 264 42, 292 54 C 308 61, 318 66, 326 68 L 326 115 L 10 115 Z"
                                fill={colors.accentSoft}
                            />

                            <Path
                                d="M10 100 C 38 84, 54 62, 80 68 C 106 74, 124 82, 148 62 C 172 42, 198 58, 222 64 C 246 70, 264 42, 292 54 C 308 61, 318 66, 326 68"
                                fill="none"
                                stroke={colors.accent}
                                strokeWidth="3"
                                strokeLinecap="round"
                            />

                            <Circle cx="264" cy="52" r="5" fill={colors.accent} />
                        </Svg>
                    </View>

                    <View style={styles.daysRow}>
                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                            <Text
                                key={day}
                                style={day === "Sat" ? styles.activeDayText : styles.dayText}
                            >
                                {day}
                            </Text>
                        ))}
                    </View>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
