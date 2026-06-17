import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    Easing,
    Modal,
    Pressable,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    Switch,
    RefreshControl,
} from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { styles } from "../../styling/Page/profileStyles";
import TopToast from "../../components/TopToast";
import PremiumVerificationTick from "../../components/ui/PremiumVerificationTick";
import WeeklyActivityBars from "../../components/profile/WeeklyActivityBars";
import ProfilePostsList, {
    ProfilePostListItem,
} from "../../components/profile/ProfilePostsList";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { createLevelStyles, normalizeLevel } from "../../styling/users_pugs/banner";
import { Profile } from "../../api/profile";
import { WorkoutCatalogExercise, WorkoutSplit } from "../../api/workout";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useWorkoutCatalogQuery, useWorkoutSplitsQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
    useUpdatePrivacyMutation,
} from "../../hooks/mutations/useProfileMutation";
import { queryClient } from "../../lib/queryClient";
import { colors } from "../../styling/theme";
import type { MainTabKey } from "../../types/types";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    sendAuraReminderTestNotification,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "../../services/notifications/auraReminderNotification";

type ProfileMetric = {
    label: string;
    value: number;
};

type DetailTimeframe = "Last week" | "Last month" | "Last 3 months" | "Last year";

type DetailChartCardProps = {
    title: string;
    subtitle: string;
    tint: string;
    fill: string;
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
    isExpanded: boolean;
    onToggleExpanded: () => void;
    isFreemium?: boolean;
    onUpgradePress?: () => void;
    showOnlyExpandedMetricsWhenExpanded?: boolean;
};

type ProfileScreenProps = {
    onTabPress?: (tab: MainTabKey) => void;
};

const DETAIL_TIMEFRAMES: DetailTimeframe[] = [
    "Last week",
    "Last month",
    "Last 3 months",
    "Last year",
];

const FREE_DETAIL_TIMEFRAME: DetailTimeframe = "Last week";
const PAID_DETAIL_TIMEFRAME: DetailTimeframe = "Last month";

const PARENT_MUSCLE_LABELS = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"];
const CHILD_MUSCLE_LABELS = [
    "Chest",
    "Lats",
    "Traps",
    "Lower Back",
    "Quads",
    "Hamstrings",
    "Glutes",
    "Calves",
    "Front Delts",
    "Side Delts",
    "Biceps",
    "Triceps",
    "Forearms",
    "Abs",
];
const PARENT_MUSCLE_LABEL_BY_SLUG: Record<string, string> = {
    chest: "Chest",
    back: "Back",
    legs: "Legs",
    shoulders: "Shoulders",
    arms: "Arms",
    core: "Core",
};
const CHILD_PARENT_BY_LABEL: Record<string, string> = {
    Chest: "Chest",
    Lats: "Back",
    Traps: "Back",
    "Lower Back": "Back",
    Quads: "Legs",
    Hamstrings: "Legs",
    Glutes: "Legs",
    Calves: "Legs",
    "Front Delts": "Shoulders",
    "Side Delts": "Shoulders",
    Biceps: "Arms",
    Triceps: "Arms",
    Forearms: "Arms",
    Abs: "Core",
};

const DIET_METRICS: ProfileMetric[] = [
    { label: "Protein", value: 74 },
    { label: "Carbs", value: 81 },
    { label: "Fats", value: 66 },
    { label: "Fiber", value: 69 },
    { label: "Vitamins", value: 78 },
    { label: "Minerals", value: 73 },
];

const MICRONUTRIENT_METRICS: ProfileMetric[] = [
    { label: "Vitamin C", value: 86 },
    { label: "Vitamin D", value: 62 },
    { label: "Calcium", value: 76 },
    { label: "Iron", value: 68 },
    { label: "Magnesium", value: 72 },
    { label: "Potassium", value: 79 },
];

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

function addMetricValue(counts: Map<string, number>, label: string | null | undefined, value: number) {
    const normalized = label?.trim();
    if (!normalized) {
        return;
    }

    counts.set(normalized, (counts.get(normalized) ?? 0) + value);
}

