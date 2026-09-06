import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import {
    Animated,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import ShareSheet from "../../components/share/ShareSheet";
import { buildWorkoutSharePayload } from "../../components/share/sharePayloads";
import TopToast from "../../components/TopToast";
import type { CompletedWorkoutSession } from "../../api/workout";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import {
    describeWorkoutSyncStatus,
    useWorkoutSyncStatus,
} from "../../hooks/useWorkoutSyncStatus";
import { getCachedCompletedWorkouts } from "../../db/offlineWorkout";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { createThemedStyles, fonts } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import { useBottomSafeInset } from "../../utils/safeArea";
import {
    calculateStreakStatus,
    findSessionPersonalRecords,
    formatRecordLine,
    getBestSetLine,
} from "../../utils/workoutStats";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "WorkoutCompleteScreen"
>;

export default function WorkoutCompleteScreen() {
    useThemeStore((state) => state.scheme);
    const bottomInset = useBottomSafeInset();
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "WorkoutCompleteScreen">>();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const historyQuery = useWorkoutHistoryQuery();

    const [cachedSessions, setCachedSessions] = useState<CompletedWorkoutSession[]>([]);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const sessionId = route.params?.sessionId ?? null;

    React.useEffect(() => {
        let active = true;

        if (!userId) {
            return;
        }

        void getCachedCompletedWorkouts(userId).then((sessions) => {
            if (active) setCachedSessions(sessions);
        });

        return () => {
            active = false;
        };
    }, [userId]);

    const sessions = useMemo(() => {
        const fromQuery = historyQuery.data?.sessions ?? [];
        if (fromQuery.length > 0) {
            return fromQuery;
        }
        return cachedSessions;
    }, [cachedSessions, historyQuery.data?.sessions]);

    const session = useMemo(
        () => sessions.find((item) => item.id === sessionId) ?? sessions[0] ?? null,
        [sessionId, sessions]
    );

    const streak = useMemo(
        () => calculateStreakStatus(sessions).streak,
        [sessions]
    );

    const syncStatus = useWorkoutSyncStatus(session?.id);
    const syncCopy = useMemo(
        () => describeWorkoutSyncStatus(syncStatus),
        [syncStatus]
    );

    const records = useMemo(
        () => (session ? findSessionPersonalRecords(session, sessions) : []),
        [session, sessions]
    );

    const sharePayload = useMemo(() => {
        if (!session) return null;

        return buildWorkoutSharePayload({
            session,
            streakDays: streak > 0 ? streak : null,
            recordLine: records[0]
                ? formatRecordLine(records[0])
                : getBestSetLine(session),
        });
    }, [records, session, streak]);

    const goToBreakdown = useCallback(() => {
        navigation.replace("WorkoutBreakdownScreen", {
            completedSessionId: session?.id,
        });
    }, [navigation, session?.id]);

    const goHome = useCallback(() => {
        navigation.replace("Main", { initialTab: "Workout" });
    }, [navigation]);

    const completedAt = session
        ? new Date(session.finishedAt ?? session.startedAt)
        : new Date();

    const formattedDate = completedAt.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const statCards = useMemo(() => {
        const cards: Array<{
            id: string;
            icon: keyof typeof Ionicons.glyphMap;
            label: string;
            value: string;
            unit?: string;
        }> = [];

        cards.push({
            id: "duration",
            icon: "time-outline",
            label: "DURATION",
            value: `${session?.durationMinutes ?? 0}`,
            unit: "min",
        });

        const exercisesCount = session?.snapshot?.exercises?.length ?? 0;
        cards.push({
            id: "exercises",
            icon: "fitness-outline",
            label: "EXERCISES",
            value: `${exercisesCount}`,
        });

        if ((session?.totalVolume ?? 0) > 0) {
            const vol = session!.totalVolume;
            cards.push({
                id: "volume",
                icon: "barbell-outline",
                label: "VOLUME",
                value: vol >= 1000 ? `${(vol / 1000).toFixed(1)}k` : `${Math.round(vol)}`,
                unit: "kg",
            });
        }

        const totalSets = session?.snapshot?.totalSets ?? 0;
        if (totalSets > 0) {
            cards.push({
                id: "sets",
                icon: "layers-outline",
                label: "SETS",
                value: `${totalSets}`,
            });
        }

        if ((session?.caloriesBurned ?? 0) > 0) {
            cards.push({
                id: "calories",
                icon: "flame-outline",
                label: "CALORIES",
                value: `${Math.round(session!.caloriesBurned)}`,
                unit: "kcal",
            });
        }

        return cards;
    }, [session]);

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <TopToast message={toast} onHide={() => setToast(null)} />

            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ── Celebration Header (No Logo) ── */}
                <View style={styles.header}>
                    <View style={styles.celebrationBadge}>
                        <Ionicons name="checkmark-sharp" size={32} color="#007AFF" />
                    </View>
                    <Text style={styles.kicker}>SESSION SEALED</Text>
                    <Text style={styles.message}>You showed up. You put in the work.</Text>
                    <Text style={styles.title}>
                        {session?.snapshot?.title ?? "Workout Complete"}
                    </Text>
                    <Text style={styles.subtitle}>{formattedDate}</Text>
                </View>

                {/* ── Core Stat Cards Grid ── */}
                <View style={styles.statGrid}>
                    {statCards.map((stat) => (
                        <View key={stat.id} style={styles.statCard}>
                            <View style={styles.statCardTop}>
                                <View style={styles.statIconWrap}>
                                    <Ionicons name={stat.icon} size={15} color="#007AFF" />
                                </View>
                                <Text style={styles.statLabel}>{stat.label}</Text>
                            </View>
                            <View style={styles.statValueRow}>
                                <Text style={styles.statValue}>{stat.value}</Text>
                                {stat.unit ? (
                                    <Text style={styles.statUnit}>{stat.unit}</Text>
                                ) : null}
                            </View>
                        </View>
                    ))}
                </View>

                {/* ── Highlights: Sync, PRs, Streak ── */}
                <View style={styles.highlightsList}>
                    {/* Sync status */}
                    <View style={styles.highlightCard}>
                        <View style={[styles.highlightIconWrap, styles.syncIconWrap]}>
                            <Ionicons
                                name={syncCopy.icon}
                                size={18}
                                color={syncCopy.tone === "success" ? "#34C759" : "#007AFF"}
                            />
                        </View>
                        <View style={styles.highlightCopy}>
                            <Text style={styles.highlightKicker}>WORKOUT SAVED</Text>
                            <Text style={styles.highlightTitle}>{syncCopy.title}</Text>
                            <Text style={styles.highlightSubtitle}>{syncCopy.subtitle}</Text>
                        </View>
                    </View>

                    {/* PRs */}
                    {records.slice(0, 3).map((record, index) => (
                        <View key={`record-${index}`} style={[styles.highlightCard, styles.prCard]}>
                            <View style={[styles.highlightIconWrap, styles.prIconWrap]}>
                                <Ionicons name="trophy" size={18} color="#FF9500" />
                            </View>
                            <View style={styles.highlightCopy}>
                                <Text style={styles.prKicker}>
                                    {record.previousBest === null ? "FIRST TIME LOGGED" : "NEW PERSONAL RECORD"}
                                </Text>
                                <Text style={styles.highlightTitle}>
                                    {formatRecordLine(record)}
                                </Text>
                                <Text style={styles.highlightSubtitle}>
                                    {record.previousBest === null
                                        ? "Your first recorded set of this lift."
                                        : `Up from ${record.previousBest} kg.`}
                                </Text>
                            </View>
                        </View>
                    ))}

                    {/* Streak */}
                    {streak > 0 && (
                        <View style={[styles.highlightCard, styles.streakCard]}>
                            <View style={[styles.highlightIconWrap, styles.streakIconWrap]}>
                                <Ionicons name="flame" size={18} color="#FF6B00" />
                            </View>
                            <View style={styles.highlightCopy}>
                                <Text style={styles.streakKicker}>WORKOUT STREAK</Text>
                                <Text style={styles.highlightTitle}>
                                    {`${streak} day${streak === 1 ? "" : "s"} running`}
                                </Text>
                                <Text style={styles.highlightSubtitle}>
                                    Rest days inside the window keep it alive.
                                </Text>
                            </View>
                        </View>
                    )}
                </View>
            </SmoothScrollView>

            {/* ── Docked Bottom Actions ── */}
            <View style={[styles.bottomDock, { paddingBottom: Math.max(bottomInset, 16) }]}>
                <View style={styles.secondaryActionsRow}>
                    <TouchableOpacity
                        style={styles.secondaryActionBtn}
                        onPress={() => setIsShareOpen(true)}
                        disabled={!sharePayload}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="share-social-outline" size={18} color="#007AFF" />
                        <Text style={styles.secondaryActionText}>Share</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.secondaryActionBtn}
                        onPress={goToBreakdown}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="stats-chart-outline" size={18} color="#007AFF" />
                        <Text style={styles.secondaryActionText}>View breakdown</Text>
                    </TouchableOpacity>
                </View>

                <TouchableOpacity
                    style={styles.primaryDoneBtn}
                    onPress={goHome}
                    activeOpacity={0.85}
                >
                    <Text style={styles.primaryDoneText}>Done</Text>
                </TouchableOpacity>
            </View>

            <ShareSheet
                visible={isShareOpen}
                onClose={() => setIsShareOpen(false)}
                payload={sharePayload}
                onShared={() => setToast("Shared from Aurax")}
                onSaved={(medium) =>
                    setToast(
                        medium === "gif"
                            ? "GIF saved to your photos"
                            : "Image saved to your photos"
                    )
                }
                onError={setToast}
            />
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 28,
    },
    header: {
        alignItems: "center",
        marginBottom: 24,
    },
    celebrationBadge: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: "rgba(0, 122, 255, 0.12)",
        borderWidth: 1.5,
        borderColor: "rgba(0, 122, 255, 0.28)",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
    },
    kicker: {
        color: "#007AFF",
        fontFamily: fonts.heading,
        fontSize: 14,
        fontWeight: "800",
        letterSpacing: 2.2,
        textAlign: "center",
        marginBottom: 6,
    },
    message: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 20,
        textAlign: "center",
        marginBottom: 14,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 26,
        fontWeight: "800",
        textAlign: "center",
        marginBottom: 4,
    },
    subtitle: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        textAlign: "center",
    },
    statGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
        marginBottom: 16,
    },
    statCard: {
        flexBasis: "48%",
        flexGrow: 1,
        backgroundColor: colors.card,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 14,
        paddingHorizontal: 16,
        justifyContent: "space-between",
    },
    statCardTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 10,
    },
    statIconWrap: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: "rgba(0, 122, 255, 0.12)",
        alignItems: "center",
        justifyContent: "center",
    },
    statLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 0.8,
    },
    statValueRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 4,
    },
    statValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 24,
        fontWeight: "800",
    },
    statUnit: {
        color: colors.textMuted,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        fontWeight: "600",
    },
    highlightsList: {
        gap: 10,
        marginBottom: 16,
    },
    highlightCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    prCard: {
        borderColor: "rgba(255, 149, 0, 0.28)",
        backgroundColor: "rgba(255, 149, 0, 0.07)",
    },
    streakCard: {
        borderColor: "rgba(255, 107, 0, 0.28)",
        backgroundColor: "rgba(255, 107, 0, 0.07)",
    },
    highlightIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
    },
    syncIconWrap: {
        backgroundColor: colors.elevated,
    },
    prIconWrap: {
        backgroundColor: "rgba(255, 149, 0, 0.15)",
    },
    streakIconWrap: {
        backgroundColor: "rgba(255, 107, 0, 0.15)",
    },
    highlightCopy: {
        flex: 1,
    },
    highlightKicker: {
        color: "#007AFF",
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
        letterSpacing: 1,
        marginBottom: 2,
    },
    prKicker: {
        color: "#FF9500",
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
        letterSpacing: 1,
        marginBottom: 2,
    },
    streakKicker: {
        color: "#FF6B00",
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
        letterSpacing: 1,
        marginBottom: 2,
    },
    highlightTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
    },
    highlightSubtitle: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        marginTop: 2,
    },
    bottomDock: {
        paddingHorizontal: 16,
        paddingTop: 12,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        gap: 10,
    },
    secondaryActionsRow: {
        flexDirection: "row",
        gap: 10,
    },
    secondaryActionBtn: {
        flex: 1,
        height: 46,
        borderRadius: 23,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    secondaryActionText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "600",
    },
    primaryDoneBtn: {
        height: 52,
        borderRadius: 26,
        backgroundColor: "#007AFF",
        alignItems: "center",
        justifyContent: "center",
    },
    primaryDoneText: {
        color: "#FFFFFF",
        fontFamily: fonts.button,
        fontSize: 16,
        fontWeight: "700",
    },
}));
