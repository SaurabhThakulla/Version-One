import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Keyboard, ScrollView, StatusBar, Text, TextInput, TouchableOpacity, View } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RootStackParamList } from "../../types/types";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { logAnalyticsEvent } from "../../services/analytics";
import { saveLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { setFirstLogOfferPending } from "../../store/firstLogOffer";
import type { TextFoodScanItem } from "../../api/textFoodScan";
import ScanProgress from "../../components/ui/ScanProgress";
import { useSetCalorieGoalMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import {
    getDescriptionScanErrorMessage,
    getMealTypeForTime,
    useLogDescribedFood,
} from "../../hooks/useLogDescribedFood";
import { getLocalDateKey } from "../../utils/date";
import { enableAllNotifications } from "../../services/notifications/notificationPreferences";
import {
    promptDevPermission,
    useDevPermissionStore,
    type DevPermissionKey,
} from "../../store/devPermissionStore";
import { isExpoGo } from "../../utils/runtimeEnvironment";
import { colors, createThemedStyles, fonts, getStatusBarStyle, radii } from "../../styling/theme";
import type { ColorScheme } from "../../styling/theme";

const appLogo = require("../../../assets/logo.png");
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
    | "reviews"
    | "notifications"
    | "ready"
    | "firstMeal";
type GoalKey = "loseFat" | "gainMuscle" | "strength" | "healthy" | "endurance";
type SexKey = "male" | "female" | "prefer not to say";
type ActivityKey = "sedentary" | "light" | "moderate" | "very";
type IconName = keyof typeof Ionicons.glyphMap;

const steps: StepKey[] = [
    "themePreference",
    "welcome",
    "sex",
    "age",
    "goal",
    "height",
    "weight",
    "activity",
    "reviews",
    // Asked after the showcases, so the permission prompt lands once the user
    // has seen what the reminders are actually for.
    "notifications",
    "ready",
    // Logged for real, so the first minute ends with a result.
    "firstMeal",
];

function getVisibleSteps(canLogMeal: boolean) {
    return canLogMeal ? steps : steps.filter((step) => step !== "firstMeal");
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
    { key: "loseFat", title: "Lose Fat", subtitle: "Lean routines and steady nutrition", icon: "flame-outline" },
    { key: "gainMuscle", title: "Gain Muscle", subtitle: "Protein and progressive training", icon: "barbell-outline" },
    { key: "strength", title: "Build Strength", subtitle: "Lift better and track progress", icon: "flash-outline" },
    { key: "healthy", title: "Stay Healthy", subtitle: "Simple routines that last", icon: "heart-outline" },
    { key: "endurance", title: "Improve Endurance", subtitle: "Cardio, stamina, and recovery", icon: "pulse-outline" },
];

const activityOptions: Array<{ key: ActivityKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "sedentary", title: "Not active", subtitle: "Mostly sitting day to day", icon: "desktop-outline" },
    { key: "light", title: "Lightly Active", subtitle: "Walks or light movement", icon: "walk-outline" },
    { key: "moderate", title: "Moderately Active", subtitle: "Training a few days per week", icon: "accessibility-outline" },
    { key: "very", title: "Very Active", subtitle: "Hard training or active work", icon: "barbell-outline" },
];

const reviewCards: Array<{ name: string; meta: string; quote: string; rating: string }> = [
    {
        name: "Vikesh Dass",
        meta: "Google Play review",
        quote: "This app makes tracking nutrition completely effortless. The interface is clean, intuitive, and takes the friction out of daily logging.",
        rating: "5.0",
    },
    {
        name: "Darin Cheong",
        meta: "Google Play review",
        quote: "Great App!! Lots of Potential to be one of the best health and fitness app",
        rating: "5.0",
    },
];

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

export default function PreSignupScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<PreSignupRouteProp>();
    const isAdminEntry = route.params?.adminEntry === true;
    const completeSignupOnboarding = useAuthStore((state) => state.completeSignupOnboarding);
    const accessToken = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const { isPremiumUser } = useAdEligibility();
    const todayKey = getLocalDateKey();
    const setCalorieGoalMutation = useSetCalorieGoalMutation();
    const logDescribedFood = useLogDescribedFood(todayKey);
    const [mealText, setMealText] = useState("");
    const [mealError, setMealError] = useState<string | null>(null);
    const [isLoggingMeal, setIsLoggingMeal] = useState(false);
    const [loggedItems, setLoggedItems] = useState<TextFoodScanItem[]>([]);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const scrollRef = useRef<ScrollView>(null);

    const [stepIndex, setStepIndex] = useState(0);
    // Notifications are opted in by default; the switch lets the user decline
    // before the OS prompt is ever shown.
    const [notificationsOptIn, setNotificationsOptIn] = useState(true);
    const [isRequestingNotifications, setIsRequestingNotifications] = useState(false);
    const hasRequestedNotificationsRef = useRef(false);
    const devPermissionGrants = useDevPermissionStore((state) => state.granted);
    // Every choice starts answered with a neutral default, so each screen can
    // be passed with a single tap; the user only changes what does not fit.
    const [sex, setSex] = useState<SexKey | null>("prefer not to say");
    const [age, setAge] = useState(24);
    const [measurementSystem, setMeasurementSystem] = useState<MeasurementSystem>("metric");
    const [heightCm, setHeightCm] = useState(180);
    const [weightKg, setWeightKg] = useState(67);
    const [goalsSelected, setGoalsSelected] = useState<GoalKey[]>(["healthy"]);
    const hasPickedGoalRef = useRef(false);
    const [activity, setActivity] = useState<ActivityKey | null>("moderate");

    const incomingOpacity = useRef(new Animated.Value(1)).current;
    const incomingTranslate = useRef(new Animated.Value(0)).current;
    const isAnimatingRef = useRef(false);
    const onboardingStartedRef = useRef(false);

    const currentStep = steps[stepIndex];
    // Which permission, if any, this step is responsible for asking about.
    const devPermissionForStep: DevPermissionKey | null =
        currentStep === "notifications" ? "notifications" : null;
    const devPermissionGranted = devPermissionForStep
        ? devPermissionGrants[devPermissionForStep]
        : false;
    const heightInches = Math.round(heightCm * INCHES_PER_CM);
    const weightPounds = Math.round(weightKg * POUNDS_PER_KG);
    const visibleSteps = useMemo(
        () => getVisibleSteps(Boolean(accessToken) && !isAdminEntry),
        [accessToken, isAdminEntry]
    );
    const currentVisibleIndex = Math.max(0, visibleSteps.indexOf(currentStep));
    const primaryGoal = goalsSelected[0] ?? null;
    const selectedGoal = goals.find((item) => item.key === primaryGoal);
    const selectedActivity = activityOptions.find((item) => item.key === activity);
    const selectedGoalTitles = goals
        .filter((item) => goalsSelected.includes(item.key))
        .map((item) => item.title);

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

        return { calorieGoal, proteinGoal, carbsGoal, fatGoal };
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

    const toggleGoal = (nextGoal: GoalKey) => {
        selectionHaptic();
        // The first pick replaces the "Stay Healthy" default instead of joining
        // it: the plan is built from the first goal, so a default left in front
        // would decide the calories for someone who chose to lose fat.
        if (!hasPickedGoalRef.current) {
            hasPickedGoalRef.current = true;
            setGoalsSelected([nextGoal]);
            return;
        }
        setGoalsSelected((current) =>
            current.includes(nextGoal)
                ? current.filter((item) => item !== nextGoal)
                : [...current, nextGoal]
        );
    };

    const savePlan = async () => {
        successHaptic();
        void logAnalyticsEvent("onboarding_completed", {
            step_count: visibleSteps.length,
        });

        if (isAdminEntry) {
            navigation.replace("SubscriptionPaywall");
            return;
        }

        await saveLocalOnboardingPlan({
            ...planSummary,
            measurementSystem,
            goal: primaryGoal ?? "healthy",
            activity: activity ?? "moderate",
            generatedAt: new Date().toISOString(),
        });

        if (!accessToken) {
            navigation.reset({ index: 0, routes: [{ name: "Signup" }] });
            return;
        }

        void completeSignupOnboarding().catch(() => undefined);
        // Saved here so Home shows the target straight away. If it fails, the
        // diary applies the plan stored on the device.
        void setCalorieGoalMutation.mutateAsync({
            calories: planSummary.calorieGoal,
            protein: planSummary.proteinGoal,
            carbs: planSummary.carbsGoal,
            fat: planSummary.fatGoal,
            effectiveDate: todayKey,
        }).catch(() => undefined);
        if (userId) await setFirstLogOfferPending(userId, true);
        animateTo(steps.indexOf("firstMeal"));
    };

    const logFirstMeal = async () => {
        const description = mealText.trim();
        if (!description || isLoggingMeal) return;

        Keyboard.dismiss();
        setMealError(null);
        setIsLoggingMeal(true);
        try {
            const items = await logDescribedFood(description, getMealTypeForTime());
            if (items.length === 0) {
                setMealError("Couldn't recognise any food in that. Try rephrasing.");
                return;
            }
            successHaptic();
            void logAnalyticsEvent("onboarding_first_meal_logged");
            setLoggedItems(items);
        } catch (error) {
            setMealError(getDescriptionScanErrorMessage(error));
        } finally {
            setIsLoggingMeal(false);
        }
    };

    // The plans follow the first log, over Main (Home). Skipping the meal goes
    // straight to Home, and MainShell shows them after the first log there.
    const leaveOnboarding = async () => {
        if (loggedItems.length === 0 || isPremiumUser) {
            navigation.reset({ index: 0, routes: [{ name: "Main" }] });
            return;
        }
        if (userId) await setFirstLogOfferPending(userId, false);
        navigation.reset({
            index: 1,
            routes: [{ name: "Main" }, { name: "SubscriptionPaywall" }],
        });
    };

    const canContinue = useMemo(() => {
        if (currentStep === "sex") return sex !== null;
        if (currentStep === "goal") return goalsSelected.length > 0;
        if (currentStep === "activity") return activity !== null;
        if (currentStep === "firstMeal") {
            return loggedItems.length > 0 || (mealText.trim().length > 0 && !isLoggingMeal);
        }
        return true;
    }, [activity, currentStep, goalsSelected.length, isLoggingMeal, loggedItems.length, mealText, sex]);

    const advanceToNextStep = () => {
        if (currentStep === "ready") {
            void savePlan();
            return;
        }
        if (currentStep === "firstMeal") {
            void (loggedItems.length > 0 ? leaveOnboarding() : logFirstMeal());
            return;
        }

        const nextStep = visibleSteps[currentVisibleIndex + 1];
        if (nextStep) {
            animateTo(steps.indexOf(nextStep));
        }
    };

    // Declining here is a choice, not a failure: skip the OS prompt entirely,
    // so the permission can still be asked for later from Settings.
    const skipNotifications = () => {
        if (isAnimatingRef.current || isRequestingNotifications) return;
        lightImpact();
        setNotificationsOptIn(false);
        hasRequestedNotificationsRef.current = true;
        advanceToNextStep();
    };

    const goNext = () => {
        if (
            !canContinue ||
            isAnimatingRef.current ||
            isRequestingNotifications
        ) {
            return;
        }

        lightImpact();

        // Expo Go cannot open a real OS prompt for these, so a stand-in dialog
        // takes its place at the same moment, and the answer is recorded as a
        // test override. Either choice continues onboarding.
        if (isExpoGo && devPermissionForStep && !devPermissionGranted) {
            promptDevPermission(devPermissionForStep, () => advanceToNextStep());
            return;
        }

        // Show the OS permission prompt while this step is still on screen, so
        // it reads as a response to what was just explained. Only once, and a
        // failure never blocks onboarding.
        if (
            currentStep === "notifications" &&
            notificationsOptIn &&
            !hasRequestedNotificationsRef.current
        ) {
            hasRequestedNotificationsRef.current = true;
            setIsRequestingNotifications(true);
            void enableAllNotifications()
                .catch(() => undefined)
                .finally(() => {
                    setIsRequestingNotifications(false);
                    advanceToNextStep();
                });
            return;
        }

        advanceToNextStep();
    };

    const goBack = () => {
        if (currentVisibleIndex <= 0 || isAnimatingRef.current || isLoggingMeal) return;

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
                subtitle="This keeps calorie estimates realistic."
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

    // Both reviews at once as plain quotes -- two do not need a carousel. No
    // "rate us" here either: asking before the app has been used spends the
    // store's review prompt on someone with nothing to say yet.
    const renderReviewsStep = (_index: number) => (
        <View style={styles.reviewsScreen}>
            <View style={styles.reviewsStars}>
                {[0, 1, 2, 3, 4].map((item) => (
                    <Ionicons key={item} name="star" size={20} color={colors.warning} />
                ))}
            </View>
            <Text style={styles.reviewsTitle}>Loved by people who train</Text>
            <Text style={styles.reviewsSubtitle}>From our Google Play reviews.</Text>

            {reviewCards.map((review) => (
                <View key={review.name} style={styles.reviewsCard}>
                    <Text style={styles.reviewsQuote}>"{review.quote}"</Text>
                    <View style={styles.reviewsFooter}>
                        <Text style={styles.reviewsName}>{review.name}</Text>
                        <View style={styles.reviewsCardStars}>
                            {[0, 1, 2, 3, 4].map((item) => (
                                <Ionicons key={item} name="star" size={12} color={colors.warning} />
                            ))}
                        </View>
                    </View>
                </View>
            ))}
        </View>
    );

    const renderReadyStep = (_index: number) => {
        const macros = [
            { label: "Protein", grams: planSummary.proteinGoal, calories: planSummary.proteinGoal * 4, tint: colors.accent },
            { label: "Carbs", grams: planSummary.carbsGoal, calories: planSummary.carbsGoal * 4, tint: colors.warning },
            { label: "Fat", grams: planSummary.fatGoal, calories: planSummary.fatGoal * 9, tint: colors.success },
        ];

        return (
            <View style={styles.readyScreen}>
                <Text style={styles.readyTitle}>Your plan is ready</Text>
                <Text style={styles.readySubtitle}>Here's what to aim for each day.</Text>

                <View style={styles.readyCard}>
                    <Text style={styles.readyEyebrow}>DAILY TARGET</Text>
                    <Text style={styles.readyCalories}>
                        {planSummary.calorieGoal.toLocaleString()}
                        <Text style={styles.readyCaloriesUnit}> kcal</Text>
                    </Text>

                    <View style={styles.readyBar}>
                        {macros.map((macro) => (
                            <View
                                key={macro.label}
                                style={[styles.readyBarSegment, { flex: macro.calories, backgroundColor: macro.tint }]}
                            />
                        ))}
                    </View>

                    <View style={styles.readyMacros}>
                        {macros.map((macro) => (
                            <View key={macro.label} style={styles.readyMacro}>
                                <View style={styles.readyMacroLabelRow}>
                                    <View style={[styles.readyMacroDot, { backgroundColor: macro.tint }]} />
                                    <Text style={styles.readyMacroLabel}>{macro.label}</Text>
                                </View>
                                <Text style={styles.readyMacroValue}>{macro.grams}g</Text>
                            </View>
                        ))}
                    </View>
                </View>

                <Text style={styles.readyNote}>You can change this anytime in Settings.</Text>
            </View>
        );
    };

    const renderFirstMealStep = (index: number) => {
        const total = Math.round(loggedItems.reduce((sum, item) => sum + item.calories, 0));

        return (
            <View style={styles.screenBlock}>
                <StepHeader
                    index={index}
                    label="First log"
                    title={loggedItems.length > 0 ? "Your first meal is logged" : "What did you last eat?"}
                    subtitle={
                        loggedItems.length > 0
                            ? `${total.toLocaleString()} of your ${planSummary.calorieGoal.toLocaleString()} kcal today.`
                            : "Type it in your own words, with how much. We work out the calories."
                    }
                />
                {loggedItems.length > 0 ? (
                    <View style={styles.mealCard}>
                        {loggedItems.map((item, itemIndex) => (
                            <View key={itemIndex} style={styles.mealRow}>
                                <View style={styles.mealRowCopy}>
                                    <Text style={styles.mealName}>{item.name}</Text>
                                    {item.quantity ? <Text style={styles.mealQuantity}>{item.quantity}</Text> : null}
                                </View>
                                <Text style={styles.mealName}>{Math.round(item.calories)} kcal</Text>
                            </View>
                        ))}
                    </View>
                ) : (
                    <>
                        <TextInput
                            accessibilityLabel="What did you last eat?"
                            style={styles.mealInput}
                            value={mealText}
                            onChangeText={setMealText}
                            editable={!isLoggingMeal}
                            placeholder="2 chapati with 1 bowl dal"
                            placeholderTextColor={colors.textMuted}
                            maxLength={300}
                            returnKeyType="done"
                            onSubmitEditing={() => void logFirstMeal()}
                        />
                        {mealError ? (
                            <Text accessibilityRole="alert" style={styles.mealError}>{mealError}</Text>
                        ) : null}
                        {isLoggingMeal ? (
                            <ScanProgress
                                compact
                                expectedMs={5000}
                                steps={["Understanding your meal", "Adding up the calories"]}
                            />
                        ) : null}
                    </>
                )}
            </View>
        );
    };

    // Modelled on how Duolingo, Headspace and Cal AI ask: show the notification
    // itself, make one promise, and let a big button and a quiet "Maybe later"
    // decide it -- no switch to flip before the real question.
    const renderNotificationsStep = (_index: number) => (
        <View style={styles.notifyScreen}>
            <View style={styles.notifyPreviewStack}>
                <View style={[styles.notifyCard, styles.notifyCardBack]}>
                    <NotificationPreviewCard
                        title="Daily check-in"
                        body="See how today went and set up tomorrow."
                    />
                </View>
                <View style={styles.notifyCard}>
                    <NotificationPreviewCard
                        title="🔥 Don't break your streak"
                        body="Log today's workout to keep it going."
                    />
                </View>
            </View>

            <Text style={styles.notifyTitle}>Never miss a day</Text>
            <Text style={styles.notifySubtitle}>
                One reminder a day keeps your streak alive.{"\n"}No spam. Change it anytime in Settings.
            </Text>
        </View>
    );

    const renderStep = (index: number) => {
        const step = steps[index];
        const displayIndex = getDisplayIndex(index);

        if (step === "notifications") return renderNotificationsStep(displayIndex);

        if (step === "themePreference") return renderThemePreferenceStep(displayIndex);
        if (step === "welcome") return renderWelcomeStep(displayIndex);
        if (step === "sex") return renderSexStep(displayIndex);
        if (step === "age") return renderAgeStep(displayIndex);
        if (step === "goal") return renderGoalStep(displayIndex);
        if (step === "height") return renderHeightStep(displayIndex);
        if (step === "weight") return renderWeightStep(displayIndex);
        if (step === "activity") return renderActivityStep(displayIndex);
        if (step === "reviews") return renderReviewsStep(displayIndex);
        if (step === "firstMeal") return renderFirstMealStep(displayIndex);
        return renderReadyStep(displayIndex);
    };

    const ctaLabel = currentStep === "welcome"
        ? "Get Started"
        : currentStep === "ready"
            ? "Let's get started"
            : currentStep === "notifications"
                ? "Turn on notifications"
                : currentStep === "firstMeal"
                    ? loggedItems.length > 0 ? "Continue" : "Log it"
                    : "Continue";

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
                keyboardShouldPersistTaps="handled"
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
                    {/* Onboarding is the first thing a new install shows, so an
                        existing user reinstalling would otherwise have no route
                        to their account before the signup step at the end. */}
                    {currentStep === "notifications" ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            disabled={isRequestingNotifications}
                            style={styles.onboardingLoginLink}
                            onPress={skipNotifications}
                        >
                            <Text style={styles.onboardingLoginText}>Maybe later</Text>
                        </TouchableOpacity>
                    ) : null}
                    {currentStep === "firstMeal" && loggedItems.length === 0 ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            disabled={isLoggingMeal}
                            style={styles.onboardingLoginLink}
                            onPress={() => void leaveOnboarding()}
                        >
                            <Text style={styles.onboardingLoginText}>Skip for now</Text>
                        </TouchableOpacity>
                    ) : null}
                    {currentStep === "welcome" && !isAdminEntry && !accessToken ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            style={styles.onboardingLoginLink}
                            onPress={() => navigation.navigate("Login")}
                        >
                            <Text style={styles.onboardingLoginText}>
                                Already have an account? Log in
                            </Text>
                        </TouchableOpacity>
                    ) : null}
            </View>
        </SafeAreaView>
    );
}

