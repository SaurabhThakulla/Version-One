import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { useAuthStore } from "../../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { useHydrationQuery } from "../../hooks/queries/useHydrationQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useSetHydrationGoalMutation,
    useUpdateHydrationMutation,
} from "../../hooks/mutations/useHydrationMutation";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import type { HydrationAction } from "../../api/hydration";
import { styles } from "../../styling/Page/hydrationStyles.css";
import { colors } from "../../styling/theme";

type NavigationProp = NativeStackNavigationProp<any>;

const RING_SIZE = 102;
const RING_STROKE = 3;
const MAX_BOTTLE_FILL = 100;
// Each tap is one server-defined step (200 ml); used only for optimistic display.
const STEP_ML = 200;
// Save once the user stops tapping for this long.
const FLUSH_DELAY_MS = 1000;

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
    const token = useAuthStore((state) => state.accessToken);
    const hydrationQuery = useHydrationQuery();
    const updateHydrationMutation = useUpdateHydrationMutation();
    const setHydrationGoalMutation = useSetHydrationGoalMutation();
    const hydration = hydrationQuery.data?.hydration ?? null;
    const [goalInput, setGoalInput] = useState("");
    const [feedback, setFeedback] = useState("");
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const loading = hydrationQuery.isLoading;
    const saving = setHydrationGoalMutation.isPending;

    // Net water taps queued locally but not yet saved to the backend. The ref is
    // the source of truth read by the debounced flush (no stale-closure bugs);
    // the state mirror drives the optimistic UI re-render.
    const [pendingSteps, setPendingSteps] = useState(0);
    const pendingStepsRef = useRef(0);
    const isFlushingRef = useRef(false);

    const setPending = useCallback((next: number) => {
        pendingStepsRef.current = next;
        setPendingSteps(next);
    }, []);

    const goalMl = hydration?.goalMl && hydration.goalMl > 0
        ? hydration.goalMl
        : localPlan?.hydrationGoalMl ?? 0;
    // Optimistic intake = server value + locally queued taps, so the UI reacts
    // instantly while the actual save is debounced.
    const intakeMl = Math.max((hydration?.intakeMl ?? 0) + pendingSteps * STEP_ML, 0);
    const serverProgress = hydration?.progressPercent ?? 0;
    const progressPercent =
        pendingSteps === 0 || goalMl <= 0
            ? serverProgress
            : Math.min(Math.round((intakeMl / goalMl) * 100), 999);
    const remainingMl = Math.max(goalMl - intakeMl, 0);
    const bottleFill = Math.min(progressPercent, MAX_BOTTLE_FILL);
    const cupsDone = Math.min(Math.floor(intakeMl / 200), 8);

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

    const flushHydration = useCallback(async () => {
        if (isFlushingRef.current || !token) return;

        isFlushingRef.current = true;
        try {
            // The backend only accepts one increment/decrement per request (no
            // bulk or absolute-set endpoint), so a net change of N is replayed as
            // N sequential step requests. Taps made mid-flush are added to the
            // ref and picked up by the loop, so none are lost.
            while (pendingStepsRef.current !== 0) {
                const isUp = pendingStepsRef.current > 0;
                const action: HydrationAction = isUp ? "increment" : "decrement";
                await updateHydrationMutation.mutateAsync(action);
                setPending(pendingStepsRef.current - (isUp ? 1 : -1));
            }
        } catch (error) {
            console.error("Failed to update hydration:", error);
            // Roll back the queued optimistic taps and resync with the server.
            setPending(0);
            setFeedback("Water intake could not be updated.");
            void hydrationQuery.refetch();
        } finally {
            isFlushingRef.current = false;
        }
    }, [token, updateHydrationMutation, hydrationQuery, setPending]);

    const debouncedFlush = useDebouncedCallback(flushHydration, FLUSH_DELAY_MS);

    const handleAdjustWater = (action: "increment" | "decrement") => {
        if (!token) return;
        // Don't queue a decrement that would take the optimistic total below zero.
        // Read the ref (synchronous) so rapid taps don't queue extra decrements.
        const optimistic = Math.max(
            (hydration?.intakeMl ?? 0) + pendingStepsRef.current * STEP_ML,
            0
        );
        if (action === "decrement" && optimistic <= 0) return;

        setFeedback("");
        setPending(pendingStepsRef.current + (action === "increment" ? 1 : -1));
        debouncedFlush();
    };

    // Flush any queued taps when leaving the screen so they aren't lost.
    const flushRef = useRef(flushHydration);
    useEffect(() => {
        flushRef.current = flushHydration;
    }, [flushHydration]);
    useEffect(() => {
        return () => {
            if (pendingStepsRef.current !== 0) {
                void flushRef.current();
            }
        };
    }, []);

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
                        <Ionicons name="arrow-back" size={20} color={colors.text} />
                    </TouchableOpacity>

                    <View style={styles.headerCopy}>
                        <Text style={styles.eyebrow}>Water Intake</Text>
                        <Text style={styles.title}>Hydration</Text>
                    </View>

                    <View style={styles.statusPill}>
                        <Text style={styles.statusPillText}>{statusText}</Text>
                    </View>
                </View>

                <View style={styles.heroCard}>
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
                            <AnimatedProgressRing
                                progress={progressPercent}
                                size={RING_SIZE}
                                strokeWidth={RING_STROKE}
                            />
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
                            style={[styles.adjustButton, styles.minusButton]}
                            onPress={() => handleAdjustWater("decrement")}
                        >
                            <Ionicons name="remove" size={20} color={colors.danger} />
                            <Text style={styles.adjustText}>200 ml</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={[styles.adjustButton, styles.plusButton]}
                            onPress={() => handleAdjustWater("increment")}
                        >
                            <Ionicons name="add" size={20} color={colors.accent} />
                            <Text style={styles.adjustText}>200 ml</Text>
                        </TouchableOpacity>
                    </View>

                    {loading && (
                        <View style={styles.loadingOverlay}>
                            <ActivityIndicator color={colors.accent} />
                        </View>
                    )}
                </View>

                <View style={styles.goalCard}>
                    <View style={styles.goalHeader}>
                        <View>
                            <Text style={styles.goalTitle}>Daily Goal</Text>
                            <Text style={styles.goalHint}>Choose your own target</Text>
                        </View>
                        <Ionicons name="flag-outline" size={20} color={colors.accent} />
                    </View>

                    <View style={styles.goalInputRow}>
                        <View style={styles.goalInputWrap}>
                            <TextInput
                                value={goalInput}
                                onChangeText={handleGoalChange}
                                keyboardType="number-pad"
                                placeholder="2500"
                                placeholderTextColor={colors.textSecondary}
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
                                <ActivityIndicator size="small" color={colors.onAccent} />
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
                        color={colors.accent}
                        value={`${intakeMl} ml`}
                        label="Logged"
                    />
                    <StatCard
                        icon="flag"
                        color={colors.accent}
                        value={`${goalMl} ml`}
                        label="Goal"
                    />
                    <StatCard
                        icon="hourglass-outline"
                        color={colors.warning}
                        value={`${remainingMl} ml`}
                        label="Remaining"
                    />
                    <StatCard
                        icon="add-circle"
                        color={colors.accent}
                        value="200 ml"
                        label="Per tap"
                    />
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}

