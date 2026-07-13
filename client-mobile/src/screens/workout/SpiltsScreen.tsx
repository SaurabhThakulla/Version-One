import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Modal, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import CreateActionCard from "../../components/ui/CreateActionCard";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { useAuthStore } from "../../store/authStore";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { styles } from "../../styling/workout/spiltsScreen";
import { CompletedWorkoutSession, WorkoutSplit } from "../../api/workout";
import {
    useWorkoutCatalogQuery,
    useWorkoutHistoryQuery,
    useWorkoutSplitsQuery,
} from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useCreateWorkoutSplitMutation,
    useDeleteWorkoutSplitMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors } from "../../styling/theme";

const SPLIT_DESCRIPTION_OPTIONS = [
    "Chest",
    "Back",
    "Legs",
    "Pull",
    "Push",
    "Upper",
    "Lower",
    "Custom",
] as const;

const getCompletedAt = (session: CompletedWorkoutSession) =>
    new Date(session.finishedAt ?? session.startedAt);

const getDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const getMonthStart = (date = new Date()) =>
    new Date(date.getFullYear(), date.getMonth(), 1);

const shiftMonth = (date: Date, offset: number) =>
    new Date(date.getFullYear(), date.getMonth() + offset, 1);

const getLatestWorkoutMonth = (sessions: CompletedWorkoutSession[]) => {
    let latestCompletedAt: Date | null = null;

    sessions.forEach((session) => {
        const completedAt = getCompletedAt(session);

        if (Number.isNaN(completedAt.getTime())) {
            return;
        }

        if (!latestCompletedAt || completedAt.getTime() > latestCompletedAt.getTime()) {
            latestCompletedAt = completedAt;
        }
    });

    return latestCompletedAt ? getMonthStart(latestCompletedAt) : null;
};

const getCompletedWorkoutDayCount = (sessions: CompletedWorkoutSession[]) => {
    const completedDays = new Set<string>();

    sessions.forEach((session) => {
        const completedAt = getCompletedAt(session);

        if (!Number.isNaN(completedAt.getTime())) {
            completedDays.add(getDateKey(completedAt));
        }
    });

    return completedDays.size;
};