function buildExerciseDetailMetrics(
    splits: WorkoutSplit[],
    catalogExercises: WorkoutCatalogExercise[]
) {
    const parentCounts = new Map<string, number>();
    const childCounts = new Map<string, number>();
    const catalogById = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]));
    let totalWeight = 0;

    splits.forEach((split) => {
        split.exercises.forEach((exercise) => {
            const catalogExercise = exercise.exerciseCatalogId
                ? catalogById.get(exercise.exerciseCatalogId)
                : null;

            if (catalogExercise?.targets.length) {
                catalogExercise.targets.forEach((target) => {
                    const weight = target.percentage / 100;
                    const muscle = target.muscleGroup;
                    const parentLabel = muscle.parentSlug
                        ? PARENT_MUSCLE_LABEL_BY_SLUG[muscle.parentSlug]
                        : PARENT_MUSCLE_LABEL_BY_SLUG[muscle.slug];

                    addMetricValue(parentCounts, parentLabel, weight);
                    if (muscle.parentSlug) {
                        addMetricValue(childCounts, muscle.name, weight);
                    }
                    totalWeight += weight;
                });
                return;
            }

            const targetLabel = exercise.targetMuscle?.trim();
            if (!targetLabel) {
                return;
            }

            if (PARENT_MUSCLE_LABELS.includes(targetLabel)) {
                addMetricValue(parentCounts, targetLabel, 1);
            } else {
                addMetricValue(childCounts, targetLabel, 1);
                addMetricValue(parentCounts, CHILD_PARENT_BY_LABEL[targetLabel], 1);
            }
            totalWeight += 1;
        });
    });

    const safeTotal = Math.max(totalWeight, 1);
    const toMetric = (label: string): ProfileMetric => ({
        label,
        value: Math.round(((parentCounts.get(label) ?? childCounts.get(label) ?? 0) / safeTotal) * 100),
    });

    const knownLabels = new Set([...PARENT_MUSCLE_LABELS, ...CHILD_MUSCLE_LABELS]);
    const dynamicLabels = Array.from(childCounts.keys())
        .filter((label) => !knownLabels.has(label))
        .sort((left, right) => (childCounts.get(right) ?? 0) - (childCounts.get(left) ?? 0));

    return {
        metrics: PARENT_MUSCLE_LABELS.map(toMetric),
        expandedMetrics: [...CHILD_MUSCLE_LABELS, ...dynamicLabels].map(toMetric),
    };
}

function getChartPoint(index: number, total: number, radius: number, center: number) {
    const angle = -2 * Math.PI / 3 + (index * 2 * Math.PI) / total;

    return {
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
    };
}

