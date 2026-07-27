import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    Easing,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { useAuthStore } from "../../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import {
    useHydrationLoggedDatesMonthQuery,
    useHydrationQuery,
} from "../../hooks/queries/useHydrationQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useSetHydrationGoalMutation,
    useUpdateHydrationMutation,
} from "../../hooks/mutations/useHydrationMutation";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import { setHydrationGoal, updateHydration } from "../../api/hydration";
import type { Hydration, HydrationAction } from "../../api/hydration";
import {
    createHydrationLog,
    getLocalHydration,
    saveHydrationMirror,
} from "../../db/syncQueue";
import { createClientMutationId } from "../../db/sqlite";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { getLocalDateKey } from "../../utils/date";
import { syncLoggedDatesMonthCache } from "../../utils/loggedDatesCache";
import { styles } from "../../styling/Page/hydrationStyles.css";
import { colors } from "../../styling/theme";

type NavigationProp = NativeStackNavigationProp<any>;

const RING_SIZE = 102;
const RING_STROKE = 3;
const MAX_BOTTLE_FILL = 100;
// Each tap is one server-defined step (200 ml); used only for optimistic display.
const STEP_ML = 200;
// Save once the user stops tapping for this long.
const FLUSH_DELAY_MS = 350;

const formatLiters = (ml: number) => (ml / 1000).toFixed(1);

const parseDateKey = (dateKey: string) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
};

const shiftMonth = (date: Date, numberOfMonths: number) =>
    new Date(date.getFullYear(), date.getMonth() + numberOfMonths, 1);

