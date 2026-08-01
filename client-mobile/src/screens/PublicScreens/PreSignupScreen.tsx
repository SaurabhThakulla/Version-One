import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Linking, Platform, ScrollView, StatusBar, Text, TouchableOpacity, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as StoreReview from "expo-store-review";
import { Camera } from "expo-camera";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RootStackParamList } from "../../types/types";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { logAnalyticsEvent } from "../../services/analytics";
import { saveLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { requestStepReadPermission } from "../../services/health/healthConnectSteps";
import { colors, createThemedStyles, fonts, getStatusBarStyle, radii } from "../../styling/theme";
import type { ColorScheme } from "../../styling/theme";

const appLogo = require("../../../assets/logo.png");
const nutritionBowlImage = require("../../../assets/nutrition-bowl.webp");
const onboardingCategoryTasksImage = require("../../../assets/onboarding-habits.webp");
const onboardingQuickActionImage = require("../../../assets/onboarding-quick-action.webp");
const onboardingMealImage = require("../../../assets/onboarding-meal.webp");
const onboardingStepsImage = require("../../../assets/onboarding-steps.webp");
const onboardingWorkoutImage = require("../../../assets/onboarding-workout.webp");
const PICKER_ITEM_HEIGHT = 44;
const PICKER_VISIBLE_ITEMS = 5;
const INCHES_PER_CM = 1 / 2.54;
const POUNDS_PER_KG = 2.2046226218;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type PreSignupRouteProp = RouteProp<RootStackParamList, "PreSignup">;
type MeasurementSystem = "metric" | "us";
type StepKey =
    | "themePreference"
    | "welcome"
    | "sex"
    | "age"
    | "goal"
    | "height"
    | "weight"
    | "activity"
    | "fitness"
    | "workouts"
    | "diet"
    | "tracking"
    | "challenge"
    | "usedApps"
    | "frustration"
    | "whyAuraFix"
    | "workoutShowcase"
    | "stepsShowcase"
    | "hydrationShowcase"
    | "habitsShowcase"
    | "permissions"
    | "reviews"
    | "building"
    | "ready";
type GoalKey = "loseFat" | "gainMuscle" | "strength" | "healthy" | "endurance";
type SexKey = "male" | "female" | "prefer not to say";
type ActivityKey = "sedentary" | "light" | "moderate" | "very";
type FitnessLevelKey = "beginner" | "intermediate" | "advanced";
type WorkoutTypeKey =
    | "strengthTraining"
    | "cardio"
    | "yoga"
    | "calisthenics"
    | "homeWorkouts"
    | "bodyweightTraining"
    | "running"
    | "cycling"
    | "hiit"
    | "swimming"
    | "justGettingStarted";
type DietKey = "noPreference" | "vegetarian" | "vegan" | "highProtein" | "keto" | "lowCarb" | "intermittentFasting";
type TrackingPreferenceKey = "workouts" | "nutrition" | "water" | "weight" | "habits" | "steps" | "sleep";
type ChallengeKey = "consistency" | "time" | "mealPlanning" | "motivation" | "buildingMuscle" | "losingFat";
type FrustrationKey = "complicated" | "expensive" | "missingFeatures" | "consistency" | "motivation";
type IconName = keyof typeof Ionicons.glyphMap;
type ProductShowcaseKey = "workoutShowcase" | "stepsShowcase" | "hydrationShowcase" | "habitsShowcase";
type ProductShowcase = {
    label: string;
    title: string;
    subtitle: string;
    image: ImageSourcePropType;
    icon: IconName;
    metric: string;
    metricLabel: string;
    chips: string[];
};
type ProductShowcaseVisual = {
    progress: number;
    heroCopy: string;
    rows: Array<{ icon: IconName; label: string; value: string }>;
    bars: number[];
};

const steps: StepKey[] = [
    "themePreference",
    "welcome",
    "sex",
    "age",
    "goal",
    "height",
    "weight",
    "activity",
    "whyAuraFix",
    "workoutShowcase",
    "stepsShowcase",
    "hydrationShowcase",
    "habitsShowcase",
    "permissions",
    "reviews",
    "building",
    "ready",
];

function getVisibleSteps() {
    return steps;
}

const themeOptions: Array<{ key: ColorScheme; title: string; subtitle: string; icon: IconName }> = [
    { key: "dark", title: "Dark Mode", subtitle: "A focused black interface", icon: "moon-outline" },
    { key: "light", title: "Light Mode", subtitle: "A clean bright interface", icon: "sunny-outline" },
];

const sexOptions: Array<{ key: SexKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "male", title: "Male", subtitle: "Used only for calorie estimates", icon: "male-outline" },
    { key: "female", title: "Female", subtitle: "Used only for calorie estimates", icon: "female-outline" },
    { key: "prefer not to say", title: "Prefer not to say", subtitle: "Use a balanced estimate", icon: "person-outline" },
];

const goals: Array<{ key: GoalKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "loseFat", title: "Lose Fat", subtitle: "Lean habits and steady nutrition", icon: "flame-outline" },
    { key: "gainMuscle", title: "Gain Muscle", subtitle: "Protein and progressive training", icon: "barbell-outline" },
    { key: "strength", title: "Build Strength", subtitle: "Lift better and track progress", icon: "flash-outline" },
    { key: "healthy", title: "Stay Healthy", subtitle: "Simple routines that last", icon: "heart-outline" },
    { key: "endurance", title: "Improve Endurance", subtitle: "Cardio, stamina, and recovery", icon: "pulse-outline" },
];

const dietOptions: Array<{ key: DietKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "noPreference", title: "No Preference", subtitle: "Balanced recommendations", icon: "restaurant-outline" },
    { key: "vegetarian", title: "Vegetarian", subtitle: "Plant-forward meals", icon: "leaf-outline" },
    { key: "vegan", title: "Vegan", subtitle: "Fully plant-based", icon: "flower-outline" },
    { key: "highProtein", title: "High Protein", subtitle: "Recovery and muscle support", icon: "barbell-outline" },
    { key: "keto", title: "Keto", subtitle: "Low carb, higher fat", icon: "egg-outline" },
    { key: "lowCarb", title: "Low Carb", subtitle: "Controlled carb intake", icon: "nutrition-outline" },
    { key: "intermittentFasting", title: "Intermittent Fasting", subtitle: "Eating window support", icon: "time-outline" },
];

const activityOptions: Array<{ key: ActivityKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "sedentary", title: "Not active", subtitle: "Mostly sitting day to day", icon: "desktop-outline" },
    { key: "light", title: "Lightly Active", subtitle: "Walks or light movement", icon: "walk-outline" },
    { key: "moderate", title: "Moderately Active", subtitle: "Training a few days per week", icon: "accessibility-outline" },
    { key: "very", title: "Very Active", subtitle: "Hard training or active work", icon: "barbell-outline" },
];

const fitnessLevelOptions: Array<{ key: FitnessLevelKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "beginner", title: "Beginner", subtitle: "Building the routine", icon: "sparkles-outline" },
    { key: "intermediate", title: "Intermediate", subtitle: "Consistent and improving", icon: "trending-up-outline" },
    { key: "advanced", title: "Advanced", subtitle: "Structured training already", icon: "trophy-outline" },
];

const workoutTypeOptions: Array<{ key: WorkoutTypeKey; title: string; icon: IconName }> = [
    { key: "strengthTraining", title: "Strength Training", icon: "barbell-outline" },
    { key: "cardio", title: "Cardio", icon: "pulse-outline" },
    { key: "yoga", title: "Yoga", icon: "body-outline" },
    { key: "calisthenics", title: "Calisthenics", icon: "accessibility-outline" },
    { key: "homeWorkouts", title: "Home Workouts", icon: "home-outline" },
    { key: "bodyweightTraining", title: "Bodyweight Training", icon: "fitness-outline" },
    { key: "running", title: "Running", icon: "walk-outline" },
    { key: "cycling", title: "Cycling", icon: "bicycle-outline" },
    { key: "hiit", title: "HIIT", icon: "timer-outline" },
    { key: "swimming", title: "Swimming", icon: "water-outline" },
    { key: "justGettingStarted", title: "Just Getting Started", icon: "flag-outline" },
];

const trackingOptions: Array<{ key: TrackingPreferenceKey; title: string; icon: IconName; comingSoon?: boolean }> = [
    { key: "workouts", title: "Workouts", icon: "barbell-outline" },
    { key: "nutrition", title: "Nutrition", icon: "restaurant-outline" },
    { key: "water", title: "Water", icon: "water-outline" },
    { key: "weight", title: "Weight", icon: "scale-outline" },
    { key: "habits", title: "Habits", icon: "calendar-outline" },
    { key: "steps", title: "Steps", icon: "footsteps-outline" },
    { key: "sleep", title: "Sleep", icon: "moon-outline", comingSoon: true },
];

const challengeOptions: Array<{ key: ChallengeKey; title: string; icon: IconName }> = [
    { key: "consistency", title: "Staying Consistent", icon: "bar-chart-outline" },
    { key: "time", title: "Finding Time", icon: "calendar-outline" },
    { key: "mealPlanning", title: "Meal Planning", icon: "restaurant-outline" },
    { key: "motivation", title: "Motivation", icon: "sparkles-outline" },
    { key: "buildingMuscle", title: "Building Muscle", icon: "barbell-outline" },
    { key: "losingFat", title: "Losing Fat", icon: "flame-outline" },
];

const frustrationOptions: Array<{ key: FrustrationKey; title: string; icon: IconName }> = [
    { key: "complicated", title: "Too complicated", icon: "git-branch-outline" },
    { key: "expensive", title: "Too expensive", icon: "card-outline" },
    { key: "missingFeatures", title: "Missing features", icon: "construct-outline" },
    { key: "consistency", title: "Hard to stay consistent", icon: "repeat-outline" },
    { key: "motivation", title: "Did not keep me motivated", icon: "battery-dead-outline" },
];

const auraFeatureCards: Array<{ title: string; subtitle: string; icon: IconName }> = [
    { title: "Home & Gym Workouts", subtitle: "Train wherever your day fits", icon: "barbell-outline" },
    { title: "Nutrition Tracking", subtitle: "Calories and macros without clutter", icon: "restaurant-outline" },
    { title: "Meal Scanner", subtitle: "Scan meals and log faster", icon: "scan-outline" },
    { title: "Hydration Tracking", subtitle: "Daily water goals that stay visible", icon: "water-outline" },
    { title: "Habit Builder", subtitle: "Small routines with clear streaks", icon: "calendar-outline" },
    { title: "Progress Analytics", subtitle: "See what is actually improving", icon: "analytics-outline" },
    { title: "Offline Support", subtitle: "Keep logging when signal drops", icon: "cloud-offline-outline" },
];

const comparisonPlans = [
    { name: "Fitness", detail: "app" },
    { name: "Nutrition", detail: "app" },
    { name: "Habits", detail: "app" },
    { name: "Aurax", detail: "Starter", tier: "starter" as const },
    { name: "Aurax", detail: "Premium", tier: "premium" as const },
];