function DetailChartCard({
    title,
    subtitle,
    tint,
    fill,
    metrics,
    expandedMetrics,
    isExpanded,
    onToggleExpanded,
    isFreemium = false,
    onUpgradePress,
    showOnlyExpandedMetricsWhenExpanded = false,
}: DetailChartCardProps) {
    const size = 300;
    const center = size / 2;
    const radius = 92;
    const labelRadius = 122;
    const visibleTileMetrics = isExpanded
        ? showOnlyExpandedMetricsWhenExpanded
            ? expandedMetrics
            : [...metrics, ...expandedMetrics]
        : metrics;
    const graphMetrics = visibleTileMetrics;
    const total = graphMetrics.length;
    const shapePoints = graphMetrics
        .map((metric, index) => {
            const point = getChartPoint(index, total, radius * (clampPercent(metric.value) / 100), center);
            return `${point.x},${point.y}`;
        })
        .join(" ");
    const [selectedTimeframe, setSelectedTimeframe] =
        useState<DetailTimeframe>(() => isFreemium ? FREE_DETAIL_TIMEFRAME : PAID_DETAIL_TIMEFRAME);
    const [isTimeframePickerOpen, setIsTimeframePickerOpen] = useState(false);

    useEffect(() => {
        if (isFreemium && selectedTimeframe !== FREE_DETAIL_TIMEFRAME) {
            setSelectedTimeframe(FREE_DETAIL_TIMEFRAME);
        }
    }, [isFreemium, selectedTimeframe]);

    return (
        <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
                <View>
                    <Text style={styles.detailTitle}>{title}</Text>
                    <Text style={styles.detailSubtitle}>{subtitle}</Text>
                </View>
                <View style={[styles.detailBadge, { borderColor: tint }]}>
                    <Text style={[styles.detailBadgeText, { color: tint }]}>Live</Text>
                </View>
            </View>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: isTimeframePickerOpen }}
                activeOpacity={0.84}
                style={styles.detailDateSelector}
                onPress={() => setIsTimeframePickerOpen(true)}
            >
                <Ionicons name="time-outline" size={17} color={colors.text} />
                <Text style={styles.detailDateSelectorText}>
                    {selectedTimeframe}
                </Text>
                <Ionicons
                    name="chevron-down"
                    size={18}
                    color={colors.text}
                />
            </TouchableOpacity>

            <View style={styles.detailChartWrap}>
                <Svg width={size} height={size}>
                    {[0.17, 0.33, 0.5, 0.67, 0.83, 1].map((scale) => {
                        const points = graphMetrics
                            .map((_, index) => {
                                const point = getChartPoint(index, total, radius * scale, center);
                                return `${point.x},${point.y}`;
                            })
                            .join(" ");

                        return (
                            <Polygon
                                key={scale}
                                points={points}
                                fill="transparent"
                                stroke={colors.borderSoft}
                                strokeWidth={1}
                            />
                        );
                    })}
                    {graphMetrics.map((metric, index) => {
                        const edge = getChartPoint(index, total, radius, center);
                        const label = getChartPoint(index, total, labelRadius, center);
                        const anchor = label.x < center - 56
                            ? "start"
                            : label.x > center + 56
                                ? "end"
                                : "middle";

                        return (
                            <React.Fragment key={metric.label}>
                                <Line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke={colors.borderSoft} strokeWidth={1} />
                                <SvgText
                                    x={label.x}
                                    y={label.y + 4}
                                    fill={colors.text}
                                    fontSize={isExpanded ? "9" : "12"}
                                    fontWeight="500"
                                    textAnchor={anchor}
                                >
                                    {metric.label}
                                </SvgText>
                            </React.Fragment>
                        );
                    })}
                    <Polygon points={shapePoints} fill={fill} stroke={tint} strokeWidth={2} />
                    <Circle cx={center} cy={center} r={4} fill={tint} />
                </Svg>
            </View>

            <View style={styles.metricGrid}>
                {visibleTileMetrics.map((metric) => (
                    <View key={metric.label} style={styles.metricPill}>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        <Text style={[styles.metricValue, { color: tint }]}>{clampPercent(metric.value)}%</Text>
                    </View>
                ))}
            </View>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: !isFreemium && isExpanded }}
                accessibilityLabel={isFreemium ? "More details, Premium only" : "More details"}
                accessibilityHint={isFreemium ? "Opens the Shop screen to view premium pass options." : undefined}
                activeOpacity={0.82}
                style={styles.moreDetailsButton}
                onPress={() => {
                    if (isFreemium) {
                        onUpgradePress?.();
                        return;
                    }

                    onToggleExpanded();
                }}
            >
                <Text style={styles.moreDetailsButtonText}>
                    {!isFreemium && isExpanded ? "Show less" : "More details"}
                </Text>
                {isFreemium ? (
                    <View style={styles.moreDetailsPremiumPill}>
                        <Ionicons
                            name="lock-closed-outline"
                            size={10}
                            color={colors.accent}
                        />
                        <Text style={styles.moreDetailsPremiumPillText}>
                            Premium
                        </Text>
                    </View>
                ) : (
                    <Ionicons
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={tint}
                    />
                )}
            </TouchableOpacity>

            <Modal
                visible={isTimeframePickerOpen}
                transparent
                animationType="slide"
                onRequestClose={() => setIsTimeframePickerOpen(false)}
            >
                <View style={styles.timeframeModalRoot}>
                    <Pressable
                        style={styles.timeframeBackdrop}
                        onPress={() => setIsTimeframePickerOpen(false)}
                    />
                    <View style={styles.timeframeSheet}>
                        <View style={styles.timeframeHandle} />
                        <Text style={styles.timeframeSheetTitle}>Select timeframe</Text>
                        {DETAIL_TIMEFRAMES.map((timeframe) => {
                            const isSelected = timeframe === selectedTimeframe;
                            const isPremiumOnly = isFreemium && timeframe !== FREE_DETAIL_TIMEFRAME;

                            return (
                                <TouchableOpacity
                                    key={timeframe}
                                    accessibilityRole="button"
                                    accessibilityLabel={isPremiumOnly ? `${timeframe}, Premium only` : timeframe}
                                    accessibilityHint={isPremiumOnly ? "Opens the Shop screen to view premium pass options." : undefined}
                                    activeOpacity={0.82}
                                    style={[
                                        styles.timeframeOption,
                                        isSelected && styles.timeframeOptionSelected,
                                        isPremiumOnly && styles.premiumTimeframeOptionLocked,
                                    ]}
                                    onPress={() => {
                                        if (isPremiumOnly) {
                                            setIsTimeframePickerOpen(false);
                                            onUpgradePress?.();
                                            return;
                                        }

                                        setSelectedTimeframe(timeframe);
                                        setIsTimeframePickerOpen(false);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.timeframeOptionText,
                                            isSelected && styles.timeframeOptionTextSelected,
                                        ]}
                                    >
                                        {timeframe}
                                    </Text>
                                    <View style={styles.premiumTimeframeOptionRight}>
                                        {isPremiumOnly ? (
                                            <View style={styles.premiumTimeframePill}>
                                                <Ionicons
                                                    name="lock-closed-outline"
                                                    size={10}
                                                    color={colors.accent}
                                                />
                                                <Text style={styles.premiumTimeframePillText}>
                                                    Premium
                                                </Text>
                                            </View>
                                        ) : null}
                                        {isSelected ? (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={20}
                                                color={colors.accent}
                                            />
                                        ) : null}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

export default function ProfileScreen({ onTabPress }: ProfileScreenProps) {
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);
    const clearToken = useAuthStore((state) => state.clearToken);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const profileQuery = useProfileQuery();
    const workoutSplitsQuery = useWorkoutSplitsQuery();
    const workoutCatalogQuery = useWorkoutCatalogQuery(Boolean(isHydrated && token));
    const editPostMutation = useEditProfilePostMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const profile = profileQuery.data?.profile ?? null;
    const loading = profileQuery.isLoading;
    const savingPost = editPostMutation.isPending;
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [editingPost, setEditingPost] = useState<Profile["posts"][number] | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
    const [postPendingDelete, setPostPendingDelete] = useState<Profile["posts"][number] | null>(null);
    const [isSettingsVisible, setIsSettingsVisible] = useState(false);
    const [isSettingsClosing, setIsSettingsClosing] = useState(false);
    const [isLogoutConfirmationVisible, setIsLogoutConfirmationVisible] = useState(false);
    const [isAuraReminderEnabled, setIsAuraReminderEnabled] = useState(false);
    const [isAuraReminderLoading, setIsAuraReminderLoading] = useState(true);
    const [isAuraReminderUpdating, setIsAuraReminderUpdating] = useState(false);
    const [isPrivateAccount, setIsPrivateAccount] = useState(false);
    const [isExerciseDetailsExpanded, setIsExerciseDetailsExpanded] = useState(false);
    const [isDietDetailsExpanded, setIsDietDetailsExpanded] = useState(false);
    const settingsBackdropOpacity = useRef(new Animated.Value(0)).current;
    const settingsTranslateY = useRef(new Animated.Value(260)).current;
    const [refreshing, setRefreshing] = useState(false);
    useRefreshOnFocus(profileQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutSplitsQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutCatalogQuery.refetch, Boolean(isHydrated && token));

    const handleRefresh = useCallback(async () => {
        if (refreshing || !token) return;

        try {
            setRefreshing(true);
            await profileQuery.refetch();
        } finally {
            setRefreshing(false);
        }
    }, [profileQuery, refreshing, token]);

    useEffect(() => {
        if (typeof profile?.isPrivate === "boolean") {
            setIsPrivateAccount(profile.isPrivate);
        }
    }, [profile?.isPrivate]);

    useEffect(() => {
        if (!isSettingsVisible) {
            return;
        }

        let isMounted = true;

        const loadAuraReminderStatus = async () => {
            setIsAuraReminderLoading(true);
            const isEnabled = await getAuraReminderStatus();

            if (isMounted) {
                setIsAuraReminderEnabled(isEnabled);
                setIsAuraReminderLoading(false);
            }
        };

        void loadAuraReminderStatus();

        return () => {
            isMounted = false;
        };
    }, [isSettingsVisible]);

    useEffect(() => {
        if (!isSettingsVisible) {
            setIsSettingsClosing(false);
            return;
        }

        setIsSettingsClosing(false);
        settingsBackdropOpacity.setValue(0);
        settingsTranslateY.setValue(260);

        Animated.parallel([
            Animated.timing(settingsBackdropOpacity, {
                toValue: 1,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(settingsTranslateY, {
                toValue: 0,
                duration: 260,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [isSettingsVisible, settingsBackdropOpacity, settingsTranslateY]);

    const closeSettings = (afterClose?: () => void) => {
        if (isSettingsClosing) return;

        setIsSettingsClosing(true);

        Animated.parallel([
            Animated.timing(settingsBackdropOpacity, {
                toValue: 0,
                duration: 170,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(settingsTranslateY, {
                toValue: 260,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start(() => {
            setIsSettingsVisible(false);
            afterClose?.();
        });
    };

    const handleEditProfile = () => {
        closeSettings(() => setToastMsg("Edit profile is coming soon."));
    };

    const handleThemeToggle = (useDarkTheme: boolean) => {
        void setColorScheme(useDarkTheme ? "dark" : "light");
    };

    const handleRequestLogout = () => {
        closeSettings(() => setIsLogoutConfirmationVisible(true));
    };

    const handleAuraReminderToggle = async (shouldEnable: boolean) => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            if (shouldEnable) {
                const hasPermission = await requestNotificationPermission();

                if (!hasPermission) {
                    setIsAuraReminderEnabled(false);
                    setToastMsg("Allow notifications to enable AURA reminders.");
                    return;
                }

                await createNotificationChannel();
                await startAuraReminderNotification();
                setIsAuraReminderEnabled(true);
                setToastMsg("AURA reminders enabled.");
                return;
            }

            await stopAuraReminderNotification();
            setIsAuraReminderEnabled(false);
            setToastMsg("AURA reminders disabled.");
        } catch {
            const currentStatus = await getAuraReminderStatus();
            setIsAuraReminderEnabled(currentStatus);
            setToastMsg("Could not update AURA reminders. Please try again.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handleAuraReminderTest = async () => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            await sendAuraReminderTestNotification();
            setToastMsg("Test notification sent. Check your notification tray.");
        } catch {
            setToastMsg("Test failed. Check notification permission in settings.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handlePrivacyToggle = async (shouldBePrivate: boolean) => {
        if (updatePrivacyMutation.isPending) return;

        setIsPrivateAccount(shouldBePrivate);

        try {
            const response = await updatePrivacyMutation.mutateAsync(shouldBePrivate);
            setIsPrivateAccount(response.isPrivate);
            setToastMsg(response.message);
        } catch {
            setIsPrivateAccount(!shouldBePrivate);
            setToastMsg("Could not update privacy. Please try again.");
        }
    };

    const handleConfirmLogout = async () => {
        queryClient.clear();
        await clearToken();
    };

    const openEditPost = (post: Profile["posts"][number]) => {
        setEditingPost(post);
        setEditTitle(post.title);
        setEditDescription(post.description);
    };

    const closeEditPost = () => {
        if (savingPost) return;

        setEditingPost(null);
        setEditTitle("");
        setEditDescription("");
    };

    const handleSavePost = async () => {
        if (!token || !editingPost) return;

        const nextTitle = editTitle.trim();
        const nextDescription = editDescription.trim();

        if (!nextTitle || !nextDescription) {
            setToastMsg("Post title and description are required");
            return;
        }

        try {
            const response = await editPostMutation.mutateAsync({
                postId: editingPost.id,
                data: {
                    title: nextTitle,
                    description: nextDescription,
                },
            });

            if (!response.success) {
                setToastMsg(response.message || "Failed to edit post");
                return;
            }

            setToastMsg("Post updated");
            setEditingPost(null);
            setEditTitle("");
            setEditDescription("");
        } catch (error) {
            console.error("Failed to edit post:", error);
            setToastMsg(error instanceof Error ? error.message : "Failed to edit post");
        }
    };

    const openDeletePost = (post: Profile["posts"][number]) => {
        setPostPendingDelete(post);
    };

    const closeDeletePost = () => {
        if (deletingPostId) return;

        setPostPendingDelete(null);
    };

    const handleDeletePost = async () => {
        if (!postPendingDelete) return;

        const postId = postPendingDelete.id;
        if (!token || deletingPostId) return;

        try {
            setDeletingPostId(postId);
            const response = await deletePostMutation.mutateAsync(postId);

            if (!response.success) {
                setToastMsg(response.message || "Failed to delete post");
                return;
            }

            setPostPendingDelete(null);
            setToastMsg("Post deleted");
        } catch (error) {
            console.error("Failed to delete post:", error);
            setToastMsg(error instanceof Error ? error.message : "Failed to delete post");
        } finally {
            setDeletingPostId(null);
        }
    };

    if (loading) {
        return (
            <SafeAreaView
                style={[styles.container, { alignItems: "center", justifyContent: "center" }]}
                edges={["left", "right"]}
            >
                <ActivityIndicator color={colors.accent} />
            </SafeAreaView>
        );
    }

    if (profileQuery.isError && !profile) {
        return (
            <SafeAreaView
                style={[styles.container, { alignItems: "center", justifyContent: "center", padding: 20 }]}
                edges={["left", "right"]}
            >
                <Text style={{ color: colors.danger, textAlign: "center" }}>
                    Could not load profile right now.
                </Text>
            </SafeAreaView>
        );
    }

    const userLevel = normalizeLevel(profile?.level || 1);
    const levelStyles = createLevelStyles(userLevel);
    const profileName = profile?.username || "User";
    const avatarInitials = profileName.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "U";

    // Build weekly chart — fill missing days with 0
    const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const activityMap: Record<string, number> = {};
    profile?.weeklyActivity.forEach(d => { activityMap[d.day] = Number(d.count); });
    const values = DAYS.map(d => activityMap[d] ?? 0);
    const max = Math.max(...values, 1);
    const weeklyTotal = values.reduce((sum, value) => sum + value, 0);
    const currentStreakDays = profile?.currentStreak ?? 0;
    const weeklyStreak = Math.floor(currentStreakDays / 7);
    const recoveryScore = Math.min(98, Math.max(42, 72 + Math.min(weeklyTotal, 10) * 2 - Math.min(currentStreakDays, 14)));
    const isFreemiumUser = profile?.role === "freemium";
    const exerciseDetail = buildExerciseDetailMetrics(
        workoutSplitsQuery.data?.splits ?? [],
        workoutCatalogQuery.data?.exercises ?? []
    );

    const handleUpgradePress = () => {
        if (onTabPress) {
            onTabPress("Shop");
            return;
        }

        setToastMsg("Upgrade to premium to unlock longer profile detail history.");
    };

    const xpPercent = profile ? (profile.xp / profile.xpForNextLevel) * 100 : 0;

    const myPostItems: ProfilePostListItem[] = (profile?.posts ?? []).map((post) => {
        const hoursAgo = Math.floor((Date.now() - new Date(post.createdAt).getTime()) / 36e5);
        const timeLabel = hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
        const isEdited = new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 1000;

        return {
            id: post.id,
            title: post.title,
            description: post.description,
            votes: post.votes,
            showMeta: true,
            isEdited,
            timeLabel,
            actions: (
                <>
                    <TouchableOpacity
                        style={styles.postActionButton}
                        onPress={() => openEditPost(post)}
                    >
                        <Text style={styles.postActionText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.postActionButton, styles.deletePostButton]}
                        onPress={() => openDeletePost(post)}
                        disabled={deletingPostId === post.id}
                    >
                        <Text style={[styles.postActionText, styles.deletePostText]}>
                            {deletingPostId === post.id ? "Deleting" : "Delete"}
                        </Text>
                    </TouchableOpacity>
                </>
            ),
        };
    });

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <TopToast
                message={isLogoutConfirmationVisible
                    ? "Are you sure you want to logout?"
                    : toastMsg}
                onHide={() => {
                    setIsLogoutConfirmationVisible(false);
                    setToastMsg(null);
                }}
                actions={isLogoutConfirmationVisible
                    ? [
                        {
                            label: "Cancel",
                            variant: "secondary",
                            onPress: () => undefined,
                        },
                        {
                            label: "Confirm",
                            variant: "danger",
                            onPress: () => {
                                void handleConfirmLogout();
                            },
                        },
                    ]
                    : undefined}
            />
            <SmoothScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContainer}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => void handleRefresh()}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                {/* HERO CARD */}
                <View
                    style={[styles.heroCard, levelStyles.levelHeroCard]}
                >
                    <View style={{ flex: 1 }}>
                        <View style={[styles.heroShine, levelStyles.levelHeroShine]} />
                        <View style={[styles.heroGlow, levelStyles.levelHeroGlow]} />
                        <View style={styles.heroHeaderRow}>
                            <Text style={styles.eyebrow}>Member Profile</Text>
                            <TouchableOpacity
                                accessibilityLabel="Open profile settings"
                                accessibilityRole="button"
                                activeOpacity={0.84}
                                style={styles.settingsButton}
                                onPress={() => setIsSettingsVisible(true)}
                            >
                                <Ionicons name="settings-outline" size={18} color={colors.accent} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.profileRow}>
                            <View style={[styles.avatar, levelStyles.levelAvatarBorder]}>
                                <Text style={styles.avatarText}>{avatarInitials}</Text>
                            </View>
                            <View style={styles.profileInfo}>
                                <View style={styles.profileNameRow}>
                                    <Text style={styles.profileName}>{profileName}</Text>
                                    <PremiumVerificationTick role={profile?.role} size={19} />
                                </View>
                                <View style={styles.badges}>
                                    <View style={[styles.badge, levelStyles.levelBadge]}>
                                        <Text style={[styles.badgeText, levelStyles.levelBadgeText]}>
                                            {`Level ${userLevel}`}
                                        </Text>
                                    </View>
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>
                                            {profile?.currentStreak ?? 0} day streak
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.tasksDone}>
                                    {profile?.tasksDoneToday ?? 0} tasks done today
                                </Text>
                            </View>
                        </View>
                        <View style={styles.xpWrap}>
                            <View style={styles.xpLabel}>
                                <Text style={styles.xpText}>Profile Progress</Text>
                                <Text style={styles.xpValue}>
                                    {profile?.xp ?? 0} / {profile?.xpForNextLevel ?? 100} XP
                                </Text>
                            </View>
                            <View style={styles.xpTrack}>
                                <View style={[styles.xpFill, { width: `${xpPercent}%` as any }]} />
                            </View>
                        </View>
                    </View>
                </View>

                {/* MINI GRID */}
                <View style={styles.miniGrid}>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Recovery Score</Text>
                        <Text style={styles.cardValue}>{recoveryScore}</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${recoveryScore}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>based on weekly activity</Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Weekly Streak</Text>
                        <Text style={styles.cardValue}>{weeklyStreak}</Text>
                        <Text style={styles.subText}>complete weeks, not days</Text>
                    </View>
                </View>

                <DetailChartCard
                    title="Exercise Detail"
                    subtitle="Muscle focus balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={exerciseDetail.metrics}
                    expandedMetrics={exerciseDetail.expandedMetrics}
                    isExpanded={isExerciseDetailsExpanded}
                    onToggleExpanded={() => setIsExerciseDetailsExpanded((current) => !current)}
                    isFreemium={false}
                    onUpgradePress={handleUpgradePress}
                    showOnlyExpandedMetricsWhenExpanded
                />

                <DetailChartCard
                    title="Diet Detail"
                    subtitle="Nutrition balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={DIET_METRICS}
                    expandedMetrics={MICRONUTRIENT_METRICS}
                    isExpanded={isDietDetailsExpanded}
                    onToggleExpanded={() => setIsDietDetailsExpanded((current) => !current)}
                    isFreemium={isFreemiumUser}
                    onUpgradePress={handleUpgradePress}
                />

                {/* WEEKLY CHART */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Weekly Activity</Text>
                        <Text style={styles.chartSub}>Last 7 days</Text>
                    </View>
                    <WeeklyActivityBars values={values} days={DAYS} highlightLastDay />
                </View>

                {/* USER POSTS */}
                <ProfilePostsList
                    title="My Posts"
                    countLabel={`${profile?.posts.length ?? 0} posts`}
                    emptyText="No posts yet"
                    posts={myPostItems}
                />
            </SmoothScrollView>

            <Modal
                visible={!!editingPost}
                transparent
                animationType="fade"
                onRequestClose={closeEditPost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Edit Post</Text>
                        <TextInput
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Post title"
                            placeholderTextColor={colors.textSecondary}
                            style={styles.editInput}
                        />
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder="Post description"
                            placeholderTextColor={colors.textSecondary}
                            style={[styles.editInput, styles.editTextArea]}
                            multiline
                            textAlignVertical="top"
                        />
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditPost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveEditButton} onPress={handleSavePost} disabled={savingPost}>
                                <Text style={styles.saveEditText}>{savingPost ? "Saving..." : "Save"}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!postPendingDelete}
                transparent
                animationType="fade"
                onRequestClose={closeDeletePost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Delete Post?</Text>
                        <Text style={styles.deleteConfirmText}>
                            Are you sure you want to delete this post? This action cannot be undone.
                        </Text>
                        {postPendingDelete && (
                            <Text style={styles.deleteConfirmTitle} numberOfLines={2}>
                                {postPendingDelete.title}
                            </Text>
                        )}
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeDeletePost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmDeleteButton}
                                onPress={handleDeletePost}
                                disabled={!!deletingPostId}
                            >
                                <Text style={styles.confirmDeleteText}>
                                    {deletingPostId ? "Deleting..." : "Delete"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isSettingsVisible}
                transparent
                animationType="none"
                onRequestClose={() => closeSettings()}
            >
                <Animated.View
                    style={[
                        styles.settingsModalRoot,
                        { opacity: settingsBackdropOpacity },
                    ]}
                >
                    <Pressable
                        style={styles.settingsBackdropPressable}
                        onPress={() => closeSettings()}
                    />
                    <Animated.View
                        style={[
                            styles.settingsSheet,
                            {
                                paddingBottom: Math.max(insets.bottom, 14),
                                transform: [{ translateY: settingsTranslateY }],
                            },
                        ]}
                    >
                        <View style={styles.settingsHandle} />
                        <View style={styles.settingsSheetHeader}>
                            <Text style={styles.settingsSheetTitle}>Settings</Text>
                            <Text style={styles.settingsSheetSubtitle}>
                                Manage your profile and account
                            </Text>
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={styles.settingsAction}
                            onPress={handleEditProfile}
                        >
                            <View style={styles.settingsActionIcon}>
                                <Ionicons name="person-outline" size={18} color={colors.accent} />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Edit profile</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Update your personal details
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                        </TouchableOpacity>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name={colorScheme === "dark" ? "moon-outline" : "sunny-outline"}
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Dark theme</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    {colorScheme === "dark"
                                        ? "Dark appearance is enabled"
                                        : "Light appearance is enabled"}
                                </Text>
                            </View>
                            <Switch
                                accessibilityLabel="Dark theme"
                                value={colorScheme === "dark"}
                                onValueChange={handleThemeToggle}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    colorScheme === "dark"
                                        ? colors.accent
                                        : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name="notifications-outline"
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>
                                    AURA Reminder
                                </Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Get progress reminders every 15 minutes.
                                </Text>
                                {isAuraReminderEnabled ? (
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        disabled={isAuraReminderUpdating}
                                        onPress={() => {
                                            void handleAuraReminderTest();
                                        }}
                                    >
                                        <Text style={styles.settingsTestAction}>
                                            Test now
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                            <Switch
                                accessibilityLabel="AURA Reminder"
                                disabled={
                                    isAuraReminderLoading ||
                                    isAuraReminderUpdating
                                }
                                value={isAuraReminderEnabled}
                                onValueChange={(value) => {
                                    void handleAuraReminderToggle(value);
                                }}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    isAuraReminderEnabled
                                        ? colors.accent
                                        : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name={isPrivateAccount ? "lock-closed-outline" : "lock-open-outline"}
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Private account</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    {isPrivateAccount
                                        ? "Others see only your name, level and streak"
                                        : "Others can see your full profile and posts"}
                                </Text>
                            </View>
                            <Switch
                                accessibilityLabel="Private account"
                                disabled={updatePrivacyMutation.isPending}
                                value={isPrivateAccount}
                                onValueChange={(value) => {
                                    void handlePrivacyToggle(value);
                                }}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    isPrivateAccount ? colors.accent : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={[styles.settingsAction, styles.logoutAction]}
                            onPress={handleRequestLogout}
                        >
                            <View style={[styles.settingsActionIcon, styles.logoutActionIcon]}>
                                <Ionicons name="log-out-outline" size={18} color={colors.danger} />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={[styles.settingsActionTitle, styles.logoutActionTitle]}>
                                    Logout
                                </Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Sign out from this device
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </Animated.View>
                </Animated.View>
            </Modal>
        </SafeAreaView>
    );
}