function NotificationPreviewCard({ title, body }: { title: string; body: string }) {
    return (
        <>
            <View style={styles.notifyCardHeader}>
                <Image source={appLogo} style={styles.notifyAppIcon} resizeMode="contain" />
                <Text style={styles.notifyAppName}>AURAX FIT</Text>
                <Text style={styles.notifyTime}>now</Text>
            </View>
            <Text style={styles.notifyCardTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.notifyCardBody} numberOfLines={2}>{body}</Text>
        </>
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
    reviewsScreen: { paddingTop: 24 },
    reviewsStars: { flexDirection: "row", gap: 4 },
    reviewsTitle: { marginTop: 14, color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
    reviewsSubtitle: { marginTop: 6, marginBottom: 20, color: colors.textMuted, fontFamily: fonts.body, fontSize: 15 },
    reviewsCard: { marginTop: 12, padding: 20, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    reviewsQuote: { color: colors.text, fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
    reviewsFooter: { marginTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    reviewsName: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 13 },
    reviewsCardStars: { flexDirection: "row", gap: 2 },
    readyScreen: { paddingTop: 24 },
    readyTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
    readySubtitle: { marginTop: 6, color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
    readyCard: { marginTop: 32, padding: 22, borderRadius: 24, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    readyEyebrow: { color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 11, letterSpacing: 1.2 },
    readyCalories: { marginTop: 8, color: colors.text, fontFamily: fonts.display, fontSize: 48, lineHeight: 54 },
    readyCaloriesUnit: { color: colors.textMuted, fontFamily: fonts.label, fontSize: 18 },
    readyBar: { marginTop: 22, height: 10, flexDirection: "row", gap: 4 },
    readyBarSegment: { height: "100%", borderRadius: 5 },
    readyMacros: { marginTop: 18, flexDirection: "row" },
    readyMacro: { flex: 1, gap: 4 },
    readyMacroLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    readyMacroDot: { width: 8, height: 8, borderRadius: 4 },
    readyMacroLabel: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
    readyMacroValue: { color: colors.text, fontFamily: fonts.heading, fontSize: 20 },
    readyNote: { marginTop: 18, color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
    mealInput: { minHeight: 52, paddingHorizontal: 14, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontFamily: fonts.body, fontSize: 16 },
    mealError: { marginTop: 10, color: colors.danger, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
    mealCard: { paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    mealRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
    mealRowCopy: { flex: 1 },
    mealName: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 15 },
    mealQuantity: { marginTop: 2, color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
    notifyScreen: { flex: 1, minHeight: 460, alignItems: "center", justifyContent: "center", paddingTop: 24 },
    notifyPreviewStack: { width: "100%", alignItems: "center", marginBottom: 40 },
    notifyCard: { width: "100%", borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 16, paddingVertical: 14, shadowColor: "#000000", shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
    notifyCardBack: { position: "absolute", top: -14, width: "90%", opacity: 0.5, elevation: 2 },
    notifyCardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
    notifyAppIcon: { width: 20, height: 20, borderRadius: 5 },
    notifyAppName: { flex: 1, color: colors.textMuted, fontFamily: fonts.labelStrong, fontSize: 11, letterSpacing: 0.6 },
    notifyTime: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 11 },
    notifyCardTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 15 },
    notifyCardBody: { marginTop: 2, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
    notifyTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 36, textAlign: "center" },
    notifySubtitle: { marginTop: 10, color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, textAlign: "center" },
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
    optionTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 12, lineHeight: 16, textAlign: "center" },
    optionTitleSelected: { color: colors.onAccent },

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
    metricUnit: { color: colors.textMuted, fontSize: 12, fontFamily: fonts.body },
    pickerFrame: { height: PICKER_ITEM_HEIGHT * PICKER_VISIBLE_ITEMS, borderRadius: 18, overflow: "hidden", backgroundColor: "transparent" },
    pickerCenterBand: { position: "absolute", left: 10, right: 10, top: PICKER_ITEM_HEIGHT * 2, height: PICKER_ITEM_HEIGHT, borderRadius: 12, backgroundColor: "rgba(96,165,250,0.16)", zIndex: 1 },
    pickerItem: { height: PICKER_ITEM_HEIGHT, alignItems: "center", justifyContent: "center" },
    pickerItemText: { color: colors.textMuted, fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
    pickerItemTextSelected: { color: colors.text, fontSize: 27, lineHeight: 32 },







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







    bottomBar: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12, backgroundColor: colors.background },
    railWrap: { marginBottom: 11 },
    railTrack: { flexDirection: "row", gap: 4, marginBottom: 7 },
    railSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.surfaceMuted },
    railSegmentFilled: { backgroundColor: "rgba(96,165,250,0.5)" },
    railSegmentActive: { backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
    onboardingLoginLink: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
    onboardingLoginText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13, opacity: 0.86 },

    ctaButton: { minHeight: 50, borderRadius: 13, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11 },
    ctaButtonDisabled: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    ctaText: { color: colors.onAccent, fontFamily: fonts.display, fontSize: 14 },
    ctaTextDisabled: { color: colors.textMuted },
}));