const planComparisonRows: Array<{
    feature: string;
    icon: IconName;
    values: [string, string, string, string, string];
}> = [
    { feature: "AI meal scan", icon: "sparkles-outline", values: ["—", "Paid", "—", "2/day", "10/day"] },
    { feature: "Workout tracking", icon: "barbell-outline", values: ["Yes", "Limited", "—", "Yes", "Yes"] },
    { feature: "Food diary & macros", icon: "restaurant-outline", values: ["—", "Yes", "—", "Yes", "Yes"] },
    { feature: "Barcode food scan", icon: "barcode-outline", values: ["—", "Premium", "—", "Yes", "Yes"] },
    { feature: "Hydration tracking", icon: "water-outline", values: ["Limited", "Yes", "Limited", "Yes", "Yes"] },
    { feature: "Habit & goal tracking", icon: "checkbox-outline", values: ["—", "—", "Yes", "Yes", "Yes"] },
    { feature: "Step tracking", icon: "footsteps-outline", values: ["Yes", "Limited", "Limited", "Yes", "Yes"] },
    { feature: "Progress insights", icon: "analytics-outline", values: ["Basic", "Basic", "Basic", "30 days", "Extended"] },
    { feature: "Offline logging", icon: "cloud-offline-outline", values: ["Limited", "Premium", "Yes", "Online", "Yes"] },
    { feature: "Ad experience", icon: "eye-off-outline", values: ["Varies", "Varies", "Varies", "Supported", "Ad-free"] },
    { feature: "All-in-one dashboard", icon: "grid-outline", values: ["—", "—", "—", "Yes", "Yes"] },
    { feature: "Community & rewards", icon: "people-outline", values: ["Limited", "Limited", "—", "Yes", "Yes"] },
];

const reviewCards: Array<{ name: string; meta: string; quote: string; rating: string }> = [
    { name: "Saurabh Thakulla", meta: "Aurax Fit user", quote: "Aurax Fit keeps workouts, meals, water, and habits simple enough to use every day.", rating: "4.9" },
];

const buildingProgressTexts = [
    "Analyzing your goals...",
    "Creating your workout plan...",
    "Preparing nutrition recommendations...",
    "Personalizing habits...",
    "Almost ready...",
];

const productShowcases: Record<ProductShowcaseKey, ProductShowcase> = {
    workoutShowcase: {
        label: "Habits and goals",
        title: "Organize your goals",
        subtitle: "Manage habits, daily tasks, and priorities in one place so you stay consistent.",
        image: onboardingCategoryTasksImage,
        icon: "checkbox-outline",
        metric: "4",
        metricLabel: "daily habits",
        chips: ["Habits", "Daily goals", "Progress"],
    },
    stepsShowcase: {
        label: "Meal logging",
        title: "Log meals in seconds",
        subtitle: "Search any meal and quickly record calories, macros, and your nutrition progress.",
        image: onboardingMealImage,
        icon: "restaurant-outline",
        metric: "AI",
        metricLabel: "estimates",
        chips: ["Calories", "Macros", "Nutrition"],
    },
    hydrationShowcase: {
        label: "Workout tracking",
        title: "Track every workout",
        subtitle: "Log sets, reps, weight, and progress through every workout with ease.",
        image: onboardingWorkoutImage,
        icon: "barbell-outline",
        metric: "100%",
        metricLabel: "tracked progress",
        chips: ["Sets", "Reps", "Progress"],
    },
    habitsShowcase: {
        label: "Steps tracking",
        title: "Steps tracking",
        subtitle: "Track steps, distance, calories, and daily progress from your activity screen.",
        image: onboardingStepsImage,
        icon: "footsteps-outline",
        metric: "10k",
        metricLabel: "daily goal",
        chips: ["Goal", "Distance", "Insights"],
    },
};

const productShowcaseVisuals: Record<ProductShowcaseKey, ProductShowcaseVisual> = {
    workoutShowcase: {
        progress: 72,
        heroCopy: "Home and gym sessions stay organized.",
        rows: [
            { icon: "barbell-outline", label: "Workout", value: "Strength" },
            { icon: "time-outline", label: "Duration", value: "45 min" },
            { icon: "trending-up-outline", label: "Progress", value: "On track" },
        ],
        bars: [54, 78, 66, 92],
    },
    stepsShowcase: {
        progress: 64,
        heroCopy: "Daily movement becomes easy to follow.",
        rows: [
            { icon: "footsteps-outline", label: "Steps", value: "6,420" },
            { icon: "flag-outline", label: "Goal", value: "8k" },
            { icon: "flame-outline", label: "Streak", value: "3 days" },
        ],
        bars: [45, 62, 74, 58],
    },
    hydrationShowcase: {
        progress: 74,
        heroCopy: "Quick water logs with clear goal progress.",
        rows: [
            { icon: "water-outline", label: "Logged", value: "2.6L" },
            { icon: "add-circle-outline", label: "Quick add", value: "+250ml" },
            { icon: "flag-outline", label: "Goal", value: "3.5L" },
        ],
        bars: [52, 70, 86, 74],
    },
    habitsShowcase: {
        progress: 86,
        heroCopy: "Small wins stack into consistent routines.",
        rows: [
            { icon: "checkmark-circle-outline", label: "Done", value: "5 tasks" },
            { icon: "calendar-outline", label: "Habits", value: "3/5" },
            { icon: "flame-outline", label: "Streak", value: "7d" },
        ],
        bars: [78, 82, 68, 94],
    },
};

function AuraxFitLogo() {
    return (
        <View style={styles.logoRow}>
            <Image source={appLogo} style={styles.logoImage} resizeMode="contain" />
            <Text style={styles.logoText}>Aurax</Text>
            <Text style={styles.logoAccent}>.Fit</Text>
        </View>
    );
}

function StepRail({ currentStep, visibleSteps }: { currentStep: StepKey; visibleSteps: StepKey[] }) {
    const index = Math.max(0, visibleSteps.indexOf(currentStep));

    return (
        <View style={styles.railWrap}>
            <View style={styles.railTrack}>
                {visibleSteps.map((step, itemIndex) => (
                    <View
                        key={step}
                        style={[
                            styles.railSegment,
                            itemIndex <= index && styles.railSegmentFilled,
                            itemIndex === index && styles.railSegmentActive,
                        ]}
                    />
                ))}
            </View>
        </View>
    );
}

function StepHeader({ index, label, title, subtitle }: { index: number; label: string; title: string; subtitle?: string }) {
    return (
        <View style={styles.headerBlock}>
            <View style={styles.eyebrowRow}>
                <Text style={styles.eyebrow}>{label}</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
    );
}