export default function WorkoutScreen() {
    const navigation = useNavigation<any>();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const splitsQuery = useWorkoutSplitsQuery();
    useWorkoutCatalogQuery(Boolean(token));
    const historyQuery = useWorkoutHistoryQuery(Boolean(token));
    const createSplitMutation = useCreateWorkoutSplitMutation();
    const deleteSplitMutation = useDeleteWorkoutSplitMutation();
    const splits = splitsQuery.data?.splits ?? [];
    const completedSessions = historyQuery.data?.success ? historyQuery.data.sessions : [];
    const latestWorkoutMonth = useMemo(
        () => getLatestWorkoutMonth(completedSessions),
        [completedSessions]
    );
    const completedWorkoutDayCount = useMemo(
        () => getCompletedWorkoutDayCount(completedSessions),
        [completedSessions]
    );
    const completedWorkoutDateKeys = useMemo(() => {
        const dateKeys = new Set<string>();

        completedSessions.forEach((session) => {
            const completedAt = getCompletedAt(session);
            if (!Number.isNaN(completedAt.getTime())) {
                dateKeys.add(getDateKey(completedAt));
            }
        });

        return dateKeys;
    }, [completedSessions]);
    const [visibleWorkoutCalendarMonth, setVisibleWorkoutCalendarMonth] = useState(() => getMonthStart());
    const loading = splitsQuery.isLoading || createSplitMutation.isPending;
    const queryError = splitsQuery.isError ? "Failed to load workouts" : null;
    const [error, setError] = useState<string | null>(null);
    const [calendarVisible, setCalendarVisible] = useState(false);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);
    const [pendingStartSplit, setPendingStartSplit] = useState<WorkoutSplit | null>(null);
    const [splitMenuTarget, setSplitMenuTarget] = useState<WorkoutSplit | null>(null);
    const [mutatingSplitId, setMutatingSplitId] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [activeTab, setActiveTab] = useState<"plans" | "templates" | "breakdown">("plans");
    const [showCreateSplit, setShowCreateSplit] = useState(false);
    const totalExercises = splits.reduce((count, split) => count + split.exercises.length, 0);
    const totalSets = splits.reduce(
        (count, split) => count + split.exercises.reduce((setCount, exercise) => setCount + exercise.sets.length, 0),
        0
    );
    const activeDraftForUser = activeDraft?.userId === userId ? activeDraft : null;
    const hasActiveWorkout = Boolean(activeWorkout.splitId || activeDraftForUser);
    const visibleSplits = useMemo(() => {
        const query = search.trim().toLowerCase();
        return query
            ? splits.filter((split) => `${split.title} ${split.description}`.toLowerCase().includes(query))
            : splits;
    }, [search, splits]);

    useRefreshOnFocus(splitsQuery.refetch, Boolean(token));
    useRefreshOnFocus(historyQuery.refetch, Boolean(token));

    const handleStartEmptyWorkout = async () => {
        if (!token || !userId || splits.length === 0) {
            return;
        }

        const split = splits[0];
        if (!split) {
            return;
        }

        if (hasActiveWorkout) {
            setPendingStartSplit(split);
            return;
        }

        const startedAt = new Date().toISOString();
        setActiveWorkout({ splitId: split.id, splitTitle: split.title, sessionId: null, startedAt });
        await startWorkoutDraft({
            userId,
            splitId: split.id,
            splitTitle: split.title,
            sessionId: null,
            startedAt,
            split,
        });
        navigation.navigate("WorkoutLogScreen", {
            splitId: split.id,
            splitTitle: split.title,
            mode: "active",
        });
    };

    const handleStartRoutine = async (split: WorkoutSplit) => {
        if (!token || !userId) {
            return false;
        }

        const startedAt = new Date().toISOString();
        setActiveWorkout({ splitId: split.id, splitTitle: split.title, sessionId: null, startedAt });
        await startWorkoutDraft({
            userId,
            splitId: split.id,
            splitTitle: split.title,
            sessionId: null,
            startedAt,
            split,
        });
        navigation.navigate("WorkoutLogScreen", {
            splitId: split.id,
            splitTitle: split.title,
            mode: "active",
        });
        return true;
    };

    const openActiveWorkout = () => {
        if (activeDraftForUser) {
            setActiveWorkout({
                splitId: activeDraftForUser.splitId,
                splitTitle: activeDraftForUser.splitTitle,
                sessionId: activeDraftForUser.sessionId,
                startedAt: activeDraftForUser.startedAt,
            });
            navigation.navigate("WorkoutLogScreen", activeDraftForUser.routeParams);
            return;
        }

        if (activeWorkout.splitId) {
            navigation.navigate("WorkoutLogScreen", {
                splitId: activeWorkout.splitId,
                splitTitle: activeWorkout.splitTitle ?? "Workout",
                mode: "active",
            });
        }
    };

    const requestStartRoutine = async (split: WorkoutSplit) => {
        if (hasActiveWorkout) {
            setPendingStartSplit(split);
            return;
        }

        await handleStartRoutine(split);
    };

    const handleDiscardAndStartRoutine = async () => {
        const split = pendingStartSplit;
        if (!split) {
            return;
        }

        if (activeDraftForUser) {
            await clearWorkoutDraft(activeDraftForUser.userId);
        }
        resetActiveWorkout();
        setPendingStartSplit(null);

        await handleStartRoutine(split);
    };

    const handleViewRoutine = (split: WorkoutSplit) => {
        navigation.navigate("WorkoutLogScreen", {
            splitId: split.id,
            splitTitle: split.title,
            mode: "view",
        });
    };

    const handleCreateSplit = async (title: string, description: string) => {
        if (!token) {
            return;
        }

        const splitTitle = title.trim();
        if (!splitTitle) {
            return;
        }

        try {
            const response = await createSplitMutation.mutateAsync({
                title: splitTitle,
                description: description.trim(),
            });

            if (!response.success || (!response.split && !response.splitId)) {
                setError(response.message || "Failed to create split");
                return;
            }

            const createdSplitId = response.split?.id ?? response.splitId;
            const createdSplitTitle = response.split?.title ?? splitTitle;
            if (createdSplitId) {
                requestAnimationFrame(() => {
                    navigation.navigate("WorkoutExerciseSelectScreen", {
                        splitId: createdSplitId,
                        splitTitle: createdSplitTitle,
                    });
                });
            }
        } catch (createError) {
            console.error("Failed to create split:", createError);
            setError("Failed to create split");
        }
    };

    const handleDeleteSplit = async () => {
        if (!token || !pendingDeleteSplit) {
            return;
        }

        const splitToDelete = pendingDeleteSplit;

        try {
            setMutatingSplitId(splitToDelete.id);

            const response = await deleteSplitMutation.mutateAsync(splitToDelete.id);
            if (response.success) {
                if (activeWorkout.splitId === splitToDelete.id) {
                    resetActiveWorkout();
                }
                if (activeDraftForUser?.splitId === splitToDelete.id) {
                    await clearWorkoutDraft(activeDraftForUser.userId);
                }
                setPendingDeleteSplit(null);
            } else {
                setError(response.message || "Failed to delete split");
            }
        } catch (deleteError) {
            console.error("Failed to delete split:", deleteError);
            setError("Failed to delete split");
        } finally {
            setMutatingSplitId(null);
        }
    };

    const handleBackPress = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }

        navigation.navigate("Main", { initialTab: "Home" });
    };

    const openAddExerciseForSplit = (split: WorkoutSplit) => {
        setSplitMenuTarget(null);
        navigation.navigate("WorkoutExerciseSelectScreen", {
            splitId: split.id,
            splitTitle: split.title,
        });
    };

    const requestDeleteSplit = (split: WorkoutSplit) => {
        setSplitMenuTarget(null);
        setPendingDeleteSplit(split);
    };

    const openWorkoutCalendar = () => {
        if (latestWorkoutMonth) {
            setVisibleWorkoutCalendarMonth(latestWorkoutMonth);
        }
        setCalendarVisible(true);
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.sectionHeader}>
                    <View style={styles.headerTitleRow}>
                        <TouchableOpacity style={styles.backButton} onPress={handleBackPress}>
                            <Ionicons name="arrow-back-outline" size={21} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Workouts</Text>
                    </View>
                    <View style={styles.headerActions}>
                        {completedWorkoutDayCount > 0 ? (
                            <TouchableOpacity
                                activeOpacity={0.86}
                                accessibilityRole="button"
                                accessibilityLabel="Open workout calendar"
                                style={styles.headerCalendarButton}
                                onPress={openWorkoutCalendar}
                            >
                                <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                                <Text style={styles.headerCalendarText}>{completedWorkoutDayCount}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>

                <View style={styles.searchBar}>
                    <Ionicons name="search-outline" size={24} color={colors.textTertiary} />
                    <TextInput
                        value={search}
                        onChangeText={setSearch}
                        placeholder="Search workouts..."
                        placeholderTextColor={colors.textMuted}
                        style={styles.searchInput}
                    />
                </View>
                <View style={styles.tabBar}>
                    {(["plans", "templates", "breakdown"] as const).map((tab) => (
                        <TouchableOpacity
                            key={tab}
                            style={[styles.tabButton, activeTab === tab && styles.tabButtonActive]}
                            onPress={() => {
                                if (tab === "breakdown") {
                                    navigation.navigate("WorkoutBreakdownScreen");
                                    return;
                                }
                                setActiveTab(tab);
                            }}
                        >
                            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                                {tab === "plans" ? "My plans" : tab === "templates" ? "Templates" : "Breakdown"}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
                <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.outlineAction} onPress={() => setShowCreateSplit((value) => !value)}>
                        <Text style={styles.outlineActionText}>{showCreateSplit ? "Close" : "New plan"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.outlineAction} onPress={() => setSearch("")}>
                        <Ionicons name="options-outline" size={18} color={colors.text} />
                        <Text style={styles.outlineActionText}>Empty Workout</Text>
                    </TouchableOpacity>
                </View>
                {showCreateSplit && <CreateActionCard
                    title="Add Split"
                    description="Create a workout split (e.g., Push, Pull, Legs)."
                    eyebrow="Workout Split"
                    helperText="Add Push/Pull exercises"
                    accentColor={colors.accent}
                    buttonText="Create Split"
                    submitText="Create"
                    titleLabel="Split Name"
                    titlePlaceholder="Enter split name"
                    descriptionLabel="Split Type"
                    descriptionPlaceholder="Select split type"
                    descriptionOptions={SPLIT_DESCRIPTION_OPTIONS}
                    onCreate={handleCreateSplit}
                    style={styles.createSplitCard}
                />}
                <View style={styles.statsPill}>
                    <View style={styles.statSegment}>
                        <Text style={styles.statSegmentValue}>{splits.length}</Text>
                        <Text style={styles.statSegmentLabel}>Splits</Text>
                    </View>
                    <View style={styles.statSegmentDivider} />
                    <View style={styles.statSegment}>
                        <Text style={styles.statSegmentValue}>{totalExercises}</Text>
                        <Text style={styles.statSegmentLabel}>Exercises</Text>
                    </View>
                    <View style={styles.statSegmentDivider} />
                    <View style={styles.statSegment}>
                        <Text style={styles.statSegmentValue}>{totalSets}</Text>
                        <Text style={styles.statSegmentLabel}>Sets</Text>
                    </View>
                    <View style={styles.statSegmentDivider} />
                    <View style={styles.statSegment}>
                        <Text style={styles.statSegmentValue}>{hasActiveWorkout ? 1 : 0}</Text>
                        <Text style={styles.statSegmentLabel}>Live</Text>
                    </View>
                </View>

                {loading ? (
                    <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
                ) : error || queryError ? (
                    <Text style={styles.errorText}>{error || queryError}</Text>
                ) : splits.length === 0 ? (
                    <View style={styles.emptyStateCard}>
                        <View style={styles.emptyStateIconWrap}>
                            <Ionicons name="barbell-outline" size={28} color={colors.accent} />
                        </View>
                        <Text style={styles.emptyStateTitle}>No splits yet</Text>
                        <Text style={styles.emptyStateCopy}>
                            Create your first split, then start stacking exercises and sets inside it.
                        </Text>
                    </View>
                ) : (
                    <View style={styles.routineList}>
                        {visibleSplits.map((split) => {
                            const exerciseCount = split.exercises.length;
                            const setCount = split.exercises.reduce((count, exercise) => count + exercise.sets.length, 0);
                            const exerciseLabel = exerciseCount === 1 ? "exercise" : "exercises";
                            const setLabel = setCount === 1 ? "set" : "sets";
                            const isTemp = split.id.startsWith("temp-");
                            const isMutating = mutatingSplitId === split.id;

                            return (
                                <View key={split.id} style={styles.routineCardWrap}>
                                    <View style={styles.routineRow}>
                                        <TouchableOpacity
                                            style={styles.routineRowMain}
                                            activeOpacity={0.82}
                                            disabled={isTemp || isMutating}
                                            onPress={() => handleViewRoutine(split)}
                                        >
                                            <View style={styles.rowCopy}>
                                                <Text style={styles.rowTitle} numberOfLines={1}>{split.title}</Text>
                                                <View style={styles.tagRow}>
                                                    {(split.description || "Workout").split(/[,/]/).slice(0, 3).map((tag) => (
                                                        <View key={`${split.id}-${tag}`} style={styles.tagChip}>
                                                            <Text style={styles.tagText}>{tag.trim().toUpperCase()}</Text>
                                                        </View>
                                                    ))}
                                                </View>
                                                <Text style={styles.rowMeta} numberOfLines={1}>
                                                    {exerciseCount} {exerciseLabel}
                                                    <Text style={styles.rowMetaDot}>  ·  </Text>
                                                    {setCount} {setLabel}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>

                                        <View style={styles.rowActions}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                style={[styles.rowPlay, (isTemp || isMutating) && styles.rowPlayDisabled]}
                                                disabled={isTemp || isMutating}
                                                onPress={async () => {
                                                    await requestStartRoutine(split);
                                                }}
                                            >
                                                <Ionicons name="play" size={20} color={colors.onAccent} />
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                activeOpacity={0.82}
                                                onPress={() => setSplitMenuTarget((current) =>
                                                    current?.id === split.id ? null : split
                                                )}
                                                style={styles.rowMore}
                                                disabled={isMutating}
                                            >
                                                <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    {splitMenuTarget?.id === split.id && (
                                        <View style={styles.inlineMenu}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                onPress={() => openAddExerciseForSplit(split)}
                                                style={styles.inlineMenuItem}
                                            >
                                                <Ionicons name="add-circle-outline" size={17} color={colors.accent} />
                                                <Text style={styles.inlineMenuText}>Add Exercises</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                onPress={() => requestDeleteSplit(split)}
                                                style={[styles.inlineMenuItem, styles.inlineMenuDangerItem]}
                                            >
                                                <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                                <Text style={[styles.inlineMenuText, styles.inlineMenuDangerText]}>
                                                    Delete Split
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}
                <AppCalendarModal
                    visible={calendarVisible && completedWorkoutDayCount > 0}
                    eyebrow="Workout history"
                    visibleMonth={visibleWorkoutCalendarMonth}
                    highlightedDateKeys={completedWorkoutDateKeys}
                    onClose={() => setCalendarVisible(false)}
                    onToday={() => setVisibleWorkoutCalendarMonth(getMonthStart())}
                    onPreviousMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, -1))}
                    onNextMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, 1))}
                />
                <Modal
                    visible={!!pendingStartSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingStartSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Workout already active</Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                                Continue "{activeDraftForUser?.splitTitle ?? activeWorkout.splitTitle ?? "your workout"}" or discard it before starting "{pendingStartSplit?.title}"?
                            </Text>
                            <View style={{ gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => {
                                        setPendingStartSplit(null);
                                        openActiveWorkout();
                                    }}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: "center" }}
                                >
                                    <Text style={{ color: colors.onAccent, fontWeight: "700" }}>Continue Workout</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        void handleDiscardAndStartRoutine();
                                    }}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center" }}
                                >
                                    <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Discard & Start</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setPendingStartSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center" }}
                                >
                                    <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
                <Modal
                    visible={!!pendingDeleteSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingDeleteSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Split</Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                                Delete "{pendingDeleteSplit?.title}"?
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingDeleteSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                                >
                                    <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleDeleteSplit}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                                >
                                    <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
