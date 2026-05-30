import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from "react-native-svg";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { useAuthStore } from "../../store/authStore";
import { useHydrationQuery } from "../../hooks/queries/useHydrationQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useSetHydrationGoalMutation,
    useUpdateHydrationMutation,
} from "../../hooks/mutations/useHydrationMutation";
import { styles } from "../../styling/Page/hydrationStyles.css";

type NavigationProp = NativeStackNavigationProp<any>;

const RING_SIZE = 102;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const MAX_BOTTLE_FILL = 100;

const formatLiters = (ml: number) => (ml / 1000).toFixed(1);

type StatCardProps = {
    icon: React.ComponentProps<typeof Ionicons>["name"];
    color: string;
    value: string;
    label: string;
};

function StatCard({ icon, color, value, label }: StatCardProps) {
    return (
        <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: `${color}22` }]}>
                <Ionicons name={icon} size={17} color={color} />
            </View>
            <Text style={styles.statValue}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );
}

export default function HydrationScreen() {
    const navigation = useNavigation<NavigationProp>();
    const token = useAuthStore((state) => state.token);
    const hydrationQuery = useHydrationQuery();
    const updateHydrationMutation = useUpdateHydrationMutation();
    const setHydrationGoalMutation = useSetHydrationGoalMutation();
    const hydration = hydrationQuery.data?.hydration ?? null;
    const [goalInput, setGoalInput] = useState("");
    const [feedback, setFeedback] = useState("");
    const loading = hydrationQuery.isLoading;
    const saving = updateHydrationMutation.isPending || setHydrationGoalMutation.isPending;

    const progressPercent = hydration?.progressPercent ?? 0;
    const intakeMl = hydration?.intakeMl ?? 0;
    const goalMl = hydration?.goalMl ?? 0;
    const remainingMl = Math.max(goalMl - intakeMl, 0);
    const bottleFill = Math.min(progressPercent, MAX_BOTTLE_FILL);
    const cupsDone = Math.min(Math.floor(intakeMl / 200), 8);
    const ringDashOffset = RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * progressPercent) / 100;

    const statusText = useMemo(() => {
        if (!goalMl) return "Set goal";
        if (progressPercent >= 100) return "Complete";
        return `${progressPercent}%`;
    }, [goalMl, progressPercent]);

    useEffect(() => {
        setGoalInput(hydration?.goalMl ? String(hydration.goalMl) : "");
    }, [hydration?.goalMl]);

    useEffect(() => {
        if (hydrationQuery.isError) {
            setFeedback("Could not load hydration right now.");
        }
    }, [hydrationQuery.isError]);

    useRefreshOnFocus(hydrationQuery.refetch, Boolean(token));

    const handleAdjustWater = async (action: "increment" | "decrement") => {
        if (!token || saving) return;

        setFeedback("");

        try {
            await updateHydrationMutation.mutateAsync(action);
        } catch (error) {
            console.error("Failed to update hydration:", error);
            setFeedback("Water intake could not be updated.");
        }
    };

    const handleSaveGoal = async () => {
        if (!token || saving) return;

        const parsedGoal = Number(goalInput);
        if (!Number.isInteger(parsedGoal) || parsedGoal <= 0) {
            setFeedback("Enter a valid goal in ml.");
            return;
        }

        setFeedback("");

        try {
            await setHydrationGoalMutation.mutateAsync(parsedGoal);
        } catch (error) {
            console.error("Failed to save hydration goal:", error);
            setFeedback("Goal could not be saved.");
        }
    };

    const handleGoalChange = (value: string) => {
        setGoalInput(value.replace(/\D/g, ""));
    };

    return (
        <SafeAreaView style={styles.container}>
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.backButton}
                        onPress={() => navigation.goBack()}
                    >
                        <Ionicons name="arrow-back" size={20} color="#F5F7FF" />
                    </TouchableOpacity>

                    <View style={styles.headerCopy}>
                        <Text style={styles.eyebrow}>Water Intake</Text>
                        <Text style={styles.title}>Hydration</Text>
                    </View>

                    <View style={styles.statusPill}>
                        <Text style={styles.statusPillText}>{statusText}</Text>
                    </View>
                </View>

                <LinearGradient
                    colors={["#132542", "#0A1427", "#07101F"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                >
                    <View style={styles.heroTopRow}>
                        <View>
                            <Text style={styles.heroLabel}>Today</Text>
                            <Text style={styles.heroValue}>
                                {formatLiters(intakeMl)}
                                <Text style={styles.heroUnit}> L</Text>
                            </Text>
                            <Text style={styles.heroGoal}>
                                {goalMl > 0 ? `of ${formatLiters(goalMl)} L goal` : "No goal set"}
                            </Text>
                        </View>

                        <View style={styles.ringWrap}>
                            <Svg width={RING_SIZE} height={RING_SIZE}>
                                <Defs>
                                    <SvgLinearGradient id="hydrationRing" x1="0" y1="0" x2="1" y2="1">
                                        <Stop offset="0%" stopColor="#8FD7FF" />
                                        <Stop offset="100%" stopColor="#C8FF63" />
                                    </SvgLinearGradient>
                                </Defs>
                                <Circle
                                    cx={RING_SIZE / 2}
                                    cy={RING_SIZE / 2}
                                    r={RING_RADIUS}
                                    stroke="#263552"
                                    strokeWidth={RING_STROKE}
                                    fill="none"
                                />
                                <Circle
                                    cx={RING_SIZE / 2}
                                    cy={RING_SIZE / 2}
                                    r={RING_RADIUS}
                                    stroke="url(#hydrationRing)"
                                    strokeWidth={RING_STROKE}
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                                    strokeDashoffset={ringDashOffset}
                                    rotation="-90"
                                    origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                                />
                            </Svg>
                            <View style={styles.ringCenter}>
                                <Text style={styles.ringPercent}>{progressPercent}%</Text>
                                <Text style={styles.ringLabel}>goal</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.bottleZone}>
                        <View style={styles.bottleGlow} />
                        <View style={styles.bottleCap} />
                        <View style={styles.bottleNeck} />
                        <View style={styles.bottleBody}>
                            <View style={[styles.bottleFill, { height: `${bottleFill}%` }]}>
                                <View style={styles.bottleWave} />
                            </View>
                            <View style={styles.bottleShine} />
                        </View>
                    </View>

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            activeOpacity={0.86}
                            disabled={saving}
                            style={[styles.adjustButton, styles.minusButton]}
                            onPress={() => handleAdjustWater("decrement")}
                        >
                            <Ionicons name="remove" size={20} color="#FFAD91" />
                            <Text style={styles.adjustText}>200 ml</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.86}
                            disabled={saving}
                            style={[styles.adjustButton, styles.plusButton]}
                            onPress={() => handleAdjustWater("increment")}
                        >
                            <Ionicons name="add" size={20} color="#C8FF63" />
                            <Text style={styles.adjustText}>200 ml</Text>
                        </TouchableOpacity>
                    </View>

                    {loading && (
                        <View style={styles.loadingOverlay}>
                            <ActivityIndicator color="#8FD7FF" />
                        </View>
                    )}
                </LinearGradient>

                <View style={styles.goalCard}>
                    <View style={styles.goalHeader}>
                        <View>
                            <Text style={styles.goalTitle}>Daily Goal</Text>
                            <Text style={styles.goalHint}>Choose your own target</Text>
                        </View>
                        <Ionicons name="flag-outline" size={20} color="#C8FF63" />
                    </View>

                    <View style={styles.goalInputRow}>
                        <View style={styles.goalInputWrap}>
                            <TextInput
                                value={goalInput}
                                onChangeText={handleGoalChange}
                                keyboardType="number-pad"
                                placeholder="2500"
                                placeholderTextColor="#52637E"
                                style={styles.goalInput}
                            />
                            <Text style={styles.goalUnit}>ml</Text>
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.86}
                            disabled={saving}
                            style={[
                                styles.saveGoalButton,
                                saving && styles.saveGoalButtonDisabled,
                            ]}
                            onPress={handleSaveGoal}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#07111F" />
                            ) : (
                                <Text style={styles.saveGoalText}>Save</Text>
                            )}
                        </TouchableOpacity>
                    </View>

                    {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}
                </View>

                <View style={styles.statGrid}>
                    <StatCard
                        icon="water"
                        color="#8FD7FF"
                        value={`${intakeMl} ml`}
                        label="Logged"
                    />
                    <StatCard
                        icon="flag"
                        color="#C8FF63"
                        value={`${goalMl} ml`}
                        label="Goal"
                    />
                    <StatCard
                        icon="hourglass-outline"
                        color="#FFB86B"
                        value={`${remainingMl} ml`}
                        label="Remaining"
                    />
                    <StatCard
                        icon="add-circle"
                        color="#B89CFF"
                        value="200 ml"
                        label="Per tap"
                    />
                </View>

                <View style={styles.rhythmCard}>
                    <View style={styles.rhythmHeader}>
                        <Text style={styles.rhythmTitle}>Cup Rhythm</Text>
                        <Text style={styles.rhythmMeta}>{cupsDone}/8</Text>
                    </View>

                    <View style={styles.cupRow}>
                        {Array.from({ length: 8 }).map((_, index) => {
                            const isActive = index < cupsDone;

                            return (
                                <View
                                    key={index}
                                    style={[styles.cup, isActive && styles.cupActive]}
                                >
                                    <Ionicons
                                        name={isActive ? "water" : "water-outline"}
                                        size={20}
                                        color={isActive ? "#8FD7FF" : "#52637E"}
                                    />
                                    <Text style={[styles.cupText, isActive && styles.cupTextActive]}>
                                        {index + 1}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