function SelectCheck({ selected }: { selected: boolean }) {
    return (
        <View style={[styles.checkCircle, selected && styles.checkCircleSelected]}>
            {selected ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
        </View>
    );
}

function ProductPhoneMockup({
    showcase,
    visual,
}: {
    showcase: ProductShowcase;
    visual: ProductShowcaseVisual;
}) {
    return (
        <View style={styles.productPhoneShell}>
            <View style={styles.productPhoneSideButtonLeft} />
            <View style={styles.productPhoneSideButtonRight} />
            <View style={styles.productPhoneScreen}>
                <View style={styles.productPhoneStatus}>
                    <Text style={styles.productPhoneTime}>12:56</Text>
                    <View style={styles.productPhoneSignal}>
                        <View style={styles.productPhoneSignalBar} />
                        <View style={[styles.productPhoneSignalBar, styles.productPhoneSignalBarTall]} />
                        <View style={styles.productPhoneBattery} />
                    </View>
                </View>
                <View style={styles.productPhoneNotch} />

                <View style={styles.productPhoneHeader}>
                    <View style={styles.productPhoneIcon}>
                        <Ionicons name={showcase.icon} size={18} color={colors.accent} />
                    </View>
                    <View style={styles.productPhoneHeaderCopy}>
                        <Text style={styles.productPhoneBrand}>Aurax Fit</Text>
                        <Text style={styles.productPhoneTitle} numberOfLines={1}>
                            {showcase.label}
                        </Text>
                    </View>
                </View>

                <View style={styles.productPhoneHero}>
                    <View style={styles.productPhoneHeroTop}>
                        <View>
                            <Text style={styles.productPhoneMetricValue}>{showcase.metric}</Text>
                            <Text style={styles.productPhoneMetricLabel}>{showcase.metricLabel}</Text>
                        </View>
                        <View style={styles.productPhoneRing}>
                            <Text style={styles.productPhoneRingText}>{visual.progress}%</Text>
                        </View>
                    </View>
                    <View style={styles.productPhoneProgressTrack}>
                        <View style={[styles.productPhoneProgressFill, { width: `${visual.progress}%` }]} />
                    </View>
                    <Text style={styles.productPhoneHeroCopy}>{visual.heroCopy}</Text>
                </View>

                <View style={styles.productPhoneRows}>
                    {visual.rows.map((row) => (
                        <View key={row.label} style={styles.productPhoneRow}>
                            <View style={styles.productPhoneRowIcon}>
                                <Ionicons name={row.icon} size={12} color={colors.accent} />
                            </View>
                            <View style={styles.productPhoneRowCopy}>
                                <Text style={styles.productPhoneRowLabel}>{row.label}</Text>
                                <Text style={styles.productPhoneRowValue}>{row.value}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                <View style={styles.productPhoneBarChart}>
                    {visual.bars.map((height, barIndex) => (
                        <View key={`${showcase.label}-${barIndex}`} style={styles.productPhoneBarSlot}>
                            <View style={[styles.productPhoneBar, { height: `${height}%` }]} />
                        </View>
                    ))}
                </View>

                <View style={styles.productPhoneChips}>
                    {showcase.chips.map((chip) => (
                        <View key={chip} style={styles.productPhoneChip}>
                            <Text style={styles.productPhoneChipText}>{chip}</Text>
                        </View>
                    ))}
                </View>
            </View>
        </View>
    );
}

function OptionRow({
    icon,
    title,
    subtitle,
    selected,
    onPress,
}: {
    icon: IconName;
    title: string;
    subtitle?: string;
    selected: boolean;
    onPress: () => void;
}) {
    const selection = useRef(new Animated.Value(selected ? 1 : 0)).current;

    useEffect(() => {
        Animated.spring(selection, {
            toValue: selected ? 1 : 0,
            damping: 18,
            stiffness: 240,
            mass: 0.7,
            useNativeDriver: true,
        }).start();
    }, [selected, selection]);

    const scale = selection.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 1.012],
    });

    return (
        <Animated.View style={{ transform: [{ scale }] }}>
            <TouchableOpacity style={[styles.optionCard, selected && styles.optionSelected]} onPress={onPress} activeOpacity={0.86}>
                <Text style={[styles.optionTitle, selected && styles.optionTitleSelected]}>{title}</Text>
            </TouchableOpacity>
        </Animated.View>
    );
}

function MeasurementSystemToggle({
    value,
    onChange,
}: {
    value: MeasurementSystem;
    onChange: (value: MeasurementSystem) => void;
}) {
    const options: Array<{ value: MeasurementSystem; label: string; detail: string }> = [
        { value: "metric", label: "Metric", detail: "cm & kg" },
        { value: "us", label: "US", detail: "ft/in & lb" },
    ];

    return (
        <View style={styles.measurementToggle} accessibilityRole="radiogroup">
            {options.map((option) => {
                const selected = option.value === value;

                return (
                    <TouchableOpacity
                        key={option.value}
                        activeOpacity={0.84}
                        style={[styles.measurementToggleOption, selected && styles.measurementToggleOptionSelected]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => onChange(option.value)}
                    >
                        <Text style={[styles.measurementToggleLabel, selected && styles.measurementToggleLabelSelected]}>
                            {option.label}
                        </Text>
                        <Text style={[styles.measurementToggleDetail, selected && styles.measurementToggleDetailSelected]}>
                            {option.detail}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

const formatHeightInches = (totalInches: number) =>
    `${Math.floor(totalInches / 12)} ft ${totalInches % 12} in`;

function MetricStepper({
    label,
    value,
    unit,
    min,
    max,
    onChange,
    formatValue,
}: {
    label: string;
    value: number;
    unit: string;
    min: number;
    max: number;
    onChange: (value: number) => void;
    formatValue?: (value: number) => string;
}) {
    const pickerRef = useRef<ScrollView>(null);
    const values = useMemo(() => {
        return Array.from({ length: max - min + 1 }, (_item, index) => min + index);
    }, [max, min]);
    const selectedIndex = Math.max(0, Math.min(values.length - 1, value - min));
    const verticalPadding = ((PICKER_VISIBLE_ITEMS - 1) / 2) * PICKER_ITEM_HEIGHT;

    useEffect(() => {
        pickerRef.current?.scrollTo({
            y: selectedIndex * PICKER_ITEM_HEIGHT,
            animated: false,
        });
    }, [selectedIndex]);

    const commitScrollValue = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const nextIndex = Math.max(
            0,
            Math.min(values.length - 1, Math.round(event.nativeEvent.contentOffset.y / PICKER_ITEM_HEIGHT))
        );
        const nextValue = values[nextIndex] ?? value;

        if (nextValue !== value) {
            onChange(nextValue);
        }
    };

    return (
        <View style={styles.metricCard}>
            <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>{label}</Text>
                <Text style={styles.metricSelectedValue}>
                    {formatValue ? formatValue(value) : value}
                    {unit ? <Text style={styles.metricUnit}> {unit}</Text> : null}
                </Text>
            </View>
            <View style={styles.pickerFrame}>
                <View pointerEvents="none" style={styles.pickerCenterBand} />
                <ScrollView
                    ref={pickerRef}
                    showsVerticalScrollIndicator={false}
                    snapToInterval={PICKER_ITEM_HEIGHT}
                    decelerationRate="fast"
                    bounces={false}
                    onMomentumScrollEnd={commitScrollValue}
                    onScrollEndDrag={commitScrollValue}
                    contentContainerStyle={{ paddingVertical: verticalPadding }}
                >
                    {values.map((item) => {
                        const selected = item === value;

                        return (
                            <TouchableOpacity
                                key={item}
                                activeOpacity={0.75}
                                style={styles.pickerItem}
                                onPress={() => onChange(item)}
                            >
                                <Text style={[styles.pickerItemText, selected && styles.pickerItemTextSelected]}>
                                    {formatValue ? formatValue(item) : item}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>
        </View>
    );
}

function MiniMetric({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View style={styles.miniMetric}>
            <Ionicons name={icon} size={20} color={colors.accent} />
            <Text style={styles.miniMetricValue}>{value}</Text>
            <Text style={styles.miniMetricLabel}>{label}</Text>
        </View>
    );
}

function MacroTile({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View style={styles.macroTile}>
            <Ionicons name={icon} size={22} color={colors.accent} />
            <Text style={styles.macroLabel}>{label}</Text>
            <Text style={styles.macroValue}>{value}</Text>
        </View>
    );
}

export default function PreSignupScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<PreSignupRouteProp>();
    const isAdminEntry = route.params?.adminEntry === true;
    const completeSignupOnboarding = useAuthStore((state) => state.completeSignupOnboarding);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const scrollRef = useRef<ScrollView>(null);

    const [stepIndex, setStepIndex] = useState(0);
    const [sex, setSex] = useState<SexKey | null>(null);
    const [age, setAge] = useState(24);
    const [measurementSystem, setMeasurementSystem] = useState<MeasurementSystem>("metric");
    const [heightCm, setHeightCm] = useState(180);
    const [weightKg, setWeightKg] = useState(67);
    const [goalsSelected, setGoalsSelected] = useState<GoalKey[]>([]);
    const [activity, setActivity] = useState<ActivityKey | null>(null);
    const [fitnessLevel, setFitnessLevel] = useState<FitnessLevelKey | null>(null);
    const [workoutTypes, setWorkoutTypes] = useState<WorkoutTypeKey[]>([]);
    const [dietPreferences, setDietPreferences] = useState<DietKey[]>([]);
    const [trackingPreferences, setTrackingPreferences] = useState<TrackingPreferenceKey[]>([]);
    const [challenges, setChallenges] = useState<ChallengeKey[]>([]);
    const [triedApps, setTriedApps] = useState<boolean | null>(null);
    const [frustrations, setFrustrations] = useState<FrustrationKey[]>([]);
    const [reviewIndex, setReviewIndex] = useState(0);
    const [buildingTextIndex, setBuildingTextIndex] = useState(0);
    const [cameraPermissionGranted, setCameraPermissionGranted] = useState<boolean | null>(null);
    const [healthConnectPermissionGranted, setHealthConnectPermissionGranted] = useState<boolean | null>(null);
    const [isRequestingCameraPermission, setIsRequestingCameraPermission] = useState(false);
    const [isRequestingHealthConnectPermission, setIsRequestingHealthConnectPermission] = useState(false);

    const incomingOpacity = useRef(new Animated.Value(1)).current;
    const incomingTranslate = useRef(new Animated.Value(0)).current;
    const reviewFade = useRef(new Animated.Value(1)).current;
    const buildingProgress = useRef(new Animated.Value(0)).current;
    const isAnimatingRef = useRef(false);
    const onboardingStartedRef = useRef(false);

    const currentStep = steps[stepIndex];
    const heightInches = Math.round(heightCm * INCHES_PER_CM);
    const weightPounds = Math.round(weightKg * POUNDS_PER_KG);
    const visibleSteps = useMemo(() => getVisibleSteps(), []);
    const currentVisibleIndex = Math.max(0, visibleSteps.indexOf(currentStep));
    const primaryGoal = goalsSelected[0] ?? null;
    const selectedGoal = goals.find((item) => item.key === primaryGoal);
    const selectedActivity = activityOptions.find((item) => item.key === activity);
    const selectedGoalTitles = goals
        .filter((item) => goalsSelected.includes(item.key))
        .map((item) => item.title);
    const selectedDietTitles = dietOptions
        .filter((item) => dietPreferences.includes(item.key))
        .map((item) => item.title);
    const selectedFitnessLevel = fitnessLevelOptions.find((item) => item.key === fitnessLevel);
    const selectedWorkoutTitles = workoutTypeOptions
        .filter((item) => workoutTypes.includes(item.key))
        .map((item) => item.title);
    const selectedTrackingTitles = trackingOptions
        .filter((item) => trackingPreferences.includes(item.key))
        .map((item) => item.title);
    const activeReview = reviewCards[reviewIndex] ?? reviewCards[0];
    const buildingProgressWidth = buildingProgress.interpolate({
        inputRange: [0, 1],
        outputRange: ["8%", "100%"],
    });

    useEffect(() => {
        if (!onboardingStartedRef.current) {
            onboardingStartedRef.current = true;
            void logAnalyticsEvent("onboarding_started");
        }
        void logAnalyticsEvent("onboarding_step_viewed", {
            step_number: currentVisibleIndex + 1,
            step_name: currentStep,
        });
    }, [currentStep, currentVisibleIndex]);

    const planSummary = useMemo(() => {
        const effectiveActivity = activity ?? "moderate";
        const effectiveSex = sex ?? "other";
        const hasWeightLossGoal = primaryGoal === "loseFat";
        const hasStrengthGoal = primaryGoal === "gainMuscle" || primaryGoal === "strength";
        const hasEnduranceGoal = primaryGoal === "endurance";
        const activityFactor = effectiveActivity === "sedentary" ? 1.2 : effectiveActivity === "light" ? 1.375 : effectiveActivity === "moderate" ? 1.55 : 1.725;
        const baseBmr = effectiveSex === "female"
            ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
            : effectiveSex === "male"
                ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
                : 10 * weightKg + 6.25 * heightCm - 5 * age - 78;
        const goalAdjustment = hasWeightLossGoal ? -350 : hasStrengthGoal ? 250 : 0;
        const calorieGoal = Math.max(1400, Math.round((baseBmr * activityFactor + goalAdjustment) / 10) * 10);
        const proteinMultiplier = hasStrengthGoal ? 2 : hasWeightLossGoal ? 1.8 : 1.6;
        const proteinGoal = Math.round(weightKg * proteinMultiplier);
        const fatGoal = Math.round((calorieGoal * 0.25) / 9);
        const carbsGoal = Math.max(80, Math.round((calorieGoal - proteinGoal * 4 - fatGoal * 9) / 4));
        const hydrationGoalMl = Math.round(Math.max(2200, weightKg * 35 + (effectiveActivity === "very" ? 500 : effectiveActivity === "moderate" ? 350 : effectiveActivity === "light" ? 200 : 0)) / 100) * 100;
        const baseStepGoal = effectiveActivity === "sedentary" ? 7000 : effectiveActivity === "light" ? 8000 : effectiveActivity === "moderate" ? 10000 : 12000;
        const stepGoal = Math.min(15000, baseStepGoal + (hasEnduranceGoal ? 2000 : 0));

        return { calorieGoal, proteinGoal, carbsGoal, fatGoal, hydrationGoalMl, stepGoal };
    }, [activity, age, heightCm, primaryGoal, sex, weightKg]);

    const selectionHaptic = () => {
        void Haptics.selectionAsync().catch(() => undefined);
    };

    const lightImpact = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    };

    const successHaptic = () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    };

    const getDisplayIndex = (index: number) => {
        const visibleIndex = visibleSteps.indexOf(steps[index]);
        return visibleIndex >= 0 ? visibleIndex : index;
    };

    const animateTo = (nextIndex: number) => {
        if (nextIndex === stepIndex || isAnimatingRef.current) return;

        isAnimatingRef.current = true;
        const direction = nextIndex > stepIndex ? 1 : -1;

        incomingOpacity.stopAnimation();
        incomingTranslate.stopAnimation();
        incomingOpacity.setValue(1);
        incomingTranslate.setValue(0);

        Animated.parallel([
            Animated.timing(incomingOpacity, {
                toValue: 0,
                duration: 150,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(incomingTranslate, {
                toValue: -8 * direction,
                duration: 150,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start(({ finished }) => {
            if (!finished) {
                isAnimatingRef.current = false;
                return;
            }

            scrollRef.current?.scrollTo({ y: 0, animated: false });
            incomingOpacity.setValue(0);
            incomingTranslate.setValue(12 * direction);
            setStepIndex(nextIndex);

            requestAnimationFrame(() => {
                Animated.parallel([
                    Animated.timing(incomingOpacity, {
                        toValue: 1,
                        duration: 220,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.spring(incomingTranslate, {
                        toValue: 0,
                        damping: 22,
                        stiffness: 260,
                        mass: 0.72,
                        useNativeDriver: true,
                    }),
                ]).start(() => {
                    incomingOpacity.setValue(1);
                    incomingTranslate.setValue(0);
                    isAnimatingRef.current = false;
                });
            });
        });
    };

    useEffect(() => {
        if (currentStep !== "building") return;
        setBuildingTextIndex(0);
        buildingProgress.setValue(0);

        Animated.timing(buildingProgress, {
            toValue: 1,
            duration: 4300,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: false,
        }).start();

        const textTimers = buildingProgressTexts.map((_text, index) =>
            setTimeout(() => setBuildingTextIndex(index), index * 820)
        );
        const readyTimer = setTimeout(() => {
            animateTo(steps.indexOf("ready"));
        }, 4500);

        return () => {
            textTimers.forEach(clearTimeout);
            clearTimeout(readyTimer);
            buildingProgress.stopAnimation();
        };
    }, [buildingProgress, currentStep]);

    const toggleWorkoutType = (type: WorkoutTypeKey) => {
        selectionHaptic();
        setWorkoutTypes((current) =>
            current.includes(type)
                ? current.filter((item) => item !== type)
                : [...current, type]
        );
    };

    const toggleGoal = (nextGoal: GoalKey) => {
        selectionHaptic();
        setGoalsSelected((current) =>
            current.includes(nextGoal)
                ? current.filter((item) => item !== nextGoal)
                : [...current, nextGoal]
        );
    };

    const toggleDietPreference = (preference: DietKey) => {
        selectionHaptic();
        setDietPreferences((current) =>
            current.includes(preference)
                ? current.filter((item) => item !== preference)
                : [...current, preference]
        );
    };

    const toggleTrackingPreference = (preference: TrackingPreferenceKey) => {
        selectionHaptic();
        setTrackingPreferences((current) =>
            current.includes(preference)
                ? current.filter((item) => item !== preference)
                : [...current, preference]
        );
    };

    const toggleChallenge = (nextChallenge: ChallengeKey) => {
        selectionHaptic();
        setChallenges((current) =>
            current.includes(nextChallenge)
                ? current.filter((item) => item !== nextChallenge)
                : [...current, nextChallenge]
        );
    };

    const toggleFrustration = (nextFrustration: FrustrationKey) => {
        selectionHaptic();
        setFrustrations((current) =>
            current.includes(nextFrustration)
                ? current.filter((item) => item !== nextFrustration)
                : [...current, nextFrustration]
        );
    };

    const changeReview = (nextIndex: number) => {
        if (nextIndex === reviewIndex) return;

        selectionHaptic();
        reviewFade.setValue(0);
        setReviewIndex(nextIndex);
        Animated.timing(reviewFade, {
            toValue: 1,
            duration: 220,
            useNativeDriver: true,
        }).start();
    };

    const requestCameraPermission = async () => {
        setIsRequestingCameraPermission(true);
        try {
            const permission = await Camera.requestCameraPermissionsAsync();
            setCameraPermissionGranted(permission.granted);
        } finally {
            setIsRequestingCameraPermission(false);
        }
    };

    const requestHealthConnectPermission = async () => {
        if (Platform.OS !== "android") {
            return;
        }

        setIsRequestingHealthConnectPermission(true);
        try {
            setHealthConnectPermissionGranted(await requestStepReadPermission());
        } catch {
            setHealthConnectPermissionGranted(false);
        } finally {
            setIsRequestingHealthConnectPermission(false);
        }
    };

    const finishOnboarding = async () => {
        successHaptic();
        void logAnalyticsEvent("onboarding_completed", {
            step_count: visibleSteps.length,
        });
        await saveLocalOnboardingPlan({
            ...planSummary,
            measurementSystem,
            goal: primaryGoal ?? "healthy",
            activity: activity ?? "moderate",
            generatedAt: new Date().toISOString(),
        });
        await completeSignupOnboarding();
        navigation.reset({ index: 0, routes: [{ name: "Main" }] });
    };

    const canContinue = useMemo(() => {
        if (currentStep === "sex") return sex !== null;
        if (currentStep === "goal") return goalsSelected.length > 0;
        if (currentStep === "activity") return activity !== null;
        if (currentStep === "building") return false;
        return true;
    }, [activity, currentStep, goalsSelected.length, sex]);

    const goNext = () => {
        if (!canContinue || isAnimatingRef.current) return;

        lightImpact();

        if (currentVisibleIndex === visibleSteps.length - 1) {
            void finishOnboarding();
            return;
        }

        const nextStep = visibleSteps[currentVisibleIndex + 1];
        if (nextStep) {
            animateTo(steps.indexOf(nextStep));
        }
    };

    const goBack = () => {
        if (currentVisibleIndex <= 0 || isAnimatingRef.current) return;

        lightImpact();
        const previousStep = visibleSteps[currentVisibleIndex - 1];
        if (previousStep) {
            animateTo(steps.indexOf(previousStep));
        }
    };

    const handleTopBack = () => {
        if (isAdminEntry && currentVisibleIndex === 0) {
            navigation.goBack();
            return;
        }

        goBack();
    };

    const renderThemePreferenceStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Theme"
                title="Which mode do you prefer?"
                subtitle="Choose the app appearance that feels best for you."
            />
            <View style={styles.themeChoiceList}>
                {themeOptions.map((option) => {
                    const selected = colorScheme === option.key;

                    return (
                        <TouchableOpacity
                            key={option.key}
                            style={[styles.themeChoiceCard, selected && styles.themeChoiceCardSelected]}
                            activeOpacity={0.86}
                            onPress={() => {
                                selectionHaptic();
                                void setColorScheme(option.key);
                            }}
                        >
                            <View style={[styles.themeChoiceIcon, selected && styles.themeChoiceIconSelected]}>
                                <Ionicons name={option.icon} size={24} color={selected ? colors.onAccent : colors.accent} />
                            </View>
                            <View style={styles.themeChoiceCopy}>
                                <Text style={[styles.themeChoiceTitle, selected && styles.themeChoiceTitleSelected]}>{option.title}</Text>
                                <Text style={[styles.themeChoiceSubtitle, selected && styles.themeChoiceSubtitleSelected]}>{option.subtitle}</Text>
                            </View>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    const renderWelcomeStep = (_index: number) => (
        <View style={[styles.screenBlock, styles.welcomeScreenBlock]}>
            <Image source={appLogo} style={styles.welcomeLogoImage} resizeMode="contain" />
            <Text style={styles.welcomeBrand}>Aurax Fit</Text>
        </View>
    );

    const renderSexStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Gender"
                title="Choose your gender"
                subtitle="This is only used to calibrate your custom plan."
            />
            <View style={styles.optionList}>
                {sexOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        subtitle={option.subtitle}
                        selected={sex === option.key}
                        onPress={() => {
                            selectionHaptic();
                            setSex(option.key);
                        }}
                    />
                ))}
            </View>
        </View>
    );

    const renderAgeStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Age"
                title="How old are you?"
                subtitle="This helps Aurax Fit estimate your daily energy needs."
            />
            <View style={styles.metricStack}>
                <MetricStepper
                    label="Age"
                    value={age}
                    unit="yrs"
                    min={13}
                    max={90}
                    onChange={(value) => {
                        selectionHaptic();
                        setAge(value);
                    }}
                />
            </View>
        </View>
    );

    const renderGoalStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Goal"
                title="What is your main goal?"
                subtitle="Choose the outcome Aurax Fit should optimize around first."
            />
            <View style={styles.optionList}>
                {goals.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        selected={goalsSelected.includes(option.key)}
                        onPress={() => toggleGoal(option.key)}
                    />
                ))}
            </View>
        </View>
    );

    const renderHeightStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Height"
                title="What's your height?"
                subtitle="Choose your measurement system, then scroll to select your height."
            />
            <View style={styles.metricStack}>
                <MeasurementSystemToggle
                    value={measurementSystem}
                    onChange={(value) => {
                        selectionHaptic();
                        setMeasurementSystem(value);
                    }}
                />
                <MetricStepper
                    label="Height"
                    value={measurementSystem === "us" ? heightInches : Math.round(heightCm)}
                    unit={measurementSystem === "us" ? "" : "cm"}
                    min={measurementSystem === "us" ? 47 : 120}
                    max={measurementSystem === "us" ? 91 : 230}
                    formatValue={measurementSystem === "us" ? formatHeightInches : undefined}
                    onChange={(value) => {
                        selectionHaptic();
                        setHeightCm(measurementSystem === "us" ? Number((value * 2.54).toFixed(1)) : value);
                    }}
                />
            </View>
        </View>
    );

    const renderWeightStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Weight"
                title="What's your current weight?"
                subtitle="Choose your measurement system, then scroll to select your weight."
            />
            <View style={styles.metricStack}>
                <MeasurementSystemToggle
                    value={measurementSystem}
                    onChange={(value) => {
                        selectionHaptic();
                        setMeasurementSystem(value);
                    }}
                />
                <MetricStepper
                    label="Weight"
                    value={measurementSystem === "us" ? weightPounds : Math.round(weightKg)}
                    unit={measurementSystem === "us" ? "lb" : "kg"}
                    min={measurementSystem === "us" ? 77 : 35}
                    max={measurementSystem === "us" ? 397 : 180}
                    onChange={(value) => {
                        selectionHaptic();
                        setWeightKg(measurementSystem === "us" ? Number((value / POUNDS_PER_KG).toFixed(1)) : value);
                    }}
                />
            </View>
        </View>
    );

    const renderActivityStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Activity level"
                title="How active are you right now?"
                subtitle="This keeps calorie and hydration estimates realistic."
            />
            <View style={styles.optionList}>
                {activityOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        subtitle={option.subtitle}
                        selected={activity === option.key}
                        onPress={() => {
                            selectionHaptic();
                            setActivity(option.key);
                        }}
                    />
                ))}
            </View>
        </View>
    );

    const renderFitnessStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Fitness level"
                title="Where are you starting from?"
                subtitle="Your workouts should feel challenging without being overwhelming."
            />
            <View style={styles.optionList}>
                {fitnessLevelOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        subtitle={option.subtitle}
                        selected={fitnessLevel === option.key}
                        onPress={() => {
                            selectionHaptic();
                            setFitnessLevel(option.key);
                        }}
                    />
                ))}
            </View>
        </View>
    );
    const renderWorkoutTypesStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Workout style"
                title="What type of workouts do you enjoy?"
                subtitle="Choose all that apply. You can change this anytime."
            />
            <View style={styles.multiGrid}>
                {workoutTypeOptions.map((option) => {
                    const selected = workoutTypes.includes(option.key);
                    return (
                        <TouchableOpacity
                            key={option.key}
                            style={[styles.multiTile, selected && styles.multiTileSelected]}
                            onPress={() => toggleWorkoutType(option.key)}
                            activeOpacity={0.86}
                        >
                            <Ionicons name={option.icon} size={20} color={selected ? colors.onAccent : colors.accent} />
                            <Text style={[styles.multiTileText, selected && styles.multiTileTextSelected]}>{option.title}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    const renderDietStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Diet preference"
                title="How do you prefer to eat?"
                subtitle="This helps Aurax Fit suggest realistic food and protein targets."
            />
            <View style={styles.optionList}>
                {dietOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        subtitle={option.subtitle}
                        selected={dietPreferences.includes(option.key)}
                        onPress={() => toggleDietPreference(option.key)}
                    />
                ))}
            </View>
        </View>
    );

    const renderTrackingStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Tracking"
                title="What would you like to track?"
                subtitle="Select the dashboard cards you want Aurax Fit to prioritize."
            />
            <View style={styles.multiGrid}>
                {trackingOptions.map((option) => {
                    const selected = trackingPreferences.includes(option.key);
                    return (
                        <TouchableOpacity
                        key={option.key}
                            style={[styles.multiTile, selected && styles.multiTileSelected]}
                            onPress={() => toggleTrackingPreference(option.key)}
                            activeOpacity={0.86}
                        >
                            <Ionicons name={option.icon} size={20} color={selected ? colors.onAccent : colors.accent} />
                            <Text style={[styles.multiTileText, selected && styles.multiTileTextSelected]}>{option.title}</Text>
                            {option.comingSoon ? (
                                <View style={[styles.comingSoonBadge, selected && styles.comingSoonBadgeSelected]}>
                                    <Text style={[styles.comingSoonText, selected && styles.comingSoonTextSelected]}>Coming Soon</Text>
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    const renderChallengeStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Biggest challenge"
                title="What gets in the way most?"
                subtitle="Aurax Fit will make this part easier to act on."
            />
            <View style={styles.optionList}>
                {challengeOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        selected={challenges.includes(option.key)}
                        onPress={() => toggleChallenge(option.key)}
                    />
                ))}
            </View>
        </View>
    );

    const renderUsedAppsStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="App history"
                title="Have you used another fitness app?"
                subtitle="This helps Aurax Fit stay focused on what should feel better."
            />
            <View style={styles.optionList}>
                <OptionRow
                    icon="thumbs-up-outline"
                    title="Yes"
                    subtitle="I tried one before"
                    selected={triedApps === true}
                    onPress={() => {
                        selectionHaptic();
                        setTriedApps(true);
                    }}
                />
                <OptionRow
                    icon="thumbs-down-outline"
                    title="No"
                    subtitle="Aurax Fit is my first proper fitness app"
                    selected={triedApps === false}
                    onPress={() => {
                        selectionHaptic();
                        setTriedApps(false);
                        setFrustrations([]);
                    }}
                />
            </View>
        </View>
    );

    const renderFrustrationStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="What frustrated you?"
                title="What frustrated you?"
                subtitle="Pick the main reason previous apps did not stick."
            />
            <View style={styles.optionList}>
                {frustrationOptions.map((option) => (
                    <OptionRow
                        key={option.key}
                        icon={option.icon}
                        title={option.title}
                        selected={frustrations.includes(option.key)}
                        onPress={() => toggleFrustration(option.key)}
                    />
                ))}
            </View>
        </View>
    );

    const renderWhyAuraFixStep = (_index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={_index}
                label="Compare plans"
                title="One app. Every fitness benefit."
                subtitle="See how Aurax Starter and Premium bring your daily tools together. Swipe the comparison to explore every plan."
            />

            <View style={styles.aiMealHero}>
                <View style={styles.aiMealHeroIcon}>
                    <Ionicons name="sparkles" size={24} color={colors.onAccent} />
                </View>
                <View style={styles.aiMealHeroCopy}>
                    <Text style={styles.aiMealHeroEyebrow}>TOP FEATURE</Text>
                    <Text style={styles.aiMealHeroTitle}>AI Meal Scan</Text>
                    <Text style={styles.aiMealHeroSubtitle}>Snap your plate for instant calorie and macro estimates.</Text>
                </View>
                <View style={styles.aiMealTierStack}>
                    <View style={styles.aiMealStarterPill}>
                        <Text style={styles.aiMealStarterText}>Starter · 2/day</Text>
                    </View>
                    <View style={styles.aiMealPremiumPill}>
                        <Ionicons name="diamond" size={10} color={colors.onAccent} />
                        <Text style={styles.aiMealPremiumText}>Premium · 10/day</Text>
                    </View>
                </View>
            </View>

            <View style={styles.planCompareSectionHeader}>
                <View>
                    <Text style={styles.planCompareSectionTitle}>All benefits</Text>
                    <Text style={styles.planCompareSectionSubtitle}>Swipe left to compare all five options</Text>
                </View>
                <Ionicons name="swap-horizontal" size={20} color={colors.accent} />
            </View>

            <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.planCompareScroll}
                contentContainerStyle={styles.planCompareScrollContent}
            >
                <View style={styles.planCompareTable}>
                    <View style={styles.planCompareHeaderRow}>
                        <View style={styles.planCompareFeatureHeader}>
                            <Text style={styles.planCompareFeatureHeaderText}>BENEFIT</Text>
                        </View>
                        {comparisonPlans.map((plan) => (
                            <View
                                key={`${plan.name}-${plan.detail}`}
                                style={[
                                    styles.planComparePlanHeader,
                                    plan.tier === "starter" && styles.planCompareStarterHeader,
                                    plan.tier === "premium" && styles.planComparePremiumHeader,
                                ]}
                            >
                                {plan.tier === "premium" ? (
                                    <Ionicons name="diamond" size={12} color={colors.onAccent} />
                                ) : null}
                                <Text style={[
                                    styles.planComparePlanName,
                                    plan.tier === "premium" && styles.planComparePremiumHeaderText,
                                ]}>
                                    {plan.name}
                                </Text>
                                <Text style={[
                                    styles.planComparePlanDetail,
                                    plan.tier === "premium" && styles.planComparePremiumHeaderText,
                                ]}>
                                    {plan.detail}
                                </Text>
                            </View>
                        ))}
                    </View>

                    {planComparisonRows.map((row, rowIndex) => (
                        <View
                            key={row.feature}
                            style={[styles.planCompareRow, rowIndex % 2 === 1 && styles.planCompareRowAlternate]}
                        >
                            <View style={styles.planCompareFeatureCell}>
                                <View style={styles.planCompareFeatureIcon}>
                                    <Ionicons name={row.icon} size={15} color={rowIndex === 0 ? colors.accent : colors.textMuted} />
                                </View>
                                <Text style={styles.planCompareFeatureText}>{row.feature}</Text>
                            </View>
                            {row.values.map((value, planIndex) => {
                                const unavailable = value === "—";
                                const constrained = ["Paid", "Premium", "Limited", "Basic", "Online", "Supported", "Varies"].includes(value);
                                const starter = planIndex === 3;
                                const premium = planIndex === 4;

                                return (
                                    <View
                                        key={`${row.feature}-${planIndex}`}
                                        style={[
                                            styles.planCompareValueCell,
                                            starter && styles.planCompareStarterCell,
                                            premium && styles.planComparePremiumCell,
                                        ]}
                                    >
                                        {!unavailable && !constrained ? (
                                            <Ionicons
                                                name={premium ? "checkmark-circle" : "checkmark"}
                                                size={13}
                                                color={premium ? colors.accent : colors.success}
                                            />
                                        ) : null}
                                        <Text style={[
                                            styles.planCompareValueText,
                                            unavailable && styles.planCompareUnavailableText,
                                            constrained && styles.planCompareConstrainedText,
                                            premium && styles.planComparePremiumValueText,
                                        ]}>
                                            {value}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>
                    ))}
                </View>
            </ScrollView>

            <View style={styles.planCompareNote}>
                <Ionicons name="information-circle-outline" size={17} color={colors.accent} />
                <Text style={styles.planCompareNoteText}>
                    Starter includes the essentials. Premium adds more AI scans, offline logging, extended history, and an ad-free experience.
                </Text>
            </View>
        </View>
    );

    const renderProductShowcaseStep = (
        index: number,
        showcaseKey: ProductShowcaseKey
    ) => {
        const showcase = productShowcases[showcaseKey];

        return (
            <View style={styles.screenBlock}>
                <View style={styles.productShowcaseCard}>
                    <View style={styles.productShowcasePreview}>
                        <Image
                            source={showcase.image}
                            style={styles.productShowcaseImage}
                            resizeMode="contain"
                        />
                    </View>
                </View>
                <StepHeader
                    index={index}
                    label={showcase.label}
                    title={showcase.title}
                    subtitle={showcase.subtitle}
                />
            </View>
        );
    };

    const renderPermissionsStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Optional access"
                title="Set up meal and step tracking"
                subtitle="Allow access now, or enable it later from the Meal Scan and Steps screens."
            />
            <View style={styles.permissionList}>
                <View style={styles.permissionCard}>
                    <View style={styles.permissionIcon}>
                        <Ionicons name="camera-outline" size={24} color={colors.accent} />
                    </View>
                    <View style={styles.permissionCopy}>
                        <Text style={styles.permissionTitle}>Meal Scan camera</Text>
                        <Text style={styles.permissionText}>Photograph meals to estimate nutrition.</Text>
                    </View>
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isRequestingCameraPermission || cameraPermissionGranted === true}
                        onPress={() => void requestCameraPermission()}
                        style={styles.permissionButton}
                    >
                        <Text style={styles.permissionButtonText}>
                            {cameraPermissionGranted ? "Allowed" : isRequestingCameraPermission ? "Opening..." : "Allow"}
                        </Text>
                    </TouchableOpacity>
                </View>
                {Platform.OS === "android" ? (
                    <View style={styles.permissionCard}>
                        <View style={styles.permissionIcon}>
                            <Ionicons name="footsteps-outline" size={24} color={colors.accent} />
                        </View>
                        <View style={styles.permissionCopy}>
                            <Text style={styles.permissionTitle}>Health Connect steps</Text>
                            <Text style={styles.permissionText}>Sync your step history from Health Connect.</Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            disabled={isRequestingHealthConnectPermission || healthConnectPermissionGranted === true}
                            onPress={() => void requestHealthConnectPermission()}
                            style={styles.permissionButton}
                        >
                            <Text style={styles.permissionButtonText}>
                                {healthConnectPermissionGranted ? "Allowed" : isRequestingHealthConnectPermission ? "Opening..." : "Allow"}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>
        </View>
    );

    const renderReviewsStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="User reviews"
                title="People use Aurax Fit to stay consistent"
                subtitle="Realistic routines work best when tracking stays simple."
            />
            <Animated.View style={[styles.testimonialCard, { opacity: reviewFade }]}>
                <View style={styles.ratingRow}>
                    {[0, 1, 2, 3, 4].map((item) => (
                        <Ionicons key={item} name="star" size={17} color={colors.warning} />
                    ))}
                    <Text style={styles.ratingText}>{activeReview.rating}</Text>
                </View>
                <Text style={styles.testimonialQuote}>{activeReview.quote}</Text>
                <View style={styles.testimonialFooter}>
                    <View>
                        <Text style={styles.testimonialName}>{activeReview.name}</Text>
                        <Text style={styles.testimonialMeta}>{activeReview.meta}</Text>
                    </View>
                    {reviewCards.length > 1 ? (
                        <View style={styles.reviewNav}>
                            <TouchableOpacity
                                style={styles.reviewNavButton}
                                onPress={() => changeReview((reviewIndex + reviewCards.length - 1) % reviewCards.length)}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="chevron-back" size={16} color={colors.text} />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.reviewNavButton}
                                onPress={() => changeReview((reviewIndex + 1) % reviewCards.length)}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="chevron-forward" size={16} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>
            </Animated.View>
            {reviewCards.length > 1 ? (
                <View style={styles.reviewDots}>
                    {reviewCards.map((review, indexValue) => (
                        <TouchableOpacity
                            key={review.name}
                            style={[styles.reviewDot, indexValue === reviewIndex && styles.reviewDotActive]}
                            onPress={() => changeReview(indexValue)}
                            activeOpacity={0.8}
                        />
                    ))}
                </View>
            ) : null}
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Give us a review"
                activeOpacity={0.84}
                style={styles.giveReviewButton}
                onPress={() => {
                    void (async () => {
                        try {
                            if (await StoreReview.isAvailableAsync()) {
                                await StoreReview.requestReview();
                                return;
                            }
                        } catch {
                            // Fall back to the store listing when native review is unavailable.
                        }
                        await Linking.openURL(
                            process.env.EXPO_PUBLIC_REVIEW_URL?.trim()
                                || "https://play.google.com/store/apps/details?id=com.aurax.fit"
                        );
                    })();
                }}
            >
                <Ionicons name="star-outline" size={17} color={colors.accent} />
                <Text style={styles.giveReviewButtonText}>Give us a review</Text>
            </TouchableOpacity>
        </View>
    );

    const renderBuildingStep = (index: number) => (
        <View style={[styles.screenBlock, styles.buildingScreen]}>
            <View style={styles.buildingIcon}>
                <Ionicons name="sparkles-outline" size={36} color={colors.accent} />
            </View>
            <Text style={styles.buildingTitle}>Building your personal plan</Text>
            <Text style={styles.buildingText}>{buildingProgressTexts[buildingTextIndex]}</Text>
            <View style={styles.buildingTrack}>
                <Animated.View style={[styles.buildingFill, { width: buildingProgressWidth }]} />
            </View>
        </View>
    );

    const renderReadyStep = (index: number) => (
        <View style={styles.screenBlock}>
            <StepHeader
                index={index}
                label="Plans ready"
                title="Your Aurax Fit plan is ready"
                subtitle="Here is the setup we will use for your first dashboard."
            />
            <View style={styles.reviewHeroCard}>
                <View style={styles.reviewHeroTop}>
                    <View style={styles.reviewHeroIcon}>
                        <Ionicons name={selectedGoal?.icon ?? "sparkles-outline"} size={24} color={colors.accent} />
                    </View>
                    <View style={styles.reviewHeroCopy}>
                        <Text style={styles.reviewHeroLabel}>Personal plan</Text>
                        <Text style={styles.reviewHeroTitle}>{selectedGoal?.title ?? "Stay Healthy"}</Text>
                    </View>
                </View>
                <View style={styles.reviewMetricGrid}>
                    <MiniMetric icon="flame-outline" label="Calories" value={`${planSummary.calorieGoal}`} />
                    <MiniMetric icon="barbell-outline" label="Protein" value={`${planSummary.proteinGoal}g`} />
                    <MiniMetric icon="water-outline" label="Water" value={`${(planSummary.hydrationGoalMl / 1000).toFixed(1)}L`} />
                    <MiniMetric icon="footsteps-outline" label="Steps" value={planSummary.stepGoal.toLocaleString()} />
                </View>
            </View>
            <View style={styles.reviewList}>
                <ReviewRow icon="flag-outline" label="Goal" value={selectedGoalTitles.join(", ") || "Stay Healthy"} />
                <ReviewRow icon={selectedActivity?.icon ?? "accessibility-outline"} label="Activity Level" value={selectedActivity?.title ?? "Moderately Active"} />
                <ReviewRow icon="nutrition-outline" label="Nutrition Target" value={`${planSummary.calorieGoal} kcal, ${planSummary.proteinGoal}g protein`} />
                <ReviewRow icon="water-outline" label="Hydration Goal" value={`${(planSummary.hydrationGoalMl / 1000).toFixed(1)} L daily`} />
                <ReviewRow icon="footsteps-outline" label="Step Goal" value={`${planSummary.stepGoal.toLocaleString()} steps daily`} />
            </View>
            <View style={styles.reviewNote}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                <Text style={styles.reviewNoteText}>You can tune these anytime from your diary, workouts, hydration, or settings screens.</Text>
            </View>
        </View>
    );

    const renderStep = (index: number) => {
        const step = steps[index];
        const displayIndex = getDisplayIndex(index);

        if (step === "themePreference") return renderThemePreferenceStep(displayIndex);
        if (step === "welcome") return renderWelcomeStep(displayIndex);
        if (step === "sex") return renderSexStep(displayIndex);
        if (step === "age") return renderAgeStep(displayIndex);
        if (step === "goal") return renderGoalStep(displayIndex);
        if (step === "height") return renderHeightStep(displayIndex);
        if (step === "weight") return renderWeightStep(displayIndex);
        if (step === "activity") return renderActivityStep(displayIndex);
        if (step === "fitness") return renderFitnessStep(displayIndex);
        if (step === "workouts") return renderWorkoutTypesStep(displayIndex);
        if (step === "diet") return renderDietStep(displayIndex);
        if (step === "tracking") return renderTrackingStep(displayIndex);
        if (step === "challenge") return renderChallengeStep(displayIndex);
        if (step === "usedApps") return renderUsedAppsStep(displayIndex);
        if (step === "frustration") return renderFrustrationStep(displayIndex);
        if (step === "whyAuraFix") return renderWhyAuraFixStep(displayIndex);
        if (step === "reviews") return renderReviewsStep(displayIndex);
        if (step === "workoutShowcase") return renderProductShowcaseStep(displayIndex, "workoutShowcase");
        if (step === "stepsShowcase") return renderProductShowcaseStep(displayIndex, "stepsShowcase");
        if (step === "hydrationShowcase") return renderProductShowcaseStep(displayIndex, "hydrationShowcase");
        if (step === "habitsShowcase") return renderProductShowcaseStep(displayIndex, "habitsShowcase");
        if (step === "permissions") return renderPermissionsStep(displayIndex);
        if (step === "building") return renderBuildingStep(displayIndex);
        return renderReadyStep(displayIndex);
    };

    const ctaLabel = currentStep === "welcome"
        ? "Get Started"
        : currentStep === "ready"
            ? "Start Your Journey"
            : currentStep === "whyAuraFix"
                ? "START FOR FREE"
                : "Continue";
    const showBottomBar = currentStep !== "building";

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle={getStatusBarStyle()} />
            {currentStep !== "welcome" || isAdminEntry ? (
                <View style={styles.topBar}>
                    <TouchableOpacity
                        style={[styles.backButton, currentVisibleIndex === 0 && !isAdminEntry && styles.hiddenButton]}
                        disabled={currentVisibleIndex === 0 && !isAdminEntry}
                        accessibilityRole="button"
                        accessibilityLabel={isAdminEntry && currentVisibleIndex === 0 ? "Close onboarding" : "Previous onboarding step"}
                        onPress={handleTopBack}
                    >
                        <Ionicons name={isAdminEntry && currentVisibleIndex === 0 ? "close" : "chevron-back"} size={20} color={colors.text} />
                    </TouchableOpacity>
                    <AuraxFitLogo />
                    <View style={styles.topSpacer} />
                </View>
            ) : null}
            <ScrollView
                ref={scrollRef}
                contentContainerStyle={[
                    styles.scrollContent,
                    currentStep === "welcome" && styles.welcomeScrollContent,
                ]}
                showsVerticalScrollIndicator={false}
                bounces={false}
            >
                <View style={[styles.transitionHost, currentStep === "welcome" && styles.welcomeTransitionHost]}>
                    <Animated.View
                        style={[
                            styles.transitionLayer,
                            currentStep === "welcome" && styles.welcomeTransitionLayer,
                            {
                                opacity: incomingOpacity,
                                transform: [{ translateY: incomingTranslate }],
                            },
                        ]}
                    >
                        {renderStep(stepIndex)}
                    </Animated.View>
                </View>
            </ScrollView>
            {showBottomBar ? (
                <View style={styles.bottomBar}>
                    {currentStep !== "welcome" ? (
                        <StepRail currentStep={currentStep} visibleSteps={visibleSteps} />
                    ) : null}
                    <TouchableOpacity
                        activeOpacity={0.9}
                        style={[styles.ctaButton, !canContinue && styles.ctaButtonDisabled]}
                        onPress={goNext}
                        disabled={!canContinue}
                    >
                        <Text style={[styles.ctaText, !canContinue && styles.ctaTextDisabled]}>{ctaLabel}</Text>
                        {currentStep !== "welcome" ? (
                            <Ionicons name="arrow-forward" size={21} color={canContinue ? colors.onAccent : colors.textMuted} />
                        ) : null}
                    </TouchableOpacity>
                    {currentStep === "whyAuraFix" ? (
                        <View style={styles.freeBottomCopy}>
                            <Text style={styles.freeCtaNote}>
                                Aurax Fit is free to use. Some smart tools may use rewarded ads to keep the app accessible.
                            </Text>
                            <Text style={styles.freeTrustLine}>
                                Free Android access, rewarded-ad coins, and no locked workout plans.
                            </Text>
                            <Text style={styles.freeFooterLink}>Privacy Policy &amp; Terms of Use</Text>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </SafeAreaView>
    );
}

function SetupRow({ label }: { label: string }) {
    return (
        <View style={styles.setupRow}>
            <Text style={styles.setupLabel}>{label}</Text>
            <Ionicons name="checkmark-circle" size={19} color={colors.accent} />
        </View>
    );
}

function ReviewRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View style={styles.reviewRow}>
            <View style={styles.reviewRowIcon}>
                <Ionicons name={icon} size={19} color={colors.accent} />
            </View>
            <View style={styles.reviewRowCopy}>
                <Text style={styles.reviewRowLabel}>{label}</Text>
                <Text style={styles.reviewRowValue}>{value}</Text>
            </View>
            <Ionicons name="checkmark-circle" size={19} color={colors.accent} />
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    container: { flex: 1, backgroundColor: colors.background },
    topBar: { minHeight: 52, paddingHorizontal: 18, paddingTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    backButton: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    hiddenButton: { opacity: 0 },
    logoRow: { flexDirection: "row", alignItems: "center", gap: 2 },
    logoImage: { width: 34, height: 34, marginRight: 6 },
    logoText: { color: colors.text, fontFamily: fonts.display, fontSize: 20, letterSpacing: 0 },
    logoAccent: { color: colors.accent, fontFamily: fonts.display, fontSize: 20, letterSpacing: 0 },
    topSpacer: { width: 36 },
    scrollContent: { paddingHorizontal: 18, paddingBottom: 10 },
    transitionHost: { position: "relative", overflow: "hidden" },
    transitionLayer: { width: "100%" },
    screenBlock: { paddingTop: 6 },
    welcomeScrollContent: { flexGrow: 1 },
    welcomeTransitionHost: { flex: 1 },
    welcomeTransitionLayer: { flex: 1 },
    headerBlock: { marginBottom: 14 },
    eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
    eyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 9, lineHeight: 13, letterSpacing: 2, textTransform: "uppercase" },
    title: { color: colors.text, fontFamily: fonts.display, fontSize: 25, lineHeight: 30, letterSpacing: 0, marginBottom: 8 },
    subtitle: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },

    optionList: { gap: 9, paddingTop: 88 },
    optionCard: { minHeight: 48, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
    optionSelected: { borderColor: colors.accent, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
    optionIcon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.42)", backgroundColor: "rgba(96,165,250,0.08)" },
    optionIconSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)" },
    optionCopy: { flex: 1, minWidth: 0 },
    optionTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 12, lineHeight: 16, textAlign: "center" },
    optionTitleSelected: { color: colors.onAccent },
    optionSubtitle: { marginTop: 2, color: colors.textMuted, fontFamily: fonts.body, fontSize: 11, lineHeight: 15 },
    checkCircle: { width: 27, height: 27, borderRadius: 14, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    checkCircleSelected: { backgroundColor: colors.accent, borderColor: colors.accent },

    metricStack: { gap: 14, paddingTop: 24 },
    measurementToggle: { flexDirection: "row", padding: 4, gap: 4, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    measurementToggleOption: { flex: 1, minHeight: 44, borderRadius: radii.small, alignItems: "center", justifyContent: "center" },
    measurementToggleOptionSelected: { backgroundColor: colors.accent },
    measurementToggleLabel: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 12 },
    measurementToggleLabelSelected: { color: colors.onAccent },
    measurementToggleDetail: { marginTop: 1, color: colors.textTertiary, fontFamily: fonts.body, fontSize: 9 },
    measurementToggleDetailSelected: { color: colors.onAccent },
    metricCard: { minHeight: 272, borderRadius: 20, backgroundColor: "transparent", paddingHorizontal: 14, paddingVertical: 13 },
    metricHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
    metricLabel: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 11, marginBottom: 8 },
    metricSelectedValue: { color: colors.text, fontFamily: fonts.display, fontSize: 18, lineHeight: 23 },
    metricValueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    metricButton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
    metricValue: { color: colors.text, fontFamily: fonts.display, fontSize: 26, lineHeight: 31 },
    metricUnit: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.body },
    pickerFrame: { height: PICKER_ITEM_HEIGHT * PICKER_VISIBLE_ITEMS, borderRadius: 18, overflow: "hidden", backgroundColor: "transparent" },
    pickerCenterBand: { position: "absolute", left: 10, right: 10, top: PICKER_ITEM_HEIGHT * 2, height: PICKER_ITEM_HEIGHT, borderRadius: 12, backgroundColor: "rgba(96,165,250,0.16)", zIndex: 1 },
    pickerItem: { height: PICKER_ITEM_HEIGHT, alignItems: "center", justifyContent: "center" },
    pickerItemText: { color: colors.textMuted, fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
    pickerItemTextSelected: { color: colors.text, fontSize: 27, lineHeight: 32 },
    miniMetric: { flex: 1, minHeight: 72, borderRadius: 14, borderWidth: 1, borderColor: "rgba(96,165,250,0.32)", backgroundColor: "rgba(96,165,250,0.08)", alignItems: "center", justifyContent: "center" },
    miniMetricValue: { marginTop: 3, color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    miniMetricLabel: { marginTop: 2, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10 },
    scanCard: { borderRadius: 22, borderWidth: 1.5, borderColor: colors.accent, padding: 12, marginBottom: 20, backgroundColor: "rgba(96,165,250,0.06)", shadowColor: colors.accent, shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
    scanFrame: { height: 238, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.04)" },
    scanFoodImage: { width: "100%", height: "100%" },
    scanLine: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 1, shadowRadius: 16 },
    scanPill: { position: "absolute", bottom: 14, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 7, borderWidth: 1, borderColor: colors.accent, backgroundColor: "rgba(0,0,0,0.82)" },
    scanPillText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    macroGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
    macroTile: { width: "48%", minHeight: 78, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.04)", alignItems: "center", justifyContent: "center", padding: 10 },
    macroLabel: { marginTop: 5, color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 11 },
    macroValue: { marginTop: 2, color: colors.text, fontFamily: fonts.display, fontSize: 16 },
    productShowcaseCard: { borderRadius: 22, borderWidth: 1.5, borderColor: colors.accent, padding: 12, marginBottom: 20, backgroundColor: colors.accentSoft, shadowColor: colors.accent, shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
    productShowcasePreview: { width: "100%", aspectRatio: 2 / 3, maxHeight: 520, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center", overflow: "hidden" },
    productShowcaseImage: { width: "100%", height: "100%" },
    productPhoneShell: { width: 214, height: 330, borderRadius: 36, borderWidth: 3, borderColor: colors.borderStrong, backgroundColor: colors.inverseSurface, padding: 8, shadowColor: "#000000", shadowOpacity: 0.34, shadowRadius: 18, shadowOffset: { width: 0, height: 12 } },
    productPhoneSideButtonLeft: { position: "absolute", left: -5, top: 90, width: 4, height: 36, borderRadius: 4, backgroundColor: colors.borderStrong },
    productPhoneSideButtonRight: { position: "absolute", right: -5, top: 118, width: 4, height: 48, borderRadius: 4, backgroundColor: colors.borderStrong },
    productPhoneScreen: { flex: 1, borderRadius: 28, backgroundColor: colors.background, overflow: "hidden", paddingHorizontal: 11, paddingTop: 10, paddingBottom: 11 },
    productPhoneStatus: { minHeight: 15, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    productPhoneTime: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11 },
    productPhoneSignal: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
    productPhoneSignalBar: { width: 3, height: 6, borderRadius: 2, backgroundColor: colors.text },
    productPhoneSignalBarTall: { height: 9 },
    productPhoneBattery: { width: 13, height: 7, borderRadius: 3, borderWidth: 1, borderColor: colors.text, backgroundColor: colors.accent },
    productPhoneNotch: { position: "absolute", top: 9, alignSelf: "center", width: 58, height: 17, borderRadius: 10, backgroundColor: colors.inverseSurface, zIndex: 2 },
    productPhoneHeader: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 },
    productPhoneIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentStrong, alignItems: "center", justifyContent: "center" },
    productPhoneHeaderCopy: { flex: 1, minWidth: 0 },
    productPhoneBrand: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 7.5, lineHeight: 10, textTransform: "uppercase", letterSpacing: 1 },
    productPhoneTitle: { marginTop: 1, color: colors.text, fontFamily: fonts.display, fontSize: 14.5, lineHeight: 18 },
    productPhoneHero: { marginTop: 12, minHeight: 100, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.elevated, padding: 11 },
    productPhoneHeroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
    productPhoneMetricValue: { color: colors.text, fontFamily: fonts.display, fontSize: 27, lineHeight: 31 },
    productPhoneMetricLabel: { marginTop: 1, color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 9, lineHeight: 12 },
    productPhoneRing: { width: 50, height: 50, borderRadius: 25, borderWidth: 4, borderColor: colors.accent, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
    productPhoneRingText: { color: colors.text, fontFamily: fonts.display, fontSize: 12, lineHeight: 15 },
    productPhoneProgressTrack: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceMuted, overflow: "hidden", marginTop: 11 },
    productPhoneProgressFill: { height: "100%", borderRadius: 6, backgroundColor: colors.accent },
    productPhoneHeroCopy: { marginTop: 8, color: colors.textMuted, fontFamily: fonts.body, fontSize: 9.2, lineHeight: 13 },
    productPhoneRows: { marginTop: 9, gap: 6 },
    productPhoneRow: { minHeight: 34, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 8 },
    productPhoneRowIcon: { width: 22, height: 22, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
    productPhoneRowCopy: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    productPhoneRowLabel: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11 },
    productPhoneRowValue: { color: colors.text, fontFamily: fonts.display, fontSize: 9.5, lineHeight: 12 },
    productPhoneBarChart: { marginTop: 9, height: 38, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: 12, paddingVertical: 7 },
    productPhoneBarSlot: { width: 13, height: "100%", borderRadius: 7, backgroundColor: colors.surfaceMuted, justifyContent: "flex-end", overflow: "hidden" },
    productPhoneBar: { width: "100%", borderRadius: 7, backgroundColor: colors.accent },
    productPhoneChips: { marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 5 },
    productPhoneChip: { minHeight: 20, borderRadius: radii.pill, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentStrong, alignItems: "center", justifyContent: "center", paddingHorizontal: 7 },
    productPhoneChipText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 7.4, lineHeight: 10 },
    productShowcaseTop: { minHeight: 132, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
    productShowcaseIcon: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, borderColor: "rgba(96,165,250,0.36)", backgroundColor: "rgba(96,165,250,0.12)", alignItems: "center", justifyContent: "center" },
    productShowcaseMetric: { position: "absolute", right: 12, top: 12, minHeight: 48, borderRadius: 16, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 11, shadowColor: colors.accent, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
    productShowcaseMetricValue: { color: colors.onAccent, fontFamily: fonts.display, fontSize: 17, lineHeight: 20 },
    productShowcaseMetricLabel: { color: colors.onAccentMuted, fontFamily: fonts.labelStrong, fontSize: 9.5, lineHeight: 12 },
    productShowcaseBars: { gap: 9, marginTop: 14 },
    productShowcaseBar: { height: 10, borderRadius: 6, backgroundColor: "rgba(96,165,250,0.32)" },
    productShowcaseBarShort: { width: "46%" },
    productShowcaseBarMid: { width: "68%" },
    productShowcaseBarLong: { width: "86%", backgroundColor: colors.accent },
    productShowcaseChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
    productShowcaseChip: { minHeight: 32, borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(96,165,250,0.34)", backgroundColor: "rgba(96,165,250,0.1)", alignItems: "center", justifyContent: "center", paddingHorizontal: 11 },
    productShowcaseChipText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 10.5, lineHeight: 14 },

    goalGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    goalTile: { width: "48%", minHeight: 116, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.035)", padding: 12, justifyContent: "center" },
    goalTileSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.16)", shadowColor: colors.accent, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
    goalIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.42)", backgroundColor: "rgba(96,165,250,0.08)", marginBottom: 10 },
    goalIconSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)" },
    goalTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 13, lineHeight: 17 },
    goalSubtitle: { marginTop: 4, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10, lineHeight: 14 },
    goalPreviewCard: { marginTop: 12, minHeight: 68, borderRadius: 16, borderWidth: 1, borderColor: "rgba(96,165,250,0.32)", backgroundColor: "rgba(96,165,250,0.09)", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 13 },
    goalPreviewIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(96,165,250,0.14)", borderWidth: 1, borderColor: "rgba(96,165,250,0.34)" },
    goalPreviewCopy: { flex: 1, minWidth: 0 },
    goalPreviewLabel: { color: "rgba(255,255,255,0.58)", fontFamily: fonts.labelStrong, fontSize: 10, lineHeight: 14, textTransform: "uppercase", letterSpacing: 1 },
    goalPreviewTitle: { marginTop: 2, color: colors.text, fontFamily: fonts.display, fontSize: 15, lineHeight: 20 },

    chartCard: { borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", padding: 14 },
    chartHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
    chartTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    chartTag: { color: "rgba(255,255,255,0.56)", fontFamily: fonts.labelStrong, fontSize: 10 },
    chartArea: { height: 210, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.28)", overflow: "hidden", position: "relative", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
    chartLine: { position: "absolute", height: 3, borderRadius: 2 },
    chartLineSoft: { left: 28, right: 28, top: 76, backgroundColor: "rgba(255,255,255,0.18)" },
    chartLineAccentOne: { left: 40, width: 150, top: 116, backgroundColor: colors.accent, transform: [{ rotate: "18deg" }] },
    chartLineAccentTwo: { right: 34, width: 138, top: 91, backgroundColor: colors.accent, transform: [{ rotate: "-27deg" }] },
    chartDotStart: { position: "absolute", left: 28, top: 68, width: 12, height: 12, borderRadius: 6, backgroundColor: "#000000", borderWidth: 2, borderColor: colors.accent },
    chartDotEnd: { position: "absolute", right: 28, bottom: 43, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
    chartLabelLeft: { position: "absolute", left: 25, bottom: 18, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10 },
    chartLabelRight: { position: "absolute", right: 24, bottom: 18, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10 },
    chartNote: { color: "rgba(255,255,255,0.7)", fontFamily: fonts.body, fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 13 },

    compareCard: { minHeight: 248, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 24, padding: 18 },
    compareColumn: { width: 112, alignItems: "center" },
    compareLabel: { color: colors.text, fontFamily: fonts.display, fontSize: 12, textAlign: "center", marginBottom: 12 },
    compareBarWrap: { width: 74, height: 132, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)", justifyContent: "flex-end", overflow: "hidden" },
    compareBarSmall: { height: 42, backgroundColor: "rgba(255,255,255,0.28)" },
    compareBarTall: { height: 118, backgroundColor: colors.accent },
    compareValue: { marginTop: 9, color: "rgba(255,255,255,0.7)", fontFamily: fonts.labelStrong, fontSize: 12 },
    compareValueAccent: { marginTop: 9, color: colors.accent, fontFamily: fonts.display, fontSize: 14 },
    explainCard: { marginTop: 11, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 13 },
    explainText: { flex: 1, color: "rgba(255,255,255,0.72)", fontFamily: fonts.labelStrong, fontSize: 11, lineHeight: 15 },

    trainingGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    trainingTile: { width: "48%", minHeight: 112, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.035)", padding: 12, justifyContent: "center" },
    trainingTileSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.16)" },
    trainingTitle: { marginTop: 9, color: colors.text, fontFamily: fonts.display, fontSize: 13, lineHeight: 17 },
    trainingSubtitle: { marginTop: 3, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10, lineHeight: 14 },
    sectionLabel: { color: "rgba(255,255,255,0.72)", fontFamily: fonts.labelStrong, fontSize: 12, marginTop: 15, marginBottom: 9 },
    habitGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    habitChip: { minHeight: 38, borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11 },
    habitChipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    habitText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 11 },
    habitTextSelected: { color: "#04111F" },

    permissionList: { gap: 12 },
    permissionCard: { minHeight: 106, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
    permissionIcon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft },
    permissionCopy: { flex: 1, minWidth: 0 },
    permissionTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 14, lineHeight: 19 },
    permissionText: { marginTop: 4, color: colors.textMuted, fontFamily: fonts.body, fontSize: 11, lineHeight: 15 },
    permissionButton: { minWidth: 64, minHeight: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, backgroundColor: colors.accent },
    permissionButtonText: { color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 11 },

    setupCard: { borderRadius: 20, borderWidth: 1, borderColor: "rgba(96,165,250,0.28)", backgroundColor: "rgba(96,165,250,0.08)", padding: 16 },
    setupPercent: { color: colors.text, fontFamily: fonts.display, fontSize: 44, lineHeight: 50, textAlign: "center", marginBottom: 12 },
    setupBarTrack: { height: 8, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.16)", overflow: "hidden", marginBottom: 15 },
    setupBarFill: { width: "92%", height: "100%", borderRadius: 5, backgroundColor: colors.accent },
    setupChecklist: { gap: 9 },
    setupRow: { minHeight: 30, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    setupLabel: { color: colors.text, fontFamily: fonts.body, fontSize: 12 },
    reviewHeroCard: { borderRadius: 20, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft, padding: 14 },
    reviewHeroPreview: { height: 168, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, marginBottom: 13 },
    reviewHeroPreviewImage: { width: "100%", height: "100%" },
    reviewHeroTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 13 },
    reviewHeroIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.38)", backgroundColor: "rgba(96,165,250,0.13)" },
    reviewHeroCopy: { flex: 1, minWidth: 0 },
    reviewHeroLabel: { color: "rgba(255,255,255,0.58)", fontFamily: fonts.labelStrong, fontSize: 10, lineHeight: 14, textTransform: "uppercase", letterSpacing: 1 },
    reviewHeroTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18, lineHeight: 23 },
    reviewMetricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    reviewList: { gap: 9, marginTop: 12 },
    reviewRow: { minHeight: 58, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.13)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12 },
    reviewRowIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(96,165,250,0.1)", borderWidth: 1, borderColor: "rgba(96,165,250,0.3)" },
    reviewRowCopy: { flex: 1, minWidth: 0 },
    reviewRowLabel: { color: "rgba(255,255,255,0.54)", fontFamily: fonts.body, fontSize: 10, lineHeight: 14 },
    reviewRowValue: { color: colors.text, fontFamily: fonts.display, fontSize: 13, lineHeight: 18 },
    reviewNote: { marginTop: 12, minHeight: 50, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.035)", flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12 },
    reviewNoteText: { flex: 1, color: "rgba(255,255,255,0.66)", fontFamily: fonts.body, fontSize: 11, lineHeight: 16 },
    sourceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    sourceChip: { minHeight: 40, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11 },
    sourceChipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    sourceText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 11 },
    sourceTextSelected: { color: "#04111F" },

    themeChoiceList: { gap: 12, paddingTop: 92 },
    themeChoiceCard: { minHeight: 104, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16 },
    themeChoiceCardSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    themeChoiceIcon: { width: 52, height: 52, borderRadius: 18, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
    themeChoiceIconSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    themeChoiceCopy: { flex: 1, minWidth: 0 },
    themeChoiceTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 16, lineHeight: 21 },
    themeChoiceTitleSelected: { color: colors.text },
    themeChoiceSubtitle: { marginTop: 4, color: colors.textMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
    themeChoiceSubtitleSelected: { color: colors.textSoft },

    welcomeScreenBlock: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 0 },
    welcomeLogoImage: { width: 116, height: 116 },
    welcomeBrand: { marginTop: 18, color: colors.text, fontFamily: fonts.display, fontSize: 34, lineHeight: 42, textAlign: "center" },

    multiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, paddingTop: 28 },
    multiTile: { width: "48%", minHeight: 82, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.035)", padding: 11, alignItems: "center", justifyContent: "center", gap: 8 },
    multiTileSelected: { backgroundColor: colors.accent, borderColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
    multiTileText: { color: colors.text, fontFamily: fonts.display, fontSize: 12, lineHeight: 16, textAlign: "center" },
    multiTileTextSelected: { color: colors.onAccent },
    comingSoonBadge: { alignSelf: "flex-start", borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(96,165,250,0.38)", backgroundColor: "rgba(96,165,250,0.12)", paddingHorizontal: 8, paddingVertical: 3 },
    comingSoonBadgeSelected: { borderColor: colors.onAccentSoft, backgroundColor: colors.onAccentSoft },
    comingSoonText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11, textTransform: "uppercase", letterSpacing: 0.8 },
    comingSoonTextSelected: { color: colors.onAccent },

    weeklyHero: { minHeight: 168, borderRadius: 22, borderWidth: 1, borderColor: "rgba(96,165,250,0.28)", backgroundColor: "rgba(96,165,250,0.08)", alignItems: "center", justifyContent: "center", marginBottom: 14 },
    weeklyValue: { color: colors.text, fontFamily: fonts.display, fontSize: 64, lineHeight: 70 },
    weeklyLabel: { marginTop: 4, color: "rgba(255,255,255,0.64)", fontFamily: fonts.labelStrong, fontSize: 12, lineHeight: 17 },
    weeklyGrid: { flexDirection: "row", gap: 8 },
    weeklyPill: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", alignItems: "center", justifyContent: "center" },
    weeklyPillSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    weeklyPillText: { color: colors.text, fontFamily: fonts.display, fontSize: 15 },
    weeklyPillTextSelected: { color: "#04111F" },

    freeHero: { borderRadius: 22, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft, alignItems: "center", paddingHorizontal: 16, paddingVertical: 18, marginBottom: 12 },
    freeHeroKicker: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 10, lineHeight: 14, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10 },
    freeHeroTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 25, lineHeight: 31, letterSpacing: 0, textAlign: "center" },
    freeHeroSubtitle: { marginTop: 10, color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, textAlign: "center" },
    aiMealHero: { borderRadius: 20, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft, flexDirection: "row", alignItems: "center", gap: 11, padding: 14 },
    aiMealHeroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", shadowColor: colors.accent, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
    aiMealHeroCopy: { flex: 1, minWidth: 0 },
    aiMealHeroEyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11, letterSpacing: 1.2 },
    aiMealHeroTitle: { marginTop: 2, color: colors.text, fontFamily: fonts.display, fontSize: 17, lineHeight: 21 },
    aiMealHeroSubtitle: { marginTop: 3, color: colors.textMuted, fontFamily: fonts.body, fontSize: 10, lineHeight: 14 },
    aiMealTierStack: { width: 104, gap: 6 },
    aiMealStarterPill: { minHeight: 29, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: 7 },
    aiMealStarterText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11, textAlign: "center" },
    aiMealPremiumPill: { minHeight: 29, borderRadius: radii.pill, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 7 },
    aiMealPremiumText: { color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11, textAlign: "center" },
    planCompareSectionHeader: { marginTop: 18, marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    planCompareSectionTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 15, lineHeight: 19 },
    planCompareSectionSubtitle: { marginTop: 2, color: colors.textMuted, fontFamily: fonts.body, fontSize: 10, lineHeight: 14 },
    planCompareScroll: { marginHorizontal: -18 },
    planCompareScrollContent: { paddingHorizontal: 18, paddingBottom: 3 },
    planCompareTable: { width: 616, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
    planCompareHeaderRow: { minHeight: 70, flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.elevated },
    planCompareFeatureHeader: { width: 146, justifyContent: "flex-end", paddingHorizontal: 11, paddingBottom: 11 },
    planCompareFeatureHeaderText: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 9, lineHeight: 12, letterSpacing: 1.1 },
    planComparePlanHeader: { width: 94, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderLeftColor: colors.borderSoft, paddingHorizontal: 5 },
    planCompareStarterHeader: { backgroundColor: colors.accentSoft },
    planComparePremiumHeader: { backgroundColor: colors.accent, gap: 2 },
    planComparePlanName: { color: colors.text, fontFamily: fonts.display, fontSize: 10.5, lineHeight: 14, textAlign: "center" },
    planComparePlanDetail: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 8.5, lineHeight: 11, textAlign: "center" },
    planComparePremiumHeaderText: { color: colors.onAccent },
    planCompareRow: { minHeight: 54, flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
    planCompareRowAlternate: { backgroundColor: colors.surface },
    planCompareFeatureCell: { width: 146, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 9, paddingVertical: 8 },
    planCompareFeatureIcon: { width: 27, height: 27, borderRadius: 9, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
    planCompareFeatureText: { flex: 1, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 10, lineHeight: 13 },
    planCompareValueCell: { width: 94, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, borderLeftWidth: 1, borderLeftColor: colors.borderSoft, paddingHorizontal: 4, paddingVertical: 7 },
    planCompareStarterCell: { backgroundColor: colors.accentSoft },
    planComparePremiumCell: { backgroundColor: colors.card },
    planCompareValueText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 8.8, lineHeight: 12, textAlign: "center" },
    planCompareUnavailableText: { color: colors.textTertiary, fontSize: 13 },
    planCompareConstrainedText: { color: colors.warning },
    planComparePremiumValueText: { color: colors.accent },
    planCompareNote: { marginTop: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft, flexDirection: "row", alignItems: "flex-start", gap: 9, padding: 12 },
    planCompareNoteText: { flex: 1, color: colors.textMuted, fontFamily: fonts.body, fontSize: 10.5, lineHeight: 15 },
    freeBottomCopy: { paddingTop: 9, alignItems: "center", gap: 7 },
    freeCtaNote: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 10.5, lineHeight: 15, textAlign: "center" },
    freeTrustLine: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 10.5, lineHeight: 15, textAlign: "center" },
    freeFooterLink: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 11, lineHeight: 15, textAlign: "center", textDecorationLine: "underline" },

    featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    featureCard: { width: "48%", minHeight: 122, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)", padding: 12, justifyContent: "center" },
    featureCardWide: { width: "100%", minHeight: 98 },
    featureIcon: { width: 38, height: 38, borderRadius: 13, borderWidth: 1, borderColor: "rgba(96,165,250,0.32)", backgroundColor: "rgba(96,165,250,0.1)", alignItems: "center", justifyContent: "center", marginBottom: 10 },
    featureTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 13, lineHeight: 17 },
    featureSubtitle: { marginTop: 4, color: "rgba(255,255,255,0.56)", fontFamily: fonts.body, fontSize: 10.5, lineHeight: 14 },
    previewRail: { marginTop: 14, marginHorizontal: -18 },
    previewRailContent: { paddingHorizontal: 18, gap: 10 },
    previewCard: { width: 132, height: 238, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
    previewImage: { width: "100%", height: "100%" },
    previewLabel: { position: "absolute", left: 8, right: 8, bottom: 8, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 8, backgroundColor: colors.overlay },
    previewTitle: { color: colors.inverseText, fontFamily: fonts.display, fontSize: 12, lineHeight: 15 },
    previewSubtitle: { marginTop: 2, color: colors.onAccentMuted, fontFamily: fonts.body, fontSize: 9.5, lineHeight: 12 },

    testimonialCard: { minHeight: 250, borderRadius: 22, borderWidth: 1, borderColor: "rgba(96,165,250,0.28)", backgroundColor: "rgba(96,165,250,0.08)", padding: 18, justifyContent: "space-between" },
    ratingRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    ratingText: { marginLeft: 6, color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    testimonialQuote: { color: colors.text, fontFamily: fonts.display, fontSize: 21, lineHeight: 28, letterSpacing: 0 },
    testimonialFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
    testimonialName: { color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    testimonialMeta: { marginTop: 2, color: "rgba(255,255,255,0.58)", fontFamily: fonts.body, fontSize: 11 },
    reviewNav: { flexDirection: "row", gap: 8 },
    reviewNavButton: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.05)" },
    giveReviewButton: { marginTop: 16, minHeight: 46, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radii.button, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft },
    giveReviewButtonText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 13 },
    reviewDots: { flexDirection: "row", justifyContent: "center", gap: 7, marginTop: 14 },
    reviewDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.22)" },
    reviewDotActive: { width: 22, backgroundColor: colors.accent },

    buildingScreen: { minHeight: 560, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
    buildingIndex: { color: "rgba(255,255,255,0.34)", fontFamily: fonts.display, fontSize: 11, letterSpacing: 1, marginBottom: 20 },
    buildingIcon: { width: 86, height: 86, borderRadius: 28, borderWidth: 1, borderColor: "rgba(96,165,250,0.38)", backgroundColor: "rgba(96,165,250,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 22 },
    buildingTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 26, lineHeight: 32, textAlign: "center", letterSpacing: 0 },
    buildingText: { marginTop: 12, color: "rgba(255,255,255,0.66)", fontFamily: fonts.labelStrong, fontSize: 13, lineHeight: 18, textAlign: "center" },
    buildingTrack: { width: "100%", height: 8, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.14)", overflow: "hidden", marginTop: 28 },
    buildingFill: { height: "100%", borderRadius: 5, backgroundColor: colors.accent },

    bottomBar: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12, backgroundColor: colors.background },
    railWrap: { marginBottom: 11 },
    railTrack: { flexDirection: "row", gap: 4, marginBottom: 7 },
    railSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.14)" },
    railSegmentFilled: { backgroundColor: "rgba(96,165,250,0.5)" },
    railSegmentActive: { backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
    ctaButton: { minHeight: 50, borderRadius: 13, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11 },
    ctaButtonDisabled: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    ctaText: { color: colors.onAccent, fontFamily: fonts.display, fontSize: 14 },
    ctaTextDisabled: { color: colors.textMuted },
}));
