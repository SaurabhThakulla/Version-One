
import { useMemo, useRef, useState } from "react";
import { Animated, Image, ScrollView, StatusBar, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";

import { RootStackParamList } from "../../types/types";
import { useAuthStore } from "../../store/authStore";
import { saveLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { colors, createThemedStyles, fonts, radii } from "../../styling/theme";

const nutritionBowlImage = require("../../../assets/nutrition-bowl.webp");

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type StepKey = "intro" | "scan" | "goal" | "age" | "sex" | "height" | "weight" | "activity" | "review" | "premium" | "ready";
type GoalKey = "lose" | "muscle" | "healthy" | "stronger" | "tracking";
type SexKey = "male" | "female" | "other";
type ActivityKey = "sedentary" | "light" | "active" | "very";
type PlanKey = "weekly" | "monthly" | "yearly";
type IconName = keyof typeof Ionicons.glyphMap;

const steps: StepKey[] = ["intro", "scan", "goal", "age", "sex", "height", "weight", "activity", "review", "premium", "ready"];
const goals: Array<{ key: GoalKey; title: string; icon: IconName }> = [
    { key: "lose", title: "Lose weight", icon: "flame-outline" },
    { key: "muscle", title: "Build muscle", icon: "barbell-outline" },
    { key: "healthy", title: "Eat healthier", icon: "leaf-outline" },
    { key: "stronger", title: "Get stronger", icon: "flash-outline" },
    { key: "tracking", title: "Just tracking", icon: "analytics-outline" },
];
const activities: Array<{ key: ActivityKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "sedentary", title: "Sedentary", subtitle: "Mostly sitting, little exercise", icon: "desktop-outline" },
    { key: "light", title: "Lightly active", subtitle: "Walks or light workouts", icon: "walk-outline" },
    { key: "active", title: "Active", subtitle: "Training 3-5 days/week", icon: "accessibility-outline" },
    { key: "very", title: "Very active", subtitle: "Hard training or active job", icon: "barbell-outline" },
];
const sexOptions: Array<{ key: SexKey; title: string; subtitle: string; icon: IconName }> = [
    { key: "male", title: "Male", subtitle: "Uses male calorie equations", icon: "male-outline" },
    { key: "female", title: "Female", subtitle: "Uses female calorie equations", icon: "female-outline" },
    { key: "other", title: "Prefer not to say", subtitle: "Uses a balanced estimate", icon: "person-outline" },
];
const plans: Array<{ key: PlanKey; title: string; price: string; cadence: string; badge?: string }> = [
    { key: "weekly", title: "Weekly", price: "Rs 39", cadence: "per week" },
    { key: "monthly", title: "Monthly", price: "Rs 99", cadence: "per month", badge: "POPULAR" },
    { key: "yearly", title: "Yearly", price: "Rs 899", cadence: "per year", badge: "VALUE" },
];
const features: Array<{ label: string; free: boolean; premium: boolean; icon: IconName }> = [
    { label: "Daily food logging", free: true, premium: true, icon: "restaurant-outline" },
    { label: "Barcode scanner", free: false, premium: true, icon: "barcode-outline" },
    { label: "AI meal scan", free: false, premium: true, icon: "scan-outline" },
    { label: "Smart nutrition insights", free: false, premium: true, icon: "stats-chart-outline" },
    { label: "Workout plans & streak tools", free: false, premium: true, icon: "barbell-outline" },
    { label: "Progress analytics", free: false, premium: true, icon: "trending-up-outline" },
];

function AuraFixLogo({ dark = false }: { dark?: boolean }) {
    return (
        <View style={styles.logoRow}>
            <Text style={[styles.logoText, dark && styles.logoTextDark]}>Aura</Text>
            <Text style={styles.logoAccent}>Fix</Text>
        </View>
    );
}

function ProgressDots({ index }: { index: number }) {
    return (
        <View style={styles.dotsRow}>
            {steps.map((step, dotIndex) => (
                <View key={step} style={[styles.dot, dotIndex === index && styles.dotActive]} />
            ))}
        </View>
    );
}

function SelectCheck({ selected }: { selected: boolean }) {
    return (
        <View style={[styles.checkCircle, selected && styles.checkCircleSelected]}>
            {selected ? <Ionicons name="checkmark" size={19} color="#04111F" /> : null}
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

function NumberCard({ label, value, unit, min, max, onChange, icon, helper }: {
    label: string;
    value: number;
    unit: string;
    min: number;
    max: number;
    onChange: (value: number) => void;
    icon: IconName;
    helper: string;
}) {
    const rangePercent = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

    return (
        <View style={styles.metricPanel}>
            <View style={styles.metricVisual}>
                <View style={styles.metricGlow} />
                <View style={styles.metricIconRing}>
                    <Ionicons name={icon} size={36} color={colors.accent} />
                </View>
                <Text style={styles.metricValue}>{value}</Text>
                <Text style={styles.metricUnit}>{unit}</Text>
                <View style={styles.metricTrack}>
                    <View style={[styles.metricFill, { width: `${rangePercent}%` }]} />
                </View>
            </View>

            <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitle}>{label}</Text>
                <Text style={styles.cardPill}>{helper}</Text>
            </View>
            <View style={styles.numberRow}>
                <TouchableOpacity style={styles.roundBtn} onPress={() => onChange(Math.max(min, value - 1))}>
                    <Ionicons name="remove" size={18} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.numberValue}>{value}</Text>
                <TouchableOpacity style={styles.roundBtn} onPress={() => onChange(Math.min(max, value + 1))}>
                    <Ionicons name="add" size={18} color={colors.text} />
                </TouchableOpacity>
            </View>
        </View>
    );
}
export default function PreSignupScreen() {
    const navigation = useNavigation<NavigationProp>();
    const completeSignupOnboarding = useAuthStore((state) => state.completeSignupOnboarding);
    const scrollRef = useRef<ScrollView>(null);
    const [stepIndex, setStepIndex] = useState(0);
    const [selectedGoals, setSelectedGoals] = useState<GoalKey[]>(["muscle"]);
    const [age, setAge] = useState(24);
    const [sex, setSex] = useState<SexKey>("male");
    const [heightCm, setHeightCm] = useState(180);
    const [weightKg, setWeightKg] = useState(67);
    const [activity, setActivity] = useState<ActivityKey>("active");
    const [rating, setRating] = useState(4);
    const [reviewText, setReviewText] = useState("");
    const [plan, setPlan] = useState<PlanKey>("monthly");
    const fadeAnim = useRef(new Animated.Value(1)).current;
    const slideAnim = useRef(new Animated.Value(0)).current;
    const currentStep = steps[stepIndex];
    const hasWeightLossGoal = selectedGoals.includes("lose");
    const hasStrengthGoal =
        selectedGoals.includes("muscle") || selectedGoals.includes("stronger");
    const planSummary = useMemo(() => {
        const activityFactor = activity === "sedentary" ? 1.2 : activity === "light" ? 1.375 : activity === "active" ? 1.55 : 1.725;
        const baseBmr = sex === "female"
            ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
            : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
        const goalAdjustment = hasWeightLossGoal && hasStrengthGoal
            ? -150
            : hasWeightLossGoal
                ? -350
                : hasStrengthGoal
                    ? 250
                    : 0;
        const calorieGoal = Math.max(1400, Math.round((baseBmr * activityFactor + goalAdjustment) / 10) * 10);
        const proteinMultiplier = hasStrengthGoal ? 2 : hasWeightLossGoal ? 1.8 : 1.6;
        const proteinGoal = Math.round(weightKg * proteinMultiplier);
        const fatGoal = Math.round((calorieGoal * 0.25) / 9);
        const carbsGoal = Math.max(80, Math.round((calorieGoal - proteinGoal * 4 - fatGoal * 9) / 4));
        const hydrationGoalMl = Math.round(Math.max(2200, weightKg * 35 + (activity === "very" ? 500 : activity === "active" ? 350 : activity === "light" ? 200 : 0)) / 100) * 100;
        return { calorieGoal, proteinGoal, carbsGoal, fatGoal, hydrationGoalMl };
    }, [activity, age, hasStrengthGoal, hasWeightLossGoal, heightCm, sex, weightKg]);

    const animateTo = (nextIndex: number) => {
        const direction = nextIndex > stepIndex ? 1 : -1;
        const enterOffset = nextIndex > stepIndex ? 10 : -18;

        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 0, duration: 130, useNativeDriver: true }),
            Animated.timing(slideAnim, { toValue: -18 * direction, duration: 130, useNativeDriver: true }),
        ]).start(() => {
            scrollRef.current?.scrollTo({ y: 0, animated: false });
            setStepIndex(nextIndex);
            slideAnim.setValue(enterOffset);
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 140, useNativeDriver: true }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    damping: 18,
                    stiffness: 210,
                    mass: 0.75,
                    useNativeDriver: true,
                }),
            ]).start();
        });
    };

    const toggleGoal = (goalKey: GoalKey) => {
        setSelectedGoals((currentGoals) => {
            if (currentGoals.includes(goalKey)) {
                return currentGoals.length > 1
                    ? currentGoals.filter((item) => item !== goalKey)
                    : currentGoals;
            }

            return [...currentGoals, goalKey];
        });
    };

    const finishOnboarding = async () => {
        await saveLocalOnboardingPlan({
            ...planSummary,
            goal: selectedGoals.join(","),
            activity,
            generatedAt: new Date().toISOString(),
        });
        await completeSignupOnboarding();
        navigation.reset({ index: 0, routes: [{ name: "Main" }] });
    };
    const goNext = () => stepIndex === steps.length - 1 ? void finishOnboarding() : animateTo(stepIndex + 1);
    const goBack = () => stepIndex > 0 && animateTo(stepIndex - 1);
    const skipCurrent = () => currentStep === "review" ? animateTo(stepIndex + 1) : void finishOnboarding();

    const renderIntroStep = () => (
        <View style={styles.screenBlock}>
            <View style={styles.introHero}>
                <Image source={nutritionBowlImage} style={styles.introImage} resizeMode="cover" />
                <View style={styles.introOverlay} />
                <View style={styles.introBadge}>
                    <Ionicons name="sparkles-outline" size={17} color={colors.accent} />
                    <Text style={styles.introBadgeText}>Built for daily fitness</Text>
                </View>
                <View style={styles.introStatsRow}>
                    <View style={styles.introStat}>
                        <Text style={styles.introStatValue}>2.1k</Text>
                        <Text style={styles.introStatLabel}>kcal</Text>
                    </View>
                    <View style={styles.introStat}>
                        <Text style={styles.introStatValue}>128g</Text>
                        <Text style={styles.introStatLabel}>protein</Text>
                    </View>
                    <View style={styles.introStat}>
                        <Text style={styles.introStatValue}>3.0L</Text>
                        <Text style={styles.introStatLabel}>water</Text>
                    </View>
                </View>
            </View>
            <Text style={styles.eyebrow}>WELCOME</Text>
            <Text style={styles.title}>What is AuraFix?</Text>
            <Text style={styles.subtitle}>A simple fitness tracker for meals, workouts, water, and daily targets without making the app feel heavy.</Text>
            <View style={styles.introFeatureGrid}>
                <View style={styles.introFeatureCard}>
                    <View style={styles.introFeatureIcon}>
                        <Ionicons name="restaurant-outline" size={21} color={colors.accent} />
                    </View>
                    <Text style={styles.introFeatureTitle}>Food</Text>
                    <Text style={styles.introFeatureText}>Log meals and see macros fast.</Text>
                </View>
                <View style={styles.introFeatureCard}>
                    <View style={styles.introFeatureIcon}>
                        <Ionicons name="barbell-outline" size={21} color={colors.accent} />
                    </View>
                    <Text style={styles.introFeatureTitle}>Training</Text>
                    <Text style={styles.introFeatureText}>Keep routines and progress together.</Text>
                </View>
                <View style={styles.introFeatureCard}>
                    <View style={styles.introFeatureIcon}>
                        <Ionicons name="water-outline" size={21} color={colors.accent} />
                    </View>
                    <Text style={styles.introFeatureTitle}>Water</Text>
                    <Text style={styles.introFeatureText}>Track hydration with your plan.</Text>
                </View>
            </View>
        </View>
    );

    const renderScanStep = () => (
        <View style={styles.screenBlock}>
            <View style={styles.scanCard}>
                <View style={styles.scanFrame}>
                    <Image
                        source={nutritionBowlImage}
                        style={styles.scanFoodImage}
                        resizeMode="cover"
                    />
                    <View style={styles.scanLine} />
                    <View style={styles.scanPill}>
                        <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                        <Text style={styles.scanPillText}>Scan complete</Text>
                    </View>
                </View>
                <View style={styles.macroGrid}>
                    <MacroTile icon="flame-outline" label="Calories" value="520" />
                    <MacroTile icon="barbell-outline" label="Protein" value="38g" />
                    <MacroTile icon="leaf-outline" label="Carbs" value="48g" />
                    <MacroTile icon="water-outline" label="Fats" value="16g" />
                </View>
            </View>
            <Text style={styles.eyebrow}>NUTRITION SCAN</Text>
            <Text style={styles.title}>Track meals in seconds</Text>
            <Text style={styles.subtitle}>Scan food, check calories, and see your macros instantly.</Text>
        </View>
    );

    const renderGoalStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>SET YOUR GOAL</Text>
            <Text style={styles.title}>What brings you here?</Text>
            <Text style={styles.subtitle}>Choose one or more goals so AuraFix can personalize your calories, workouts, and daily plan.</Text>
            <View style={styles.optionList}>
                {goals.map((option) => {
                    const selected = selectedGoals.includes(option.key);
                    return (
                        <TouchableOpacity key={option.key} style={[styles.optionCard, selected && styles.optionSelected]} onPress={() => toggleGoal(option.key)} activeOpacity={0.84}>
                            <View style={styles.optionIcon}><Ionicons name={option.icon} size={24} color={colors.accent} /></View>
                            <Text style={styles.optionTitle}>{option.title}</Text>
                            <SelectCheck selected={selected} />
                        </TouchableOpacity>
                    );
                })}
            </View>
            <View style={styles.insightCard}>
                <Ionicons name="radio-outline" size={36} color={colors.accent} />
                <View style={styles.insightCopy}>
                    <Text style={styles.insightTitle}>Personalized plan</Text>
                    <Text style={styles.insightText}>Calories, macros, and workouts tuned to your goal.</Text>
                </View>
            </View>
        </View>
    );

    const renderAgeStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>ABOUT YOU</Text>
            <Text style={styles.title}>How old are you?</Text>
            <Text style={styles.subtitle}>Age helps tune your daily energy estimate and recovery range.</Text>
            <NumberCard
                label="Age"
                value={age}
                unit="years"
                min={13}
                max={90}
                onChange={setAge}
                icon="calendar-clear-outline"
                helper="baseline"
            />
            <View style={styles.profileNote}>
                <Ionicons name="shield-checkmark-outline" size={24} color={colors.accent} />
                <Text style={styles.profileNoteText}>Used only to estimate your plan. You can change it later.</Text>
            </View>
        </View>
    );

    const renderSexStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>BODY ESTIMATE</Text>
            <Text style={styles.title}>Which estimate should we use?</Text>
            <Text style={styles.subtitle}>This adjusts the calorie math. Choose what fits best.</Text>
            <View style={styles.sexHero}>
                <View style={styles.sexHeroRing}>
                    <Ionicons
                        name={sexOptions.find((option) => option.key === sex)?.icon ?? "person-outline"}
                        size={48}
                        color={colors.accent}
                    />
                </View>
                <Text style={styles.sexHeroText}>
                    {sexOptions.find((option) => option.key === sex)?.title ?? "Balanced estimate"}
                </Text>
            </View>
            <View style={styles.optionList}>
                {sexOptions.map((option) => {
                    const selected = sex === option.key;
                    return (
                        <TouchableOpacity
                            key={option.key}
                            style={[styles.optionCard, styles.sexOption, selected && styles.optionSelected]}
                            onPress={() => setSex(option.key)}
                            activeOpacity={0.84}
                        >
                            <View style={styles.optionIcon}>
                                <Ionicons name={option.icon} size={24} color={colors.accent} />
                            </View>
                            <View style={styles.optionCopy}>
                                <Text style={styles.optionTitle}>{option.title}</Text>
                                <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
                            </View>
                            <SelectCheck selected={selected} />
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    const renderHeightStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>BODY DETAILS</Text>
            <Text style={styles.title}>What is your height?</Text>
            <Text style={styles.subtitle}>Height helps estimate your resting calorie burn more accurately.</Text>
            <NumberCard
                label="Height"
                value={heightCm}
                unit="cm"
                min={120}
                max={230}
                onChange={setHeightCm}
                icon="resize-outline"
                helper="measurement"
            />
            <View style={styles.measureHintCard}>
                <View style={styles.measureLineTall} />
                <View style={styles.measureLineShort} />
                <Text style={styles.measureHintText}>Stand straight and use your usual measured height.</Text>
            </View>
        </View>
    );

    const renderWeightStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>BODY DETAILS</Text>
            <Text style={styles.title}>What is your current weight?</Text>
            <Text style={styles.subtitle}>This sets your protein target, water goal, and calorie range.</Text>
            <NumberCard
                label="Weight"
                value={weightKg}
                unit="kg"
                min={35}
                max={180}
                onChange={setWeightKg}
                icon="scale-outline"
                helper="today"
            />
            <View style={styles.weightPreviewCard}>
                <MacroTile icon="barbell-outline" label="Protein" value={`${planSummary.proteinGoal}g`} />
                <MacroTile icon="water-outline" label="Water" value={`${(planSummary.hydrationGoalMl / 1000).toFixed(1)} L`} />
            </View>
        </View>
    );
    const renderActivityStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>ACTIVITY LEVEL</Text>
            <Text style={styles.title}>How active are you?</Text>
            <Text style={styles.subtitle}>This helps AuraFix estimate your daily calorie target more accurately.</Text>
            <View style={styles.optionList}>
                {activities.map((option) => {
                    const selected = activity === option.key;
                    return (
                        <TouchableOpacity key={option.key} style={[styles.optionCard, styles.activityOption, selected && styles.optionSelected]} onPress={() => setActivity(option.key)} activeOpacity={0.84}>
                            <View style={styles.optionIcon}><Ionicons name={option.icon} size={24} color={colors.accent} /></View>
                            <View style={styles.optionCopy}>
                                <Text style={styles.optionTitle}>{option.title}</Text>
                                <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
                            </View>
                            <SelectCheck selected={selected} />
                        </TouchableOpacity>
                    );
                })}
            </View>
            <View style={styles.timelineCard}>
                <Text style={styles.timelineTitle}>Calorie estimate gets sharper</Text>
                <View style={styles.timelineTrack}>
                    {activities.map((option) => <View key={option.key} style={[styles.timelineDot, activity === option.key && styles.timelineDotActive]} />)}
                </View>
            </View>
        </View>
    );

    const renderReviewStep = () => (
        <View style={styles.screenBlock}>
            <Text style={[styles.eyebrow, styles.centerText]}>YOUR FEEDBACK</Text>
            <Text style={[styles.title, styles.centerText]}>How is AuraFix so far?</Text>
            <Text style={[styles.subtitle, styles.centerText]}>Your review helps us improve your fitness experience.</Text>
            <View style={styles.reviewCard}>
                <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity key={star} onPress={() => setRating(star)}>
                            <Ionicons name={star <= rating ? "star" : "star-outline"} size={32} color={star <= rating ? colors.accent : colors.borderStrong} />
                        </TouchableOpacity>
                    ))}
                </View>
                <Text style={styles.reviewTitle}>{rating >= 4 ? "Great experience" : "Thanks for sharing"}</Text>
                <View style={styles.reviewChips}>
                    {[["Easy tracking", "checkmark-circle-outline"], ["Clean design", "sparkles-outline"], ["Useful workouts", "barbell-outline"], ["Food scan helps", "scan-outline"]].map(([label, icon]) => (
                        <View key={label} style={styles.reviewChip}>
                            <Ionicons name={icon as IconName} size={22} color={colors.accent} />
                            <Text style={styles.reviewChipText}>{label}</Text>
                        </View>
                    ))}
                </View>
                <View style={styles.reviewInputWrap}>
                    <TextInput value={reviewText} onChangeText={setReviewText} placeholder="Tell us what we can improve..." placeholderTextColor={colors.textMuted} multiline style={styles.reviewInput} />
                    <Ionicons name="create-outline" size={22} color={colors.textMuted} />
                </View>
            </View>
            <View style={styles.quickCard}><Ionicons name="time-outline" size={30} color={colors.accent} /><Text style={styles.quickText}>Takes less than 30 seconds</Text></View>
        </View>
    );

    const renderPremiumStep = () => (
        <View style={[styles.screenBlock, styles.premiumScreen]}>
            <Text style={[styles.paywallTitle, styles.centerText]}>Unlock better fitness results with <Text style={styles.paywallAccent}>AuraFix Premium</Text></Text>
            <Text style={[styles.paywallSubtitle, styles.centerText]}>Smarter nutrition, workouts, and progress tracking in one place.</Text>
            <View style={styles.compareCard}>
                <View style={styles.compareHeader}><View style={styles.compareFeatureColumn} /><Text style={styles.compareTitle}>FREE</Text><Text style={[styles.compareTitle, styles.comparePremium]}>PREMIUM</Text></View>
                {features.map((feature) => (
                    <View key={feature.label} style={styles.featureRow}>
                        <View style={styles.featureLabelRow}><View style={styles.featureIcon}><Ionicons name={feature.icon} size={20} color="#2563EB" /></View><Text style={styles.featureText}>{feature.label}</Text></View>
                        <FeatureMark enabled={feature.free} />
                        <FeatureMark enabled={feature.premium} premium />
                    </View>
                ))}
            </View>
            <Text style={styles.choosePlanText}>Choose your plan</Text>
            <View style={styles.planRow}>
                {plans.map((option) => {
                    const selected = plan === option.key;
                    return (
                        <TouchableOpacity key={option.key} style={[styles.planCard, selected && styles.planSelected]} onPress={() => setPlan(option.key)} activeOpacity={0.86}>
                            {option.badge ? <Text style={styles.planBadge}>{option.badge}</Text> : null}
                            <Text style={[styles.planTitle, selected && styles.planTextSelected]}>{option.title}</Text>
                            <Text style={[styles.planPrice, selected && styles.planTextSelected]}>{option.price}</Text>
                            <Text style={styles.planCadence}>{option.cadence}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
            <Text style={styles.termsText}>Secured with Google Play. Auto-renewable billing. Cancel anytime.</Text>
        </View>
    );


    const renderReadyStep = () => {
        const goalLabel = selectedGoals
            .map((goalKey) => goals.find((item) => item.key === goalKey)?.title)
            .filter(Boolean)
            .join(", ") || "Custom goal";
        const activityLabel = activities.find((item) => item.key === activity)?.title ?? "Active";
        return (
            <View style={styles.screenBlock}>
                <View style={styles.readyBadge}>
                    <Ionicons name="checkmark-circle" size={50} color={colors.accent} />
                </View>
                <Text style={[styles.eyebrow, styles.centerText]}>PLAN READY</Text>
                <Text style={[styles.title, styles.centerText]}>Your plan is ready</Text>
                <Text style={[styles.subtitle, styles.centerText]}>
                    AuraFix prepared your nutrition and hydration targets locally from your answers.
                </Text>
                <View style={styles.readyGrid}>
                    <ReadyMetric icon="flame-outline" label="Calories" value={`${planSummary.calorieGoal} kcal`} />
                    <ReadyMetric icon="barbell-outline" label="Protein" value={`${planSummary.proteinGoal}g`} />
                    <ReadyMetric icon="leaf-outline" label="Carbs" value={`${planSummary.carbsGoal}g`} />
                    <ReadyMetric icon="water-outline" label="Water" value={`${(planSummary.hydrationGoalMl / 1000).toFixed(1)} L`} />
                </View>
                <View style={styles.readyList}>
                    <PlanRow icon="flag-outline" label="Goal" value={goalLabel} />
                    <PlanRow icon="pulse-outline" label="Activity" value={activityLabel} />
                    <PlanRow icon="nutrition-outline" label="Nutrition" value="Diary targets prefilled" />
                    <PlanRow icon="water-outline" label="Hydration" value="Daily water goal prefilled" />
                </View>
            </View>
        );
    };
    const renderStep = () => {
        if (currentStep === "intro") return renderIntroStep();
        if (currentStep === "scan") return renderScanStep();
        if (currentStep === "goal") return renderGoalStep();
        if (currentStep === "age") return renderAgeStep();
        if (currentStep === "sex") return renderSexStep();
        if (currentStep === "height") return renderHeightStep();
        if (currentStep === "weight") return renderWeightStep();
        if (currentStep === "activity") return renderActivityStep();
        if (currentStep === "review") return renderReviewStep();
        if (currentStep === "premium") return renderPremiumStep();
        return renderReadyStep();
    };

    const isPremium = currentStep === "premium";
    const isReady = currentStep === "ready";
    const ctaLabel = currentStep === "review" ? "Submit review" : currentStep === "ready" ? "Enter AuraFix" : "Continue";

    return (
        <SafeAreaView style={[styles.container, isPremium && styles.premiumContainer, isReady && styles.readyContainer]}>
            <StatusBar barStyle={isPremium ? "dark-content" : "light-content"} backgroundColor={isPremium ? "#F7F5F0" : "#000000"} />
            <View style={styles.topBar}>
                <TouchableOpacity style={[styles.backButton, stepIndex === 0 && styles.hiddenButton]} disabled={stepIndex === 0} onPress={goBack}>
                    <Ionicons name="chevron-back" size={22} color={isPremium ? "#111827" : colors.text} />
                </TouchableOpacity>
                <AuraFixLogo dark={isPremium} />
                {currentStep === "review" || currentStep === "premium" ? (
                    <TouchableOpacity style={styles.skipButton} onPress={skipCurrent}>
                        <Text style={[styles.skipText, isPremium && styles.skipTextDark]}>{currentStep === "review" ? "Later" : "Skip"}</Text>
                    </TouchableOpacity>
                ) : <View style={styles.skipPlaceholder} />}
            </View>
            <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled">
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>{renderStep()}</Animated.View>
            </ScrollView>
            <View style={[styles.bottomBar, isPremium && styles.premiumBottomBar]}>
                <ProgressDots index={stepIndex} />
                <TouchableOpacity activeOpacity={0.9} style={[styles.ctaButton, isPremium && styles.premiumCtaButton]} onPress={goNext}>
                    <Text style={styles.ctaText}>{ctaLabel}</Text><Ionicons name="arrow-forward" size={24} color="#04111F" />
                </TouchableOpacity>
                {currentStep === "review" ? <TouchableOpacity onPress={skipCurrent} style={styles.laterButton}><Text style={styles.laterText}>Maybe later</Text></TouchableOpacity> : null}
            </View>
        </SafeAreaView>
    );
}


function ReadyMetric({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View style={styles.readyMetric}>
            <Ionicons name={icon} size={23} color={colors.accent} />
            <Text style={styles.readyMetricValue}>{value}</Text>
            <Text style={styles.readyMetricLabel}>{label}</Text>
        </View>
    );
}

function PlanRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View style={styles.planReadyRow}>
            <Ionicons name={icon} size={22} color={colors.accent} />
            <View style={styles.planReadyCopy}>
                <Text style={styles.planReadyLabel}>{label}</Text>
                <Text style={styles.planReadyValue}>{value}</Text>
            </View>
        </View>
    );
}
function FeatureMark({ enabled, premium }: { enabled: boolean; premium?: boolean }) {
    return <View style={[styles.featureMark, premium && styles.featureMarkPremium]}>{enabled ? <Ionicons name="checkmark-circle" size={25} color={premium ? "#22C55E" : "#2563EB"} /> : <Text style={styles.featureDash}>-</Text>}</View>;
}
const styles = createThemedStyles((colors) => ({
    container: { flex: 1, backgroundColor: "#000000" },
    premiumContainer: { backgroundColor: "#F7F5F0" },
    readyContainer: { backgroundColor: "#000000" },
    topBar: { minHeight: 54, paddingHorizontal: 18, paddingTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    backButton: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
    hiddenButton: { opacity: 0 },
    logoRow: { flexDirection: "row", alignItems: "center" },
    logoText: { color: "#FFFFFF", fontFamily: fonts.display, fontSize: 22, letterSpacing: 0 },
    logoTextDark: { color: "#111827" },
    logoAccent: { color: colors.accent, fontFamily: fonts.display, fontSize: 22, letterSpacing: 0 },
    skipButton: { minWidth: 54, alignItems: "flex-end", paddingVertical: 8 },
    skipPlaceholder: { width: 54 },
    skipText: { color: "rgba(255,255,255,0.78)", fontFamily: fonts.labelStrong, fontSize: 13 },
    skipTextDark: { color: "#111827" },
    scrollContent: { paddingHorizontal: 18, paddingBottom: 10 },
    screenBlock: { paddingTop: 10 },
    premiumScreen: { paddingTop: 6 },
    eyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 10, lineHeight: 14, letterSpacing: 2.2, marginBottom: 8 },
    title: { color: "#FFFFFF", fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: 0, marginBottom: 8 },
    subtitle: { color: "rgba(255,255,255,0.70)", fontFamily: fonts.body, fontSize: 13, lineHeight: 19, marginBottom: 16 },
    centerText: { textAlign: "center" },
    introHero: { height: 254, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.04)", marginBottom: 18 },
    introImage: { width: "100%", height: "100%" },
    introOverlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.30)" },
    introBadge: { position: "absolute", left: 14, top: 14, borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", backgroundColor: "rgba(0,0,0,0.62)", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12, paddingVertical: 7 },
    introBadgeText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 11 },
    introStatsRow: { position: "absolute", left: 12, right: 12, bottom: 12, flexDirection: "row", gap: 8 },
    introStat: { flex: 1, minHeight: 62, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(0,0,0,0.58)", alignItems: "center", justifyContent: "center" },
    introStatValue: { color: colors.text, fontFamily: fonts.display, fontSize: 16 },
    introStatLabel: { marginTop: 2, color: "rgba(255,255,255,0.66)", fontFamily: fonts.body, fontSize: 10 },
    introFeatureGrid: { flexDirection: "row", gap: 8 },
    introFeatureCard: { flex: 1, minHeight: 122, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", padding: 10 },
    introFeatureIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.42)", backgroundColor: "rgba(96,165,250,0.10)", marginBottom: 10 },
    introFeatureTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    introFeatureText: { marginTop: 5, color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 11, lineHeight: 15 },
    scanCard: { borderRadius: 22, borderWidth: 1.5, borderColor: colors.accent, padding: 12, marginBottom: 20, backgroundColor: "rgba(96,165,250,0.06)", shadowColor: colors.accent, shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
    scanFrame: { height: 238, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.04)" },
    scanFoodImage: { width: "100%", height: "100%" },
    scanLine: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 1, shadowRadius: 16 },
    scanPill: { position: "absolute", bottom: 14, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 7, borderWidth: 1, borderColor: colors.accent, backgroundColor: "rgba(0,0,0,0.82)" },
    scanPillText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    macroGrid: { flexDirection: "row", gap: 7, marginTop: 10 },
    macroTile: { flex: 1, minHeight: 76, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.04)" },
    macroLabel: { marginTop: 5, color: "rgba(255,255,255,0.72)", fontFamily: fonts.body, fontSize: 10 },
    macroValue: { marginTop: 3, color: colors.text, fontFamily: fonts.display, fontSize: 16 },
    optionList: { gap: 10 },
    optionCard: { minHeight: 68, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.20)", backgroundColor: "rgba(255,255,255,0.025)", flexDirection: "row", alignItems: "center", padding: 12, gap: 12 },
    activityOption: { minHeight: 76 },
    optionSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)", shadowColor: colors.accent, shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
    optionIcon: { width: 48, height: 48, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.55)", backgroundColor: "rgba(96,165,250,0.08)" },
    optionTitle: { flex: 1, color: colors.text, fontFamily: fonts.display, fontSize: 15, lineHeight: 20 },
    optionCopy: { flex: 1, minWidth: 0 },
    optionSubtitle: { marginTop: 3, color: "rgba(255,255,255,0.58)", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    checkCircle: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: "rgba(255,255,255,0.42)", alignItems: "center", justifyContent: "center" },
    checkCircleSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    insightCard: { marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.05)", padding: 14, flexDirection: "row", alignItems: "center", gap: 14 },
    insightCopy: { flex: 1 },
    insightTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 14 },
    insightText: { marginTop: 4, color: "rgba(255,255,255,0.68)", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    sectionCard: { borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.20)", backgroundColor: "rgba(255,255,255,0.035)", padding: 14, marginBottom: 10 },
    metricPanel: { borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.045)", padding: 14, marginBottom: 14 },
    metricVisual: { minHeight: 210, borderRadius: 20, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(96,165,250,0.08)", borderWidth: 1, borderColor: "rgba(96,165,250,0.24)", marginBottom: 14 },
    metricGlow: { position: "absolute", width: 168, height: 168, borderRadius: 84, backgroundColor: "rgba(96,165,250,0.14)", top: 22 },
    metricIconRing: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.42)", backgroundColor: "rgba(0,0,0,0.30)", marginBottom: 10 },
    metricValue: { color: colors.text, fontFamily: fonts.display, fontSize: 44, lineHeight: 48 },
    metricUnit: { color: "rgba(255,255,255,0.64)", fontFamily: fonts.labelStrong, fontSize: 11, textTransform: "uppercase", letterSpacing: 1 },
    metricTrack: { width: "74%", height: 6, borderRadius: radii.pill, backgroundColor: "rgba(255,255,255,0.15)", marginTop: 18, overflow: "hidden" },
    metricFill: { height: "100%", borderRadius: radii.pill, backgroundColor: colors.accent },
    profileNote: { minHeight: 58, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
    profileNoteText: { flex: 1, color: "rgba(255,255,255,0.68)", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    sexHero: { minHeight: 154, borderRadius: 22, borderWidth: 1, borderColor: "rgba(96,165,250,0.26)", backgroundColor: "rgba(96,165,250,0.08)", alignItems: "center", justifyContent: "center", marginBottom: 14 },
    sexHeroRing: { width: 86, height: 86, borderRadius: 43, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.34)", borderWidth: 1, borderColor: "rgba(96,165,250,0.42)", marginBottom: 10 },
    sexHeroText: { color: colors.text, fontFamily: fonts.display, fontSize: 16 },
    sexOption: { minHeight: 78 },
    measureHintCard: { minHeight: 68, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
    measureLineTall: { width: 4, height: 44, borderRadius: radii.pill, backgroundColor: colors.accent },
    measureLineShort: { width: 4, height: 28, borderRadius: radii.pill, backgroundColor: "rgba(96,165,250,0.45)" },
    measureHintText: { flex: 1, color: "rgba(255,255,255,0.68)", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    weightPreviewCard: { flexDirection: "row", gap: 10, marginTop: 2 },
    cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 10 },
    cardTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 15 },
    cardPill: { color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 10, borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", paddingHorizontal: 8, paddingVertical: 4, overflow: "hidden" },
    segmentRow: { flexDirection: "row", gap: 8 },
    segment: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.03)" },
    segmentSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)" },
    segmentText: { color: "rgba(255,255,255,0.70)", fontFamily: fonts.labelStrong, fontSize: 12 },
    segmentTextSelected: { color: colors.accent },
    numberRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    roundBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.06)" },
    numberValue: { color: colors.accent, fontFamily: fonts.display, fontSize: 27, lineHeight: 32 },
    timelineCard: { marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", padding: 14 },
    timelineTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 14, marginBottom: 16 },
    timelineTrack: { height: 2, backgroundColor: "rgba(255,255,255,0.28)", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    timelineDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: "#8B8B91" },
    timelineDotActive: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
    reviewCard: { borderRadius: 20, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.07)", padding: 14, marginTop: 10 },
    starRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
    reviewTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18, textAlign: "center", marginBottom: 14 },
    reviewChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.14)", paddingTop: 14 },
    reviewChip: { width: "48%", minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8 },
    reviewChipText: { color: colors.text, fontFamily: fonts.body, fontSize: 12 },
    reviewInputWrap: { marginTop: 14, minHeight: 96, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", padding: 12, flexDirection: "row", alignItems: "flex-end" },
    reviewInput: { flex: 1, minHeight: 70, color: colors.text, fontFamily: fonts.body, fontSize: 13, textAlignVertical: "top" },
    quickCard: { marginTop: 12, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", minHeight: 56, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
    quickText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    paywallTitle: { color: "#111827", fontFamily: fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: 0, marginBottom: 8 },
    paywallAccent: { color: "#2563EB" },
    paywallSubtitle: { color: "#6B7280", fontFamily: fonts.body, fontSize: 13, lineHeight: 19, marginBottom: 14 },
    compareCard: { borderRadius: 18, backgroundColor: "#FFFFFF", padding: 10, shadowColor: "#111827", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
    compareHeader: { flexDirection: "row", alignItems: "center", paddingBottom: 8 },
    compareFeatureColumn: { flex: 1 },
    compareTitle: { width: 64, textAlign: "center", color: "#111827", fontFamily: fonts.display, fontSize: 11, letterSpacing: 1 },
    comparePremium: { color: "#2563EB" },
    featureRow: { minHeight: 40, flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
    featureLabelRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
    featureIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(37,99,235,0.10)" },
    featureText: { flex: 1, color: "#111827", fontFamily: fonts.labelStrong, fontSize: 12 },
    featureMark: { width: 64, alignItems: "center" },
    featureMarkPremium: { backgroundColor: "rgba(37,99,235,0.05)", alignSelf: "stretch", justifyContent: "center" },
    featureDash: { color: "#9CA3AF", fontFamily: fonts.display, fontSize: 20 },
    choosePlanText: { marginTop: 16, marginBottom: 10, textAlign: "center", color: "#111827", fontFamily: fonts.display, fontSize: 15 },
    planRow: { flexDirection: "row", gap: 9 },
    planCard: { flex: 1, minHeight: 104, borderRadius: 15, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 8, shadowColor: "#111827", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
    planSelected: { borderColor: "#2563EB", borderWidth: 2, backgroundColor: "#EEF6FF" },
    planBadge: { position: "absolute", top: -10, borderRadius: radii.pill, overflow: "hidden", backgroundColor: "#2563EB", color: "#FFFFFF", fontFamily: fonts.labelStrong, fontSize: 9, paddingHorizontal: 8, paddingVertical: 4 },
    planTitle: { color: "#111827", fontFamily: fonts.labelStrong, fontSize: 12 },
    planTextSelected: { color: "#2563EB" },
    planPrice: { marginTop: 5, color: "#111827", fontFamily: fonts.display, fontSize: 20 },
    planCadence: { color: "#6B7280", fontFamily: fonts.body, fontSize: 10 },
    termsText: { marginTop: 12, textAlign: "center", color: "#6B7280", fontFamily: fonts.body, fontSize: 10, lineHeight: 15 },
    bottomBar: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12, backgroundColor: "#000000" },
    premiumBottomBar: { backgroundColor: "#F7F5F0" },
    dotsRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10, marginBottom: 12 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.34)" },
    dotActive: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
    ctaButton: { minHeight: 52, borderRadius: 14, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
    premiumCtaButton: { backgroundColor: "#2563EB" },
    ctaText: { color: "#04111F", fontFamily: fonts.display, fontSize: 15 },
    laterButton: { alignItems: "center", paddingTop: 12, paddingBottom: 2 },
    laterText: { color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 13 },
    readyBadge: { alignSelf: "center", width: 70, height: 70, borderRadius: 35, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(96,165,250,0.14)", borderWidth: 1, borderColor: colors.accent, marginBottom: 16 },
    readyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
    readyMetric: { width: "48%", minHeight: 92, borderRadius: 16, borderWidth: 1, borderColor: "rgba(96,165,250,0.45)", backgroundColor: "rgba(96,165,250,0.10)", alignItems: "center", justifyContent: "center", padding: 10 },
    readyMetricValue: { marginTop: 6, color: colors.text, fontFamily: fonts.display, fontSize: 15 },
    readyMetricLabel: { marginTop: 2, color: "rgba(255,255,255,0.64)", fontFamily: fonts.body, fontSize: 11 },
    readyList: { marginTop: 14, gap: 8 },
    planReadyRow: { minHeight: 58, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.045)", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12 },
    planReadyCopy: { flex: 1 },
    planReadyLabel: { color: "rgba(255,255,255,0.58)", fontFamily: fonts.body, fontSize: 11 },
    planReadyValue: { marginTop: 2, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
}));

