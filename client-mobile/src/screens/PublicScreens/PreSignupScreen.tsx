import { createThemedStyles } from "../../styling/theme";
import { useMemo, useRef, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    StyleSheet,
    Animated,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import { RootStackParamList } from "../../types/types";
import { colors, fonts, radii, type } from "../../styling/theme";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type StepKey =
    | "fitness"
    | "habits"
    | "diet"
    | "tracking"
    | "routine"
    | "community"
    | "lifestyle"
    | "pricing";

type Choice = {
    title: string;
    description: string;
};

type PricingPlan = {
    id: string;
    name: string;
    price: string;
    tag: string;
    benefits: string[];
};

type Step =
    | {
        key: Exclude<StepKey, "pricing">;
        title: string;
        subtitle: string;
        label: string;
        choices: Choice[];
    }
    | {
        key: "pricing";
        title: string;
        subtitle: string;
        label: string;
        plans: PricingPlan[];
    };

const steps: Step[] = [
    {
        key: "fitness",
        label: "GOAL",
        title: "What should AURA help you improve?",
        subtitle: "Choose the goal that feels most important right now.",
        choices: [
            { title: "Healthy weight management", description: "Build better food and activity habits." },
            { title: "Build strength", description: "Track workouts, progress and consistency." },
            { title: "Improve endurance", description: "Stay active with steps, cardio and weekly goals." },
            { title: "Overall wellness", description: "Balance habits, fitness, diet and recovery." },
        ],
    },
    {
        key: "habits",
        label: "HABITS",
        title: "Which daily habits need work?",
        subtitle: "AURA works best when your routine is simple and consistent.",
        choices: [
            { title: "Better sleep", description: "Improve your recovery and daily energy." },
            { title: "Meditation", description: "Build calm and focus into your day." },
            { title: "Reading", description: "Create a steady personal growth habit." },
            { title: "Journaling", description: "Reflect on progress, mood and mindset." },
        ],
    },
    {
        key: "diet",
        label: "NUTRITION",
        title: "How should we guide your meals?",
        subtitle: "This helps AURA shape your nutrition diary experience.",
        choices: [
            { title: "No preference", description: "Flexible food tracking without restrictions." },
            { title: "Vegetarian", description: "Meal guidance based on vegetarian options." },
            { title: "High-protein", description: "Focus on protein targets and macro balance." },
            { title: "Simple calorie tracking", description: "Keep food logging fast and practical." },
        ],
    },
    {
        key: "tracking",
        label: "TRACKING",
        title: "What do you want to track first?",
        subtitle: "Pick the area you want to see on your dashboard most often.",
        choices: [
            { title: "Calories and macros", description: "Food, protein, carbs and fat tracking." },
            { title: "Steps and water", description: "Daily movement and hydration progress." },
            { title: "Workouts", description: "Exercises, sets, progress and streaks." },
            { title: "All-in-one report", description: "A combined health and habit summary." },
        ],
    },
    {
        key: "routine",
        label: "ROUTINE",
        title: "How intense should your plan feel?",
        subtitle: "Choose a pace that you can realistically follow.",
        choices: [
            { title: "Light", description: "Small daily actions with low pressure." },
            { title: "Balanced", description: "A practical routine for steady progress." },
            { title: "Focused", description: "More structure with stronger accountability." },
            { title: "Challenge mode", description: "Higher commitment with weekly targets." },
        ],
    },
    {
        key: "community",
        label: "COMMUNITY",
        title: "How do you stay accountable?",
        subtitle: "AURA can feel private, social, or competitive based on your style.",
        choices: [
            { title: "Solo tracking", description: "Keep progress private and personal." },
            { title: "Leaderboard", description: "Compete through XP, streaks and levels." },
            { title: "Group challenges", description: "Join community goals and weekly tasks." },
            { title: "Accountability buddy", description: "Stay consistent with one trusted person." },
        ],
    },
    {
        key: "lifestyle",
        label: "FOCUS",
        title: "What matters most this season?",
        subtitle: "This helps AURA prioritize the right reports and reminders.",
        choices: [
            { title: "Physical fitness", description: "Workouts, activity and body performance." },
            { title: "Mental clarity", description: "Habits, focus, sleep and consistency." },
            { title: "Career and discipline", description: "Build structure around your daily goals." },
            { title: "Balanced lifestyle", description: "Fitness, food, habits and community together." },
        ],
    },
    {
        key: "pricing",
        label: "PLAN",
        title: "Choose how you want to start",
        subtitle: "You can begin free and upgrade later when you need premium tools.",
        plans: [
            {
                id: "free",
                name: "Free",
                price: "₹0",
                tag: "Start basic",
                benefits: ["Basic habit tracking", "Step and water logs", "Community access"],
            },
            {
                id: "weekly",
                name: "Weekly",
                price: "₹39/week",
                tag: "Flexible",
                benefits: ["Premium reports", "Advanced nutrition view", "Full challenge access"],
            },
            {
                id: "monthly",
                name: "Monthly",
                price: "₹139/month",
                tag: "Recommended",
                benefits: ["Best for consistency", "Weekly AURA insights", "Premium banners and badges"],
            },
            {
                id: "yearly",
                name: "Yearly",
                price: "₹999/year",
                tag: "Best value",
                benefits: ["Lowest long-term price", "Full premium access", "Priority feature access"],
            },
        ],
    },
];

const initialSelections: Record<StepKey, string[]> = {
    fitness: [],
    habits: [],
    diet: [],
    tracking: [],
    routine: [],
    community: [],
    lifestyle: [],
    pricing: [],
};

export default function PreSignupScreen() {
    const navigation = useNavigation<NavigationProp>();

    const [stepIndex, setStepIndex] = useState(0);
    const [selections, setSelections] = useState<Record<StepKey, string[]>>(initialSelections);

    const fadeAnim = useRef(new Animated.Value(1)).current;
    const slideAnim = useRef(new Animated.Value(0)).current;

    const currentStep = useMemo(() => steps[stepIndex], [stepIndex]);
    const currentSelections = selections[currentStep.key];
    const selectedCount = currentSelections.length;
    const canContinue = selectedCount > 0;

    const animateTransition = (direction: "forward" | "back", callback: () => void) => {
        const toValue = direction === "forward" ? -18 : 18;

        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 140,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue,
                duration: 140,
                useNativeDriver: true,
            }),
        ]).start(() => {
            callback();

            slideAnim.setValue(direction === "forward" ? 18 : -18);

            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 180,
                    useNativeDriver: true,
                }),
                Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 180,
                    useNativeDriver: true,
                }),
            ]).start();
        });
    };

    const toggleChoice = (choice: string) => {
        setSelections((current) => {
            const selected = current[currentStep.key];

            const next =
                selected.includes(choice)
                    ? selected.filter((item) => item !== choice)
                    : [...selected, choice];

            return {
                ...current,
                [currentStep.key]: next,
            };
        });
    };

    const selectPlan = (planId: string) => {
        setSelections((current) => ({
            ...current,
            pricing: [planId],
        }));
    };

    const nextStep = () => {
        if (!canContinue) return;

        if (stepIndex === steps.length - 1) {
            navigation.navigate("Signup");
            return;
        }

        animateTransition("forward", () => setStepIndex((i) => i + 1));
    };

    const previousStep = () => {
        if (stepIndex === 0) return;
        animateTransition("back", () => setStepIndex((i) => i - 1));
    };

    const progressWidth = `${((stepIndex + 1) / steps.length) * 100}%` as `${number}%`;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.topBar}>
                <TouchableOpacity
                    onPress={previousStep}
                    disabled={stepIndex === 0}
                    style={[styles.backBtn, stepIndex === 0 && styles.backBtnHidden]}
                >
                    <Ionicons name="arrow-back" size={18} color={colors.text} />
                </TouchableOpacity>

                <View style={styles.progressWrap}>
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: progressWidth }]} />
                    </View>
                </View>

                <Text style={styles.stepCounter}>
                    {String(stepIndex + 1).padStart(2, "0")}/{String(steps.length).padStart(2, "0")}
                </Text>
            </View>

            <ScrollView
                contentContainerStyle={styles.scroll}
                showsVerticalScrollIndicator={false}
                bounces={false}
            >
                <Animated.View
                    style={[
                        styles.animatedContent,
                        {
                            opacity: fadeAnim,
                            transform: [{ translateY: slideAnim }],
                        },
                    ]}
                >
                    <View style={styles.headingBlock}>
                        <Text style={styles.stepLabel}>{currentStep.label}</Text>
                        <Text style={styles.title}>{currentStep.title}</Text>
                        <Text style={styles.subtitle}>{currentStep.subtitle}</Text>
                    </View>

                    {currentStep.key !== "pricing" ? (
                        <View style={styles.choicesGrid}>
                            {currentStep.choices.map((choice, i) => {
                                const selected = currentSelections.includes(choice.title);

                                return (
                                    <TouchableOpacity
                                        key={choice.title}
                                        activeOpacity={0.78}
                                        style={[
                                            styles.choiceCard,
                                            selected && styles.choiceCardSelected,
                                        ]}
                                        onPress={() => toggleChoice(choice.title)}
                                    >
                                        <View style={styles.choiceInner}>
                                            <View
                                                style={[
                                                    styles.choiceNumberBox,
                                                    selected && styles.choiceNumberBoxSelected,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.choiceNumber,
                                                        selected && styles.choiceNumberSelected,
                                                    ]}
                                                >
                                                    {String(i + 1).padStart(2, "0")}
                                                </Text>
                                            </View>

                                            <View style={styles.choiceTextWrap}>
                                                <Text
                                                    style={[
                                                        styles.choiceText,
                                                        selected && styles.choiceTextSelected,
                                                    ]}
                                                >
                                                    {choice.title}
                                                </Text>

                                                <Text
                                                    style={[
                                                        styles.choiceDescription,
                                                        selected && styles.choiceDescriptionSelected,
                                                    ]}
                                                >
                                                    {choice.description}
                                                </Text>
                                            </View>

                                            <View
                                                style={[
                                                    styles.circleCheck,
                                                    selected && styles.circleCheckSelected,
                                                ]}
                                            >
                                                {selected && (
                                                    <Ionicons
                                                        name="checkmark"
                                                        size={12}
                                                        color={colors.onAccent}
                                                    />
                                                )}
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ) : (
                        <View style={styles.pricingGrid}>
                            {currentStep.plans.map((plan) => {
                                const selected = currentSelections.includes(plan.id);

                                return (
                                    <TouchableOpacity
                                        key={plan.id}
                                        activeOpacity={0.82}
                                        style={[
                                            styles.planCard,
                                            selected && styles.planCardSelected,
                                        ]}
                                        onPress={() => selectPlan(plan.id)}
                                    >
                                        <View style={styles.planTop}>
                                            <View>
                                                <Text
                                                    style={[
                                                        styles.planName,
                                                        selected && styles.planNameSelected,
                                                    ]}
                                                >
                                                    {plan.name}
                                                </Text>
                                                <Text
                                                    style={[
                                                        styles.planPrice,
                                                        selected && styles.planPriceSelected,
                                                    ]}
                                                >
                                                    {plan.price}
                                                </Text>
                                            </View>

                                            <View
                                                style={[
                                                    styles.planTag,
                                                    selected && styles.planTagSelected,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.planTagText,
                                                        selected && styles.planTagTextSelected,
                                                    ]}
                                                >
                                                    {plan.tag}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.benefitsList}>
                                            {plan.benefits.map((benefit) => (
                                                <View key={benefit} style={styles.benefitRow}>
                                                    <Ionicons
                                                        name="checkmark-circle-outline"
                                                        size={15}
                                                        color={selected ? colors.background : colors.textTertiary}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.benefitText,
                                                            selected && styles.benefitTextSelected,
                                                        ]}
                                                    >
                                                        {benefit}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    <Text style={[styles.hint, !canContinue && styles.hintWarning]}>
                        {canContinue
                            ? currentStep.key === "pricing"
                                ? "Plan selected · continue to create account"
                                : `${selectedCount} selected · tap again to deselect`
                            : "Select at least one option to continue"}
                    </Text>
                </Animated.View>
            </ScrollView>

            <View style={styles.bottomBar}>
                <TouchableOpacity
                    style={[styles.ctaButton, !canContinue && styles.ctaButtonDisabled]}
                    activeOpacity={canContinue ? 0.88 : 1}
                    onPress={nextStep}
                    disabled={!canContinue}
                >
                    <Text style={[styles.ctaText, !canContinue && styles.ctaTextDisabled]}>
                        {!canContinue
                            ? "Select an option"
                            : stepIndex === steps.length - 1
                                ? "Create my profile"
                                : "Continue"}
                    </Text>

                    {canContinue && (
                        <Ionicons
                            name="arrow-forward"
                            size={17}
                            color={colors.onAccent}
                        />
                    )}
                </TouchableOpacity>

                {stepIndex === 0 && (
                    <Text style={styles.skipText}>Your answers help personalize AURA after signup.</Text>
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    topBar: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 14,
        gap: 14,
    },
    backBtn: {
        width: 38,
        height: 38,
        borderRadius: radii.button,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    backBtnHidden: {
        opacity: 0,
    },
    progressWrap: {
        flex: 1,
    },
    progressTrack: {
        width: "100%",
        height: 6,
        borderRadius: 100,
        backgroundColor: colors.border,
        overflow: "hidden",
    },
    progressFill: {
        height: "100%",
        borderRadius: 100,
        backgroundColor: colors.accent,
    },
    stepCounter: {
        width: 48,
        textAlign: "right",
        fontFamily: fonts.label,
        fontSize: 11,
        color: colors.textTertiary,
        letterSpacing: 0.5,
    },

    scroll: {
        paddingHorizontal: 22,
        paddingBottom: 34,
    },
    animatedContent: {
        flex: 1,
    },

    headingBlock: {
        paddingTop: 12,
        paddingBottom: 26,
    },
    stepLabel: {
        fontFamily: fonts.label,
        fontSize: 10,
        letterSpacing: 2.4,
        color: colors.textTertiary,
        marginBottom: 12,
    },
    title: {
        ...type.display,
        fontSize: 33,
        fontFamily: fonts.display,
        color: colors.textTertiary,
        lineHeight: 40,
        letterSpacing: -1,
        marginBottom: 10,
    },
    subtitle: {
        fontFamily: fonts.body,
        fontSize: 15,
        color: colors.textTertiary,
        lineHeight: 22,
        letterSpacing: 0.1,
    },

    choicesGrid: {
        gap: 11,
    },
    choiceCard: {
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
    },
    choiceCardSelected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    choiceInner: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 16,
        gap: 13,
    },
    choiceNumberBox: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    choiceNumberBoxSelected: {
        backgroundColor: colors.onAccentSoft,
        borderColor: colors.onAccentSoft,
    },
    choiceNumber: {
        fontFamily: fonts.label,
        fontSize: 11,
        color: colors.textTertiary,
        letterSpacing: 0.4,
    },
    choiceNumberSelected: {
        color: colors.onAccent,
    },
    choiceTextWrap: {
        flex: 1,
        gap: 4,
    },
    choiceText: {
        fontSize: 15.5,
        fontFamily: fonts.heading,
        color: colors.textTertiary,
        letterSpacing: -0.2,
    },
    choiceTextSelected: {
        color: colors.onAccent,
    },
    choiceDescription: {
        fontSize: 12.5,
        fontFamily: fonts.body,
        color: colors.textTertiary,
        lineHeight: 18,
    },
    choiceDescriptionSelected: {
        color: colors.onAccentMuted,
    },
    circleCheck: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    circleCheckSelected: {
        borderColor: colors.onAccentSoft,
        backgroundColor: colors.onAccentSoft,
    },

    pricingGrid: {
        gap: 12,
    },
    planCard: {
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 14,
    },
    planCardSelected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    planTop: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
    },
    planName: {
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.textTertiary,
        letterSpacing: -0.2,
    },
    planNameSelected: {
        color: colors.onAccent,
    },
    planPrice: {
        marginTop: 4,
        fontFamily: fonts.display,
        fontSize: 22,
        color: colors.textTertiary,
        letterSpacing: -0.6,
    },
    planPriceSelected: {
        color: colors.onAccent,
    },
    planTag: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 100,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
    },
    planTagSelected: {
        backgroundColor: colors.onAccentSoft,
        borderColor: colors.onAccentSoft,
    },
    planTagText: {
        fontFamily: fonts.label,
        fontSize: 11,
        color: colors.textTertiary,
    },
    planTagTextSelected: {
        color: colors.onAccent,
    },
    benefitsList: {
        gap: 8,
    },
    benefitRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    benefitText: {
        flex: 1,
        fontFamily: fonts.body,
        fontSize: 13,
        color: colors.textTertiary,
        lineHeight: 18,
    },
    benefitTextSelected: {
        color: colors.onAccentMuted,
    },

    hint: {
        marginTop: 16,
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textTertiary,
        textAlign: "center",
        letterSpacing: 0.1,
    },
    hintWarning: {
        color: colors.warning,
    },

    bottomBar: {
        paddingHorizontal: 22,
        paddingTop: 15,
        paddingBottom: 26,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
        gap: 10,
        alignItems: "center",
    },
    ctaButton: {
        width: "100%",
        height: 54,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
    },
    ctaButtonDisabled: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    ctaText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 15,
        letterSpacing: -0.3,
    },
    ctaTextDisabled: {
        color: colors.textTertiary,
    },
    skipText: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textTertiary,
        textAlign: "center",
        letterSpacing: 0.1,
    },
}));
