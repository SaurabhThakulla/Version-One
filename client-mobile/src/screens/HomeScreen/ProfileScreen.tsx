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
import { useAuthStore } from "../../store/authStore";
import { createLevelStyles, normalizeLevel } from "../../styling/users_pugs/banner";
import { Profile } from "../../api/profile";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
} from "../../hooks/mutations/useProfileMutation";
import { queryClient } from "../../lib/queryClient";
import { colors } from "../../styling/theme";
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

type DetailChartCardProps = {
    title: string;
    subtitle: string;
    tint: string;
    fill: string;
    metrics: ProfileMetric[];
};

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

function getChartPoint(index: number, total: number, radius: number, center: number) {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;

    return {
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
    };
}

function DetailChartCard({ title, subtitle, tint, fill, metrics }: DetailChartCardProps) {
    const size = 210;
    const center = size / 2;
    const radius = 58;
    const labelRadius = 84;
    const total = metrics.length;
    const shapePoints = metrics
        .map((metric, index) => {
            const point = getChartPoint(index, total, radius * (clampPercent(metric.value) / 100), center);
            return `${point.x},${point.y}`;
        })
        .join(" ");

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

            <View style={styles.detailChartWrap}>
                <Svg width={size} height={size}>
                    <Circle cx={center} cy={center} r={78} stroke="rgba(255,255,255,0.08)" strokeWidth={1} fill="rgba(255,255,255,0.02)" />
                    {[0.35, 0.68, 1].map((scale) => {
                        const points = metrics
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
                                stroke="rgba(255,255,255,0.08)"
                                strokeWidth={1}
                            />
                        );
                    })}
                    {metrics.map((metric, index) => {
                        const edge = getChartPoint(index, total, radius, center);
                        const label = getChartPoint(index, total, labelRadius, center);
                        const anchor = label.x < center - 8 ? "end" : label.x > center + 8 ? "start" : "middle";

                        return (
                            <React.Fragment key={metric.label}>
                                <Line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke="rgba(255,255,255,0.10)" strokeWidth={1} />
                                <SvgText
                                    x={label.x}
                                    y={label.y + 4}
                                    fill="#AEB8D0"
                                    fontSize="10"
                                    fontWeight="700"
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
                {metrics.map((metric) => (
                    <View key={metric.label} style={styles.metricPill}>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        <Text style={[styles.metricValue, { color: tint }]}>{clampPercent(metric.value)}%</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

export default function ProfileScreen() {
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);
    const clearToken = useAuthStore((state) => state.clearToken);
    const profileQuery = useProfileQuery();
    const editPostMutation = useEditProfilePostMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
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
    const settingsBackdropOpacity = useRef(new Animated.Value(0)).current;
    const settingsTranslateY = useRef(new Animated.Value(260)).current;
    const [refreshing, setRefreshing] = useState(false);
    useRefreshOnFocus(profileQuery.refetch, Boolean(isHydrated && token));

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
                <Text style={{ color: "#FF8A8A", textAlign: "center" }}>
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

    const xpPercent = profile ? (profile.xp / profile.xpForNextLevel) * 100 : 0;
    const exerciseMetrics: ProfileMetric[] = [
        { label: "Shoulder", value: clampPercent(58 + Math.min(currentStreakDays, 12) * 2) },
        { label: "Legs", value: clampPercent(62 + weeklyTotal * 3) },
        { label: "Chest", value: clampPercent(54 + Math.round(xpPercent / 4)) },
        { label: "Core", value: clampPercent(66 + (profile?.tasksDoneToday ?? 0) * 5) },
    ];
    const dietMetrics: ProfileMetric[] = [
        { label: "Nutrition", value: clampPercent(64 + (profile?.tasksDoneToday ?? 0) * 4) },
        { label: "Carbs", value: clampPercent(68 + Math.min(weeklyTotal, 8) * 2) },
        { label: "Protein", value: clampPercent(58 + Math.round(xpPercent / 5)) },
        { label: "Fiber", value: clampPercent(52 + Math.min(currentStreakDays, 10) * 3) },
    ];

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
                    metrics={exerciseMetrics}
                />

                <DetailChartCard
                    title="Diet Detail"
                    subtitle="Nutrition balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={dietMetrics}
                />

                {/* WEEKLY CHART */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Weekly Activity</Text>
                        <Text style={styles.chartSub}>Last 7 days</Text>
                    </View>
                    <View style={styles.bars}>
                        {DAYS.map((day, index) => {
                            const value = values[index];
                            const percentage = (value / max) * 100;
                            const isToday = index === 6;
                            return (
                                <View key={index} style={styles.barWrap}>
                                    <Text style={[styles.barValue, isToday && styles.activeBarText]}>{value}</Text>
                                    <View style={styles.barTrack}>
                                        <View style={[styles.barFill, { height: `${percentage}%` }, isToday && styles.activeBarFill]} />
                                    </View>
                                    <Text style={[styles.barDay, isToday && styles.activeBarText]}>{day}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                {/* USER POSTS */}
                <View style={styles.postsCard}>
                    <View style={styles.postsHeader}>
                        <Text style={styles.postsTitle}>My Posts</Text>
                        <Text style={styles.postsCount}>{profile?.posts.length ?? 0} posts</Text>
                    </View>
                    {profile?.posts.length === 0 && (
                        <Text style={{ color: "#7383A6", textAlign: "center", paddingVertical: 20 }}>
                            No posts yet
                        </Text>
                    )}
                    {profile?.posts.map(post => {
                        const hoursAgo = Math.floor((Date.now() - new Date(post.createdAt).getTime()) / 36e5);
                        const timeLabel = hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
                        const isEdited = new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 1000;
                        return (
                            <View key={post.id} style={styles.postItem}>
                                <View style={styles.postTopRow}>
                                    <View style={styles.postBadges}>
                                        <View style={styles.postTag}>
                                            <Text style={styles.postTagText}>Post</Text>
                                        </View>
                                        {isEdited && (
                                            <View style={styles.editedTag}>
                                                <Text style={styles.editedTagText}>Edited</Text>
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.postTime}>{timeLabel}</Text>
                                </View>
                                <Text style={styles.postTitle}>{post.title}</Text>
                                <Text style={styles.postDescription}>{post.description}</Text>
                                <View style={styles.postMeta}>
                                    <View style={styles.postActions}>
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
                                    </View>
                                    <Text style={styles.votes}>▲ {post.votes}</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>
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
                            placeholderTextColor="#7383A6"
                            style={styles.editInput}
                        />
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder="Post description"
                            placeholderTextColor="#7383A6"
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
                            <Ionicons name="chevron-forward" size={18} color="#7383A6" />
                        </TouchableOpacity>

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

                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={[styles.settingsAction, styles.logoutAction]}
                            onPress={handleRequestLogout}
                        >
                            <View style={[styles.settingsActionIcon, styles.logoutActionIcon]}>
                                <Ionicons name="log-out-outline" size={18} color="#FF8A8A" />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={[styles.settingsActionTitle, styles.logoutActionTitle]}>
                                    Logout
                                </Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Sign out from this device
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color="#7383A6" />
                        </TouchableOpacity>
                    </Animated.View>
                </Animated.View>
            </Modal>
        </SafeAreaView>
    );
}
