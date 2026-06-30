
import { useMemo, useRef, useState } from "react";
import { Animated, ScrollView, StatusBar, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";

import { RootStackParamList } from "../../types/types";
import { useAuthStore } from "../../store/authStore";
import { saveLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { colors, createThemedStyles, fonts, radii } from "../../styling/theme";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type StepKey = "scan" | "goal" | "profile" | "activity" | "review" | "premium" | "ready";
type GoalKey = "lose" | "muscle" | "healthy" | "stronger" | "tracking";
type SexKey = "male" | "female" | "other";
type ActivityKey = "sedentary" | "light" | "active" | "very";
type PlanKey = "weekly" | "monthly" | "yearly";
type IconName = keyof typeof Ionicons.glyphMap;

const steps: StepKey[] = ["scan", "goal", "profile", "activity", "review", "premium", "ready"];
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

function NumberCard({ label, value, unit, min, max, onChange }: {
    label: string; value: number; unit: string; min: number; max: number; onChange: (value: number) => void;
}) {
    return (
        <View style={styles.sectionCard}>
            <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitle}>{label}</Text>
                <Text style={styles.cardPill}>{unit}</Text>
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
    const user = useAuthStore((state) => state.user);
    const [stepIndex, setStepIndex] = useState(0);
    const [goal, setGoal] = useState<GoalKey>("muscle");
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
    const planSummary = useMemo(() => {
        const activityFactor = activity === "sedentary" ? 1.2 : activity === "light" ? 1.375 : activity === "active" ? 1.55 : 1.725;
        const baseBmr = sex === "female"
            ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
            : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
        const goalAdjustment = goal === "lose" ? -350 : goal === "muscle" || goal === "stronger" ? 250 : 0;
        const calorieGoal = Math.max(1400, Math.round((baseBmr * activityFactor + goalAdjustment) / 10) * 10);
        const proteinMultiplier = goal === "muscle" || goal === "stronger" ? 2 : goal === "lose" ? 1.8 : 1.6;
        const proteinGoal = Math.round(weightKg * proteinMultiplier);
        const fatGoal = Math.round((calorieGoal * 0.25) / 9);
        const carbsGoal = Math.max(80, Math.round((calorieGoal - proteinGoal * 4 - fatGoal * 9) / 4));
        const hydrationGoalMl = Math.round(Math.max(2200, weightKg * 35 + (activity === "very" ? 500 : activity === "active" ? 350 : activity === "light" ? 200 : 0)) / 100) * 100;
        return { calorieGoal, proteinGoal, carbsGoal, fatGoal, hydrationGoalMl };
    }, [activity, age, goal, heightCm, sex, weightKg]);
    const firstName = useMemo(() => user?.username?.trim().split(/\s+/)[0] || "there", [user?.username]);

    const animateTo = (nextIndex: number) => {
        const direction = nextIndex > stepIndex ? 1 : -1;
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 0, duration: 130, useNativeDriver: true }),
            Animated.timing(slideAnim, { toValue: -18 * direction, duration: 130, useNativeDriver: true }),
        ]).start(() => {
            setStepIndex(nextIndex);
            slideAnim.setValue(18 * direction);
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
                Animated.timing(slideAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
            ]).start();
        });
    };

    const finishOnboarding = async () => {
        await saveLocalOnboardingPlan({
            ...planSummary,
            goal,
            activity,
            generatedAt: new Date().toISOString(),
        });
        await completeSignupOnboarding();
        navigation.reset({ index: 0, routes: [{ name: "Main" }] });
    };
    const goNext = () => stepIndex === steps.length - 1 ? void finishOnboarding() : animateTo(stepIndex + 1);
    const goBack = () => stepIndex > 0 && animateTo(stepIndex - 1);
    const skipCurrent = () => currentStep === "review" ? animateTo(stepIndex + 1) : void finishOnboarding();

    const renderScanStep = () => (
        <View style={styles.screenBlock}>
            <View style={styles.scanCard}>
                <View style={styles.scanFrame}>
                    <View style={styles.plate}>
                        <View style={[styles.foodBlob, styles.foodRice]} />
                        <View style={[styles.foodBlob, styles.foodProtein]} />
                        <View style={[styles.foodBlob, styles.foodGreen]} />
                        <View style={[styles.foodBlob, styles.foodAvocado]} />
                        <View style={[styles.foodBlob, styles.foodChickpea]} />
                    </View>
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
            <Text style={styles.subtitle}>Choose one goal so AuraFix can personalize your calories, workouts, and daily plan.</Text>
            <View style={styles.optionList}>
                {goals.map((option) => {
                    const selected = goal === option.key;
                    return (
                        <TouchableOpacity key={option.key} style={[styles.optionCard, selected && styles.optionSelected]} onPress={() => setGoal(option.key)} activeOpacity={0.84}>
                            <View style={styles.optionIcon}><Ionicons name={option.icon} size={30} color={colors.accent} /></View>
                            <Text style={styles.optionTitle}>{option.title}</Text>
                            <SelectCheck selected={selected} />
                        </TouchableOpacity>
                    );
                })}
            </View>
            <View style={styles.insightCard}>
                <Ionicons name="radio-outline" size={56} color={colors.accent} />
                <View style={styles.insightCopy}>
                    <Text style={styles.insightTitle}>Personalized plan</Text>
                    <Text style={styles.insightText}>Calories, macros, and workouts tuned to your goal.</Text>
                </View>
            </View>
        </View>
    );

    const renderProfileStep = () => (
        <View style={styles.screenBlock}>
            <Text style={styles.eyebrow}>BASIC INFO</Text>
            <Text style={styles.title}>Tell us about you</Text>
            <Text style={styles.subtitle}>Used to calculate your daily calorie needs.</Text>
            <NumberCard label="Age" value={age} unit="years" min={13} max={90} onChange={setAge} />
            <View style={styles.sectionCard}>
                <View style={styles.cardTitleRow}><Text style={styles.cardTitle}>Sex</Text><Text style={styles.cardPill}>for recommendations</Text></View>
                <View style={styles.segmentRow}>
                    {(["male", "female", "other"] as SexKey[]).map((item) => (
                        <TouchableOpacity key={item} style={[styles.segment, sex === item && styles.segmentSelected]} onPress={() => setSex(item)}>
                            <Text style={[styles.segmentText, sex === item && styles.segmentTextSelected]}>{item[0].toUpperCase() + item.slice(1)}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
            <NumberCard label="Height" value={heightCm} unit="cm" min={120} max={230} onChange={setHeightCm} />
            <NumberCard label="Weight" value={weightKg} unit="kg" min={35} max={180} onChange={setWeightKg} />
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
                            <View style={styles.optionIcon}><Ionicons name={option.icon} size={30} color={colors.accent} /></View>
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
                            <Ionicons name={star <= rating ? "star" : "star-outline"} size={48} color={star <= rating ? colors.accent : colors.borderStrong} />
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
            <View style={styles.quickCard}><Ionicons name="time-outline" size={34} color={colors.accent} /><Text style={styles.quickText}>Takes less than 30 seconds</Text></View>
        </View>
    );

    const renderPremiumStep = () => (
        <View style={[styles.screenBlock, styles.premiumScreen]}>
            <Text style={[styles.paywallTitle, styles.centerText]}>{firstName}, unlock better fitness results with <Text style={styles.paywallAccent}>AuraFix Premium</Text></Text>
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
        const goalLabel = goals.find((item) => item.key === goal)?.title ?? "Custom goal";
        const activityLabel = activities.find((item) => item.key === activity)?.title ?? "Active";
        return (
            <View style={styles.screenBlock}>
                <View style={styles.readyBadge}>
                    <Ionicons name="checkmark-circle" size={56} color={colors.accent} />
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
        if (currentStep === "scan") return renderScanStep();
        if (currentStep === "goal") return renderGoalStep();
        if (currentStep === "profile") return renderProfileStep();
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
            <ScrollView key={currentStep} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled">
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
    topBar: { minHeight: 62, paddingHorizontal: 20, paddingTop: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    backButton: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
    hiddenButton: { opacity: 0 },
    logoRow: { flexDirection: "row", alignItems: "center" },
    logoText: { color: "#FFFFFF", fontFamily: fonts.display, fontSize: 30, letterSpacing: 0 },
    logoTextDark: { color: "#111827" },
    logoAccent: { color: colors.accent, fontFamily: fonts.display, fontSize: 30, letterSpacing: 0 },
    skipButton: { minWidth: 54, alignItems: "flex-end", paddingVertical: 8 },
    skipPlaceholder: { width: 54 },
    skipText: { color: "rgba(255,255,255,0.78)", fontFamily: fonts.labelStrong, fontSize: 17 },
    skipTextDark: { color: "#111827" },
    scrollContent: { paddingHorizontal: 20, paddingBottom: 12 },
    screenBlock: { paddingTop: 18 },
    premiumScreen: { paddingTop: 10 },
    eyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 13, lineHeight: 18, letterSpacing: 3.4, marginBottom: 12 },
    title: { color: "#FFFFFF", fontFamily: fonts.display, fontSize: 38, lineHeight: 44, letterSpacing: 0, marginBottom: 12 },
    subtitle: { color: "rgba(255,255,255,0.70)", fontFamily: fonts.body, fontSize: 18, lineHeight: 27, marginBottom: 24 },
    centerText: { textAlign: "center" },
    scanCard: { borderRadius: 26, borderWidth: 1.5, borderColor: colors.accent, padding: 14, marginBottom: 28, backgroundColor: "rgba(96,165,250,0.06)", shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 0 } },
    scanFrame: { height: 310, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.04)" },
    plate: { width: 250, height: 250, borderRadius: 125, backgroundColor: "#121212", borderWidth: 6, borderColor: "#2A2A2E", overflow: "hidden" },
    foodBlob: { position: "absolute", borderRadius: 999 },
    foodRice: { width: 145, height: 120, left: 22, top: 20, backgroundColor: "#ECE7DA" },
    foodProtein: { width: 150, height: 95, left: 26, top: 82, backgroundColor: "#C7834D" },
    foodGreen: { width: 104, height: 104, right: 20, top: 28, backgroundColor: "#2F8B43" },
    foodAvocado: { width: 115, height: 82, left: 82, bottom: 20, backgroundColor: "#95C76D" },
    foodChickpea: { width: 96, height: 92, right: 24, bottom: 36, backgroundColor: "#C69233" },
    scanLine: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 1, shadowRadius: 16 },
    scanPill: { position: "absolute", bottom: 18, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radii.pill, paddingHorizontal: 16, paddingVertical: 9, borderWidth: 1, borderColor: colors.accent, backgroundColor: "rgba(0,0,0,0.82)" },
    scanPillText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 15 },
    macroGrid: { flexDirection: "row", gap: 8, marginTop: 12 },
    macroTile: { flex: 1, minHeight: 104, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.04)" },
    macroLabel: { marginTop: 6, color: "rgba(255,255,255,0.72)", fontFamily: fonts.body, fontSize: 12 },
    macroValue: { marginTop: 4, color: colors.text, fontFamily: fonts.display, fontSize: 24 },
    optionList: { gap: 12 },
    optionCard: { minHeight: 82, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.20)", backgroundColor: "rgba(255,255,255,0.025)", flexDirection: "row", alignItems: "center", padding: 14, gap: 14 },
    activityOption: { minHeight: 92 },
    optionSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)", shadowColor: colors.accent, shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
    optionIcon: { width: 60, height: 60, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(96,165,250,0.55)", backgroundColor: "rgba(96,165,250,0.08)" },
    optionTitle: { flex: 1, color: colors.text, fontFamily: fonts.display, fontSize: 20, lineHeight: 25 },
    optionCopy: { flex: 1, minWidth: 0 },
    optionSubtitle: { marginTop: 4, color: "rgba(255,255,255,0.58)", fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
    checkCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: "rgba(255,255,255,0.42)", alignItems: "center", justifyContent: "center" },
    checkCircleSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    insightCard: { marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.05)", padding: 18, flexDirection: "row", alignItems: "center", gap: 18 },
    insightCopy: { flex: 1 },
    insightTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
    insightText: { marginTop: 5, color: "rgba(255,255,255,0.68)", fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
    sectionCard: { borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.20)", backgroundColor: "rgba(255,255,255,0.035)", padding: 16, marginBottom: 12 },
    cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 12 },
    cardTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 20 },
    cardPill: { color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 12, borderRadius: radii.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", paddingHorizontal: 10, paddingVertical: 5, overflow: "hidden" },
    segmentRow: { flexDirection: "row", gap: 8 },
    segment: { flex: 1, minHeight: 46, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.03)" },
    segmentSelected: { borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.18)" },
    segmentText: { color: "rgba(255,255,255,0.70)", fontFamily: fonts.labelStrong, fontSize: 14 },
    segmentTextSelected: { color: colors.accent },
    numberRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    roundBtn: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.06)" },
    numberValue: { color: colors.accent, fontFamily: fonts.display, fontSize: 40, lineHeight: 44 },
    timelineCard: { marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", padding: 18 },
    timelineTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 17, marginBottom: 20 },
    timelineTrack: { height: 2, backgroundColor: "rgba(255,255,255,0.28)", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    timelineDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: "#8B8B91" },
    timelineDotActive: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
    reviewCard: { borderRadius: 24, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: "rgba(96,165,250,0.07)", padding: 18, marginTop: 14 },
    starRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
    reviewTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 25, textAlign: "center", marginBottom: 18 },
    reviewChips: { flexDirection: "row", flexWrap: "wrap", gap: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.14)", paddingTop: 18 },
    reviewChip: { width: "48%", minHeight: 52, borderRadius: 26, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8 },
    reviewChipText: { color: colors.text, fontFamily: fonts.body, fontSize: 14 },
    reviewInputWrap: { marginTop: 18, minHeight: 118, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", padding: 14, flexDirection: "row", alignItems: "flex-end" },
    reviewInput: { flex: 1, minHeight: 88, color: colors.text, fontFamily: fonts.body, fontSize: 16, textAlignVertical: "top" },
    quickCard: { marginTop: 16, borderRadius: 17, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.04)", minHeight: 70, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
    quickText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 17 },
    paywallTitle: { color: "#111827", fontFamily: fonts.display, fontSize: 28, lineHeight: 35, letterSpacing: 0, marginBottom: 10 },
    paywallAccent: { color: "#2563EB" },
    paywallSubtitle: { color: "#6B7280", fontFamily: fonts.body, fontSize: 17, lineHeight: 24, marginBottom: 20 },
    compareCard: { borderRadius: 22, backgroundColor: "#FFFFFF", padding: 12, shadowColor: "#111827", shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
    compareHeader: { flexDirection: "row", alignItems: "center", paddingBottom: 8 },
    compareFeatureColumn: { flex: 1 },
    compareTitle: { width: 72, textAlign: "center", color: "#111827", fontFamily: fonts.display, fontSize: 14, letterSpacing: 1.2 },
    comparePremium: { color: "#2563EB" },
    featureRow: { minHeight: 48, flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
    featureLabelRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
    featureIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(37,99,235,0.10)" },
    featureText: { flex: 1, color: "#111827", fontFamily: fonts.labelStrong, fontSize: 14 },
    featureMark: { width: 72, alignItems: "center" },
    featureMarkPremium: { backgroundColor: "rgba(37,99,235,0.05)", alignSelf: "stretch", justifyContent: "center" },
    featureDash: { color: "#9CA3AF", fontFamily: fonts.display, fontSize: 20 },
    choosePlanText: { marginTop: 22, marginBottom: 12, textAlign: "center", color: "#111827", fontFamily: fonts.display, fontSize: 21 },
    planRow: { flexDirection: "row", gap: 9 },
    planCard: { flex: 1, minHeight: 126, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 8, shadowColor: "#111827", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
    planSelected: { borderColor: "#2563EB", borderWidth: 2, backgroundColor: "#EEF6FF" },
    planBadge: { position: "absolute", top: -10, borderRadius: radii.pill, overflow: "hidden", backgroundColor: "#2563EB", color: "#FFFFFF", fontFamily: fonts.labelStrong, fontSize: 9, paddingHorizontal: 8, paddingVertical: 4 },
    planTitle: { color: "#111827", fontFamily: fonts.labelStrong, fontSize: 15 },
    planTextSelected: { color: "#2563EB" },
    planPrice: { marginTop: 6, color: "#111827", fontFamily: fonts.display, fontSize: 30 },
    planCadence: { color: "#6B7280", fontFamily: fonts.body, fontSize: 12 },
    termsText: { marginTop: 16, textAlign: "center", color: "#6B7280", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    bottomBar: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, backgroundColor: "#000000" },
    premiumBottomBar: { backgroundColor: "#F7F5F0" },
    dotsRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 12, marginBottom: 14 },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.34)" },
    dotActive: { width: 13, height: 13, borderRadius: 7, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.9, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
    ctaButton: { minHeight: 62, borderRadius: 15, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16 },
    premiumCtaButton: { backgroundColor: "#2563EB" },
    ctaText: { color: "#04111F", fontFamily: fonts.display, fontSize: 20 },
    laterButton: { alignItems: "center", paddingTop: 14, paddingBottom: 2 },
    laterText: { color: "rgba(255,255,255,0.62)", fontFamily: fonts.body, fontSize: 16 },
    readyBadge: { alignSelf: "center", width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(96,165,250,0.14)", borderWidth: 1, borderColor: colors.accent, marginBottom: 20 },
    readyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
    readyMetric: { width: "48%", minHeight: 112, borderRadius: 18, borderWidth: 1, borderColor: "rgba(96,165,250,0.45)", backgroundColor: "rgba(96,165,250,0.10)", alignItems: "center", justifyContent: "center", padding: 12 },
    readyMetricValue: { marginTop: 8, color: colors.text, fontFamily: fonts.display, fontSize: 22 },
    readyMetricLabel: { marginTop: 3, color: "rgba(255,255,255,0.64)", fontFamily: fonts.body, fontSize: 13 },
    readyList: { marginTop: 18, gap: 10 },
    planReadyRow: { minHeight: 70, borderRadius: 17, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.045)", paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 14 },
    planReadyCopy: { flex: 1 },
    planReadyLabel: { color: "rgba(255,255,255,0.58)", fontFamily: fonts.body, fontSize: 13 },
    planReadyValue: { marginTop: 2, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 16 },
}));

