import React, { useCallback, useState } from "react";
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
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import Svg, {
    Circle,
    Defs,
    LinearGradient as SvgLinearGradient,
    Line,
    Path,
    Stop,
} from "react-native-svg";

import { styles } from "../../styling/Page/homeStyles";
import TopNavbar from "../../components/TopNavbar";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { useAuthStore } from "../../store/authStore";
import { getCategories } from "../../api/categories";
import { getTasks } from "../../api/tasks";
import { getHydration, type Hydration } from "../../api/hydration";

const STEPS_PERCENT = 42;

type NavigationProp = NativeStackNavigationProp<any>;

const formatLiters = (ml: number) => {
    const liters = ml / 1000;
    return Number.isInteger(liters) ? liters.toFixed(0) : liters.toFixed(1);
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
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (circumference * progress) / 100;

    return (
        <View style={{ width: size, height: size }}>
            <Svg width={size} height={size}>
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={trackColor}
                    strokeWidth={strokeWidth}
                    fill="none"
                />
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={progressColor}
                    strokeWidth={strokeWidth}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                />
            </Svg>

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
    const [taskTotal, setTaskTotal] = useState(0);
    const [taskCompleted, setTaskCompleted] = useState(0);
    const [taskLoading, setTaskLoading] = useState(false);
    const [hydration, setHydration] = useState<Hydration | null>(null);
    const [hydrationLoading, setHydrationLoading] = useState(false);
    const fullName = user?.username || "User";
    const taskPercent = taskTotal > 0 ? Math.round((taskCompleted / taskTotal) * 100) : 0;
    const isCompactLayout = width < 380;
    const responsiveCardStyle = isCompactLayout ? styles.featureCardFull : undefined;
    const tasksLeft = Math.max(taskTotal - taskCompleted, 0);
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

    const loadOverallTaskCompletion = useCallback(async () => {
        if (!token) {
            setTaskTotal(0);
            setTaskCompleted(0);
            return;
        }

        setTaskLoading(true);

        try {
            const categoriesResponse = await getCategories(token);

            if (!categoriesResponse.success) {
                setTaskTotal(0);
                setTaskCompleted(0);
                return;
            }

            const taskLists = await Promise.all(
                categoriesResponse.categories.map(async (category) => {
                    try {
                        const response = await getTasks(token, category.id);
                        return response.success ? response.tasks : [];
                    } catch (error) {
                        console.error(`Failed to fetch tasks for category ${category.id}:`, error);
                        return [];
                    }
                })
            );

            const allTasks = taskLists.flat();
            const completedCount = allTasks.filter((task) => task.status).length;

            setTaskTotal(allTasks.length);
            setTaskCompleted(completedCount);
        } catch (error) {
            console.error("Failed to fetch overall task completion:", error);
            setTaskTotal(0);
            setTaskCompleted(0);
        } finally {
            setTaskLoading(false);
        }
    }, [token]);

    const loadHydration = useCallback(async () => {
        if (!token) {
            setHydration(null);
            return;
        }

        setHydrationLoading(true);

        try {
            const response = await getHydration(token);
            setHydration(response.hydration);
        } catch (error) {
            console.error("Failed to fetch hydration for home:", error);
            setHydration(null);
        } finally {
            setHydrationLoading(false);
        }
    }, [token]);

    useFocusEffect(
        useCallback(() => {
            loadOverallTaskCompletion();
            loadHydration();
        }, [loadOverallTaskCompletion, loadHydration])
    );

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
        <SafeAreaView style={styles.container}>
            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
            >
                <TopNavbar />
                <View style={styles.greetingBlock}>
                    <Text style={styles.greetingEyebrow}>
                        Hey {fullName}
                    </Text>

                    <Text style={styles.greetingTitle}>
                        Let's crush your goals today
                    </Text>
                </View>

                <LinearGradient
                    colors={["#17263F", "#0E172B", "#09111F"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                >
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
                            strokeWidth={10}
                            progressColor="#B8F84F"
                            trackColor="#2A3551"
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
                            color="#B8F84F"
                        />
                        <InfoChip
                            icon="flame"
                            label="remaining"
                            value="1,160 kcal"
                            color="#FF9B4A"
                        />
                        <InfoChip
                            icon="water"
                            label="water"
                            value={hydrationIntakeText}
                            color="#4AB8FF"
                        />
                    </View>

                    <View style={styles.heroProgressTrack}>
                        <View style={[styles.heroProgressFill, { width: `${taskPercent}%` }]} />
                    </View>
                </LinearGradient>

                <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Plan</Text>
                    <Text style={styles.sectionHint}>Today</Text>
                </View>

                <View style={styles.featureGrid}>
                    <LinearGradient
                        colors={["#CBFF67", "#A7EB43", "#82C936"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.featureCard, styles.workoutFeatureCard, responsiveCardStyle]}
                    >
                        <View style={styles.featureBadgeDark}>
                            <Ionicons name="barbell-outline" size={14} color="#15210C" />
                            <Text style={styles.featureBadgeDarkText}>Workout</Text>
                        </View>

                        <View style={styles.workoutFeatureBody}>
                            <Text style={styles.workoutFeatureSubtitle}>Choose your training focus</Text>
                            <Ionicons name="barbell-outline" size={54} color="#15210C" />
                        </View>

                        <ActionButton
                            title="Start Workout"
                            variant="dark"
                            onPress={handleWorkoutPress}
                            style={styles.featureButton}
                        />
                    </LinearGradient>

                    <View style={[styles.featureCard, styles.nutritionFeatureCard, responsiveCardStyle]}>
                        <View style={styles.featureBadge}>
                            <Ionicons name="leaf-outline" size={14} color="#B482FF" />
                            <Text style={styles.featureBadgeText}>Nutrition</Text>
                        </View>

                        <View style={styles.nutritionFeatureTop}>
                            <AvocadoIcon />
                        </View>
                        <View style={styles.nutritionFeatureCopy}>
                            <Text style={styles.nutritionFeatureValue}>1,160</Text>
                            <Text style={styles.nutritionFeatureLabel}>kcal remaining</Text>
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
                            <View style={[styles.activityIconBox, { backgroundColor: "rgba(163,123,255,0.16)" }]}>
                                <Ionicons name="footsteps-outline" size={20} color="#A37BFF" />
                            </View>
                            <Text style={styles.activityTitle}>Steps</Text>
                        </View>

                        <View style={styles.stepsMiniWrap}>
                            <CircularProgress
                                progress={STEPS_PERCENT}
                                size={88}
                                strokeWidth={10}
                                progressColor="#A37BFF"
                                trackColor="#252F47"
                            >
                                <Text style={styles.stepsValue}>840</Text>
                                <Text style={styles.stepsGoal}>/ 2000</Text>
                            </CircularProgress>
                        </View>

                        <View style={styles.activityFooter}>
                            <Text style={styles.activityMeta}>42% of goal</Text>
                            <Ionicons name="chevron-forward" size={16} color="#73809B" />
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
                            <View style={[styles.activityIconBox, { backgroundColor: "rgba(74,184,255,0.16)" }]}>
                                <Ionicons name="water-outline" size={20} color="#4AB8FF" />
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
                            <Ionicons name="add-circle-outline" size={16} color="#4AB8FF" />
                        </View>
                    </TouchableOpacity>
                </View>

                <View style={styles.qrCard}>
                    <View style={styles.qrIconBox}>
                        <Ionicons name="scan-outline" size={24} color="#86B9FF" />
                    </View>

                    <View style={styles.qrCopy}>
                        <Text style={styles.qrTitle}>QR Check-in</Text>
                        <Text style={styles.qrSubtitle}>
                            Scan your gym or meal QR to auto-log tasks.
                        </Text>
                    </View>

                    <ActionButton title="Scan Now" variant="accent" />
                </View>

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
                            <Defs>
                                <SvgLinearGradient id="strokeGrad" x1="0" y1="0" x2="1" y2="0">
                                    <Stop offset="0%" stopColor="#A8EF44" />
                                    <Stop offset="100%" stopColor="#CDFC66" />
                                </SvgLinearGradient>

                                <SvgLinearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
                                    <Stop offset="0%" stopColor="rgba(184,248,79,0.38)" />
                                    <Stop offset="100%" stopColor="rgba(184,248,79,0.01)" />
                                </SvgLinearGradient>
                            </Defs>

                            <Line
                                x1="0"
                                y1="115"
                                x2="330"
                                y2="115"
                                stroke="#2D3956"
                                strokeWidth="1"
                            />

                            <Path
                                d="M10 100 C 38 84, 54 62, 80 68 C 106 74, 124 82, 148 62 C 172 42, 198 58, 222 64 C 246 70, 264 42, 292 54 C 308 61, 318 66, 326 68 L 326 115 L 10 115 Z"
                                fill="url(#fillGrad)"
                            />

                            <Path
                                d="M10 100 C 38 84, 54 62, 80 68 C 106 74, 124 82, 148 62 C 172 42, 198 58, 222 64 C 246 70, 264 42, 292 54 C 308 61, 318 66, 326 68"
                                fill="none"
                                stroke="url(#strokeGrad)"
                                strokeWidth="4"
                                strokeLinecap="round"
                            />

                            <Circle cx="264" cy="52" r="7" fill="#B8F84F" />
                            <Circle cx="264" cy="52" r="14" fill="rgba(184,248,79,0.2)" />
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