const formatDateLabel = (dateKey: string) => {
    if (dateKey === getLocalDateKey()) {
        return "Today";
    }

    return parseDateKey(dateKey).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
};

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
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { isPremiumUser } = useAdEligibility();
    const canUseOffline = Boolean(isPremiumUser && userId);
    const [selectedDateKey, setSelectedDateKey] = useState(getLocalDateKey);
    const [visibleCalendarMonth, setVisibleCalendarMonth] = useState(() =>
        parseDateKey(getLocalDateKey())
    );
    const [isCalendarVisible, setIsCalendarVisible] = useState(false);
    const visibleMonthKey = useMemo(
        () => getLocalDateKey(visibleCalendarMonth).slice(0, 7),
        [visibleCalendarMonth]
    );
    const hydrationQuery = useHydrationQuery(selectedDateKey);
    const hydrationLoggedDatesQuery = useHydrationLoggedDatesMonthQuery(
        visibleMonthKey,
        isCalendarVisible
    );
    const updateHydrationMutation = useUpdateHydrationMutation(selectedDateKey);
    const setHydrationGoalMutation = useSetHydrationGoalMutation(selectedDateKey);
    const [offlineHydration, setOfflineHydration] = useState<Hydration | null>(null);
    const hydration = offlineHydration ?? hydrationQuery.data?.hydration ?? null;
    const [goalInput, setGoalInput] = useState("");
    const [feedback, setFeedback] = useState("");
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const [isOnline, setIsOnline] = useState(true);
    const [offlineSaving, setOfflineSaving] = useState(false);
    const hydrationRef = useRef<Hydration | null>(null);
    const appliedLocalPlanGoalRef = useRef(false);
    const loading = hydrationQuery.isLoading;
    const saving = setHydrationGoalMutation.isPending || offlineSaving;

    // Net water taps queued locally but not yet saved to the backend. The ref is
    // the source of truth read by the debounced flush (no stale-closure bugs);
    // the state mirror drives the optimistic UI re-render.
    const [pendingSteps, setPendingSteps] = useState(0);
    const pendingStepsRef = useRef(0);
    const isFlushingRef = useRef(false);
    // Serialize premium writes so rapid taps cannot be overwritten by stale responses.
    const premiumHydrationWriteChainRef = useRef(Promise.resolve());
    const premiumHydrationVersionRef = useRef(0);
    const premiumHydrationNeedsSyncRef = useRef(false);

    const setPending = useCallback((next: number) => {
        pendingStepsRef.current = next;
        setPendingSteps(next);
    }, []);

    useEffect(() => {
        setPending(0);
    }, [selectedDateKey, setPending]);

    useEffect(() => {
        setOfflineHydration(null);
    }, [selectedDateKey]);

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
    const wave = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const animation = Animated.loop(
            Animated.timing(wave, {
                toValue: 1,
                duration: 2800,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
            })
        );

        animation.start();
        return () => animation.stop();
    }, [wave]);

    const waveTranslateX = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [-18, 18, -18],
    });
    const waveBackTranslateX = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [14, -14, 14],
    });
    const bubbleTranslateY = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [5, -8, 5],
    });
    const bubbleOpacity = wave.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [0.26, 0.48, 0.26],
    });

    useEffect(() => {
        hydrationRef.current = hydration;
    }, [hydration]);

    useEffect(() => {
        let isMounted = true;

        void getLocalOnboardingPlan().then((plan) => {
            if (isMounted) {
                setLocalPlan(plan);
            }
        });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;

        void NetInfo.fetch().then((state) => {
            if (!isMounted) {
                return;
            }

            setIsOnline(state.isConnected === true && state.isInternetReachable !== false);
        });

        const unsubscribe = NetInfo.addEventListener((state) => {
            setIsOnline(state.isConnected === true && state.isInternetReachable !== false);
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (!canUseOffline || !userId || isOnline) {
            return;
        }

        void getLocalHydration(userId, selectedDateKey).then((localHydration) => {
            if (localHydration) {
                setOfflineHydration(localHydration);
            }
        });
    }, [canUseOffline, isOnline, selectedDateKey, userId]);

    useEffect(() => {
        if (!canUseOffline || !userId || !hydrationQuery.data?.hydration) {
            return;
        }

        void saveHydrationMirror(userId, hydrationQuery.data.hydration);
        if (isOnline) {
            setOfflineHydration(null);
        }
    }, [canUseOffline, hydrationQuery.data?.hydration, isOnline, userId]);

    useEffect(() => {
        setGoalInput(
            hydration?.goalMl
                ? String(hydration.goalMl)
                : localPlan?.hydrationGoalMl
                    ? String(localPlan.hydrationGoalMl)
                    : ""
        );
    }, [hydration?.goalMl, localPlan?.hydrationGoalMl]);

    useEffect(() => {
        if (hydrationQuery.isError) {
            setFeedback("Could not load hydration right now.");
        }
    }, [hydrationQuery.isError]);

    useRefreshOnFocus(hydrationQuery.refetch, Boolean(token));

    const cacheHydrationResponse = useCallback((response: { hydration: Hydration }) => {
        queryClient.setQueryData(
            queryKeys.hydration.byDate(response.hydration.entryDate),
            {
                success: true,
                message: "Hydration updated",
                hydration: response.hydration,
            }
        );
        syncLoggedDatesMonthCache(
            queryClient,
            queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
            userId,
            "hydration",
            response.hydration.entryDate,
            response.hydration.intakeMl > 0
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.hydration.all });
    }, [queryClient, userId]);

    const buildOptimisticHydration = useCallback((
        action: HydrationAction | "goal",
        goalOverride?: number
    ): Hydration => {
        const now = new Date().toISOString();
        const current = hydrationRef.current;
        const entryDate = selectedDateKey;
        const baseGoal = current?.goalMl && current.goalMl > 0
            ? current.goalMl
            : localPlan?.hydrationGoalMl ?? 0;
        const nextGoal = action === "goal" ? goalOverride ?? baseGoal : baseGoal;
        const currentIntake = current?.intakeMl ?? 0;
        const nextIntake = action === "increment"
            ? currentIntake + STEP_ML
            : action === "decrement"
                ? Math.max(currentIntake - STEP_ML, 0)
                : currentIntake;
        const nextProgress = nextGoal > 0
            ? Math.min(Math.round((nextIntake / nextGoal) * 100), 999)
            : 0;

        return {
            id: current?.id ?? `local_hydration_${entryDate}`,
            entryDate,
            intakeMl: nextIntake,
            goalMl: nextGoal,
            progressPercent: nextProgress,
            createdAt: current?.createdAt ?? now,
            updatedAt: now,
        };
    }, [localPlan?.hydrationGoalMl, selectedDateKey]);

    // When online we write straight to the server (so the background sync in
    // useOfflineSync has nothing to replay and can't double-count). We only fall
    // back to the local queue when offline or when the request fails, reusing the
    // same clientMutationId so the eventual replay is deduped server-side.
    const savePremiumHydrationAction = useCallback((action: HydrationAction) => {
        if (!userId) {
            return Promise.resolve();
        }

        const current = hydrationRef.current;
        if (action === "decrement" && (current?.intakeMl ?? 0) <= 0) {
            return;
        }

        const nextHydration = buildOptimisticHydration(action);
        hydrationRef.current = nextHydration;
        setOfflineHydration(nextHydration);

        const clientMutationId = createClientMutationId("hydration");
        const version = ++premiumHydrationVersionRef.current;

        const write = premiumHydrationWriteChainRef.current.then(async () => {
            let response: { hydration: Hydration } | null = null;

            if (isOnline && token) {
                try {
                    response = await updateHydration(
                        token,
                        action,
                        nextHydration.entryDate,
                        clientMutationId
                    );
                    await saveHydrationMirror(userId, response.hydration);
                } catch (error) {
                    console.warn("Hydration sync failed, queuing for retry:", error);
                }
            }

            if (!response) {
                premiumHydrationNeedsSyncRef.current = true;
                await createHydrationLog({
                    userId,
                    entryDate: nextHydration.entryDate,
                    action,
                    intakeMl: nextHydration.intakeMl,
                    goalMl: nextHydration.goalMl,
                    clientMutationId,
                });
                setFeedback(
                    isOnline
                        ? "Saved offline. We'll retry syncing soon."
                        : "Saved offline. We'll sync when you're back online."
                );
                return;
            }

            // Only the latest successful response may settle the displayed state.
            if (
                version === premiumHydrationVersionRef.current &&
                nextHydration.entryDate === selectedDateKey &&
                !premiumHydrationNeedsSyncRef.current
            ) {
                hydrationRef.current = response.hydration;
                setOfflineHydration(response.hydration);
                cacheHydrationResponse(response);
                setFeedback("");
            }
        });

        premiumHydrationWriteChainRef.current = write.catch(() => undefined);
        return write;
    }, [buildOptimisticHydration, cacheHydrationResponse, isOnline, selectedDateKey, token, userId]);

    const savePremiumHydrationGoal = useCallback(async (goalMlValue: number) => {
        if (!userId) {
            return;
        }

        setOfflineSaving(true);
        const nextHydration = buildOptimisticHydration("goal", goalMlValue);
        hydrationRef.current = nextHydration;
        setOfflineHydration(nextHydration);
        cacheHydrationResponse({ hydration: nextHydration });

        const clientMutationId = createClientMutationId("hydration");

        try {
            if (isOnline && token) {
                try {
                    const response = await setHydrationGoal(
                        token,
                        goalMlValue,
                        nextHydration.entryDate,
                        clientMutationId
                    );
                    await saveHydrationMirror(userId, response.hydration);
                    setOfflineHydration(response.hydration);
                    cacheHydrationResponse(response);
                    setFeedback("");
                    return;
                } catch (error) {
                    console.warn("Hydration goal sync failed, queuing for retry:", error);
                }
            }

            await createHydrationLog({
                userId,
                entryDate: nextHydration.entryDate,
                action: "goal",
                intakeMl: nextHydration.intakeMl,
                goalMl: nextHydration.goalMl,
                clientMutationId,
            });
            setFeedback(
                isOnline
                    ? "Saved offline. We'll retry syncing soon."
                    : "Saved offline. We'll sync when you're back online."
            );
        } finally {
            setOfflineSaving(false);
        }
    }, [buildOptimisticHydration, cacheHydrationResponse, isOnline, token, userId]);

    useEffect(() => {
        const planGoal = localPlan?.hydrationGoalMl ?? 0;

        if (
            appliedLocalPlanGoalRef.current ||
            !token ||
            planGoal <= 0 ||
            selectedDateKey !== getLocalDateKey() ||
            hydrationQuery.isLoading ||
            hydrationQuery.isError ||
            saving
        ) {
            return;
        }

        if ((hydration?.goalMl ?? 0) > 0) {
            appliedLocalPlanGoalRef.current = true;
            return;
        }

        if (!isOnline && !canUseOffline) {
            return;
        }

        appliedLocalPlanGoalRef.current = true;
        const saveGoal = canUseOffline
            ? savePremiumHydrationGoal(planGoal)
            : setHydrationGoalMutation.mutateAsync(planGoal);

        void saveGoal.catch(() => {
            appliedLocalPlanGoalRef.current = false;
        });
    }, [
        canUseOffline,
        hydration?.goalMl,
        hydrationQuery.isError,
        hydrationQuery.isLoading,
        isOnline,
        localPlan?.hydrationGoalMl,
        savePremiumHydrationGoal,
        saving,
        selectedDateKey,
        setHydrationGoalMutation,
        token,
    ]);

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

        if (!isOnline && !canUseOffline) {
            setFeedback("Offline mode is available with a coin pass.");
            return;
        }

        if (canUseOffline) {
            setFeedback("");
            void savePremiumHydrationAction(action);
            return;
        }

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

        if (!isOnline && !canUseOffline) {
            setFeedback("Offline mode is available with a coin pass.");
            return;
        }

        if (canUseOffline) {
            await savePremiumHydrationGoal(parsedGoal);
            return;
        }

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

    const handleOpenCalendar = () => {
        setVisibleCalendarMonth(parseDateKey(selectedDateKey));
        setIsCalendarVisible(true);
    };

    const handleSelectCalendarDate = (dateKey: string) => {
        setSelectedDateKey(dateKey);
        setVisibleCalendarMonth(parseDateKey(dateKey));
        setIsCalendarVisible(false);
    };

    const handleJumpToToday = () => {
        const todayKey = getLocalDateKey();
        setSelectedDateKey(todayKey);
        setVisibleCalendarMonth(parseDateKey(todayKey));
        setIsCalendarVisible(false);
    };

    const highlightedHydrationDates = useMemo(() => {
        const dates = new Set(hydrationLoggedDatesQuery.data?.dates ?? []);
        if (intakeMl > 0) {
            dates.add(selectedDateKey);
        } else {
            dates.delete(selectedDateKey);
        }

        return Array.from(dates).sort();
    }, [hydrationLoggedDatesQuery.data?.dates, intakeMl, selectedDateKey]);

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
                        <Text style={styles.eyebrow} numberOfLines={1} ellipsizeMode="tail">
                            Water Intake
                        </Text>
                        <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
                            Hydration
                        </Text>
                    </View>

                    <View style={styles.headerActions}>
                        <TouchableOpacity
                            activeOpacity={0.86}
                            accessibilityRole="button"
                            accessibilityLabel="Open hydration calendar"
                            style={styles.datePill}
                            onPress={handleOpenCalendar}
                        >
                            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
                            <Text style={styles.datePillText} numberOfLines={1} ellipsizeMode="tail">
                                {formatDateLabel(selectedDateKey)}
                            </Text>
                            <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
                        </TouchableOpacity>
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
                        <View style={styles.bottleCap}>
                            <View style={styles.bottleCapStripe} />
                        </View>
                        <View style={styles.bottleNeck} />
                        <View style={styles.bottleBody}>
                            <View style={[styles.bottleFill, { height: `${bottleFill}%` }]}>
                                <Animated.View
                                    style={[
                                        styles.bottleWaveBack,
                                        { transform: [{ translateX: waveBackTranslateX }] },
                                    ]}
                                />
                                <Animated.View
                                    style={[
                                        styles.bottleWave,
                                        { transform: [{ translateX: waveTranslateX }] },
                                    ]}
                                />
                                <Animated.View
                                    style={[
                                        styles.bottleBubbleLarge,
                                        {
                                            opacity: bubbleOpacity,
                                            transform: [{ translateY: bubbleTranslateY }],
                                        },
                                    ]}
                                />
                                <Animated.View
                                    style={[
                                        styles.bottleBubbleSmall,
                                        {
                                            opacity: bubbleOpacity,
                                            transform: [{ translateY: bubbleTranslateY }],
                                        },
                                    ]}
                                />
                            </View>
                            <View style={styles.bottleInnerShade} />
                            <View style={styles.bottleShine} />
                            <View style={[styles.bottleTick, styles.bottleTickTop]} />
                            <View style={[styles.bottleTick, styles.bottleTickMiddle]} />
                            <View style={[styles.bottleTick, styles.bottleTickBottom]} />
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
                                numberOfLines={1}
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
                                <Text style={styles.saveGoalText} numberOfLines={1} ellipsizeMode="tail">
                                    Save
                                </Text>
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
            <AppCalendarModal
                visible={isCalendarVisible}
                eyebrow="Hydration history"
                visibleMonth={visibleCalendarMonth}
                selectedDateKey={selectedDateKey}
                highlightedDateKeys={highlightedHydrationDates}
                onClose={() => setIsCalendarVisible(false)}
                onPreviousMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, -1))}
                onNextMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, 1))}
                onToday={handleJumpToToday}
                onSelectDate={handleSelectCalendarDate}
                selectLabel="Open hydration for"
            />
        </SafeAreaView>
    );
}
