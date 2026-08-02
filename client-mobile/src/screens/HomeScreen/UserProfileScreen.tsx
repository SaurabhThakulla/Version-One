import { useCallback, useRef, useState } from "react";
import {
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AuraEarnedLineChart from "../../components/profile/AuraEarnedLineChart";
import ProfilePostsList from "../../components/profile/ProfilePostsList";
import ProfileCard from "../../components/profile/ProfileCard";
import ProfileScreenSkeleton from "../../components/profile/ProfileScreenSkeleton";
import FollowListModal from "../../components/profile/FollowListModal";
import PostSafetyActionsModal from "../../components/profile/PostSafetyActionsModal";
import TopToast from "../../components/TopToast";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import { getUserProfile, PublicProfile } from "../../api/profile";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { DetailChartCard } from "./ProfileScreen";
import { followUser, unfollowUser, type FollowKind } from "../../api/follows";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../hooks/queries/queryKeys";
import {
    blockUser,
    reportSafetyConcern,
    type SafetyReportReason,
} from "../../api/safety";
import { logAnalyticsEvent } from "../../services/analytics";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRoute = RouteProp<RootStackParamList, "UserProfile">;

function mapDetailsByTimeframe(detailsByTimeframe?: PublicProfile["dietDetailsByTimeframe"]) {
    if (!detailsByTimeframe) {
        return undefined;
    }

    return {
        "Last week": detailsByTimeframe.last_week,
        "Last month": detailsByTimeframe.last_month,
        "Last 3 months": detailsByTimeframe.last_3_months,
        "Last year": detailsByTimeframe.last_year,
        Lifetime: detailsByTimeframe.lifetime,
    };
}

function getInitials(name: string) {
    return (
        name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() ?? "")
            .join("") || "U"
    );
}

function LockedDetailCard({
    title,
    subtitle,
    onUpgradePress,
    showAction = true,
}: {
    title: string;
    subtitle: string;
    onUpgradePress?: () => void;
    showAction?: boolean;
}) {
    return (
        <View style={styles.lockedDetailCard}>
            <View style={styles.lockedDetailIcon}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.accent} />
            </View>
            <View style={styles.lockedDetailCopy}>
                <Text style={styles.lockedDetailTitle}>{title}</Text>
                <Text style={styles.lockedDetailSubtitle}>{subtitle}</Text>
            </View>
            {showAction ? (
                <TouchableOpacity
                    activeOpacity={0.84}
                    accessibilityRole="button"
                    accessibilityLabel={`Unlock ${title}`}
                    style={styles.lockedDetailButton}
                    onPress={onUpgradePress}
                >
                    <Text style={styles.lockedDetailButtonText}>Coin pass</Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

export default function UserProfileScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<ScreenRoute>();
    const { userId, username: initialUsername } = route.params;
    const token = useAuthStore((state) => state.accessToken);

    const [profile, setProfile] = useState<PublicProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [isExerciseDetailsExpanded, setIsExerciseDetailsExpanded] = useState(false);
    const [isDietDetailsExpanded, setIsDietDetailsExpanded] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [followPending, setFollowPending] = useState(false);
    const [followListKind, setFollowListKind] = useState<FollowKind | null>(null);
    const [isSafetyModalVisible, setSafetyModalVisible] = useState(false);
    const hasLoadedProfileRef = useRef(false);

    const fetchProfile = useCallback(async (showLoading = !hasLoadedProfileRef.current) => {
        if (!token) {
            setLoading(false);
            return;
        }
        try {
            if (showLoading) {
                setLoading(true);
            }
            setError(false);
            const response = await getUserProfile(token, userId);
            if (response.success) {
                hasLoadedProfileRef.current = true;
                setProfile(response.profile);
            } else {
                setError(!hasLoadedProfileRef.current);
            }
        } catch {
            setError(!hasLoadedProfileRef.current);
        } finally {
            setLoading(false);
        }
    }, [token, userId]);

    useFocusEffect(
        useCallback(() => {
            void fetchProfile();
        }, [fetchProfile])
    );

    const displayName = profile?.username ?? initialUsername ?? "User";

    const handleToggleFollow = async () => {
        if (!token || !profile || profile.isOwnProfile || followPending) return;

        setFollowPending(true);
        try {
            const response = profile.isFollowing
                ? await unfollowUser(token, profile.id)
                : await followUser(token, profile.id);
            setProfile((current) => current ? {
                ...current,
                isFollowing: response.isFollowing,
                followersCount: response.followersCount,
                followingCount: response.followingCount,
            } : current);
            setToastMsg(response.isFollowing ? `Following ${displayName}` : `Unfollowed ${displayName}`);
            void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
        } catch {
            setToastMsg("Could not update follow status.");
        } finally {
            setFollowPending(false);
        }
    };

    const submitUserReport = async (reason: SafetyReportReason) => {
        if (!token || !profile || profile.isOwnProfile) return;
        try {
            const response = await reportSafetyConcern(token, {
                targetType: "user",
                targetId: profile.id,
                reason,
            });
            setToastMsg(response.message || "Report submitted for review.");
            void logAnalyticsEvent("safety_report_submitted", {
                target_type: "user",
                reason,
            });
        } catch {
            setToastMsg("Could not submit report.");
        }
    };

    const blockProfileUser = () => {
        if (!profile || profile.isOwnProfile) return;
        void (async () => {
            if (!token) return;
            try {
                await blockUser(token, profile.id);
                queryClient.removeQueries({ queryKey: queryKeys.posts });
                void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
                void logAnalyticsEvent("user_blocked", { source: "profile" });
                navigation.goBack();
            } catch {
                setToastMsg("Could not block user.");
            }
        })();
    };

    const openSafetyActions = () => {
        setSafetyModalVisible(true);
    };

    const renderHeader = () => (
        <View style={styles.topBar}>
            <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
            >
                <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.topBarTitle} numberOfLines={1}>
                {displayName}
            </Text>
            {profile && !profile.isOwnProfile ? (
                <TouchableOpacity
                    style={styles.backButton}
                    accessibilityRole="button"
                    accessibilityLabel="Profile safety options"
                    onPress={openSafetyActions}
                >
                    <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
                </TouchableOpacity>
            ) : (
                <View style={styles.backButton} />
            )}
        </View>
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
                {renderHeader()}
                <SmoothScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    <ProfileScreenSkeleton variant="public" />
                </SmoothScrollView>
            </SafeAreaView>
        );
    }

    if (error || !profile) {
        return (
            <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
                {renderHeader()}
                <View style={styles.centerFill}>
                    <Text style={styles.errorText}>Could not load this profile.</Text>
                    <TouchableOpacity style={styles.retryButton} onPress={() => void fetchProfile()}>
                        <Text style={styles.retryText}>Try again</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const joinedLabel = new Date(profile.joinedAt).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });
    const followersCount = profile.followersCount ?? 0;
    const followingCount = profile.followingCount ?? 0;

    const xpForNext = profile.xpForNextLevel ?? 0;
    const xpPercent = xpForNext > 0 ? Math.min(100, ((profile.xp ?? 0) / xpForNext) * 100) : 0;
    const exerciseDetail = profile.exerciseDetail;
    const exerciseTimeframeMetrics = mapDetailsByTimeframe(profile.exerciseDetailsByTimeframe);
    const dietDetail = profile.dietDetail;
    const dietTimeframeMetrics = mapDetailsByTimeframe(profile.dietDetailsByTimeframe);
    const weeklyAuraActivity = profile.auraActivity?.weekly ?? null;
    const canViewDetails = Boolean(profile.detailsUnlocked && exerciseDetail && dietDetail);
    const isTargetNotPremium = profile.detailsLockReason === "target_not_premium";
    const lockedDetailSubtitle = isTargetNotPremium
        ? "This user does not have an active coin pass."
        : "Coin pass users can view another profile's detailed balance.";
    const handleUpgradePress = () => {
        navigation.navigate("Main", { initialTab: "Shop" });
    };

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            {renderHeader()}
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <PostSafetyActionsModal
                visible={isSafetyModalVisible}
                username={displayName}
                target="user"
                onClose={() => setSafetyModalVisible(false)}
                onReport={(reason) => void submitUserReport(reason)}
                onBlock={blockProfileUser}
            />
            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.profileSocialGroup}>
                    <ProfileCard
                        username={displayName}
                        role={profile.role}
                        avatarUrl={profile.avatarUrl}
                        bannerUrl={profile.bannerUrl}
                        activeFrame={profile.activeFrame}
                        initials={getInitials(displayName)}
                        level={profile.level}
                        streak={profile.currentStreak}
                        eyebrow="Profile"
                        detailText={`Joined ${joinedLabel}`}
                        rightAction={!profile.isOwnProfile ? (
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={profile.isFollowing ? `Unfollow ${displayName}` : `Follow ${displayName}`}
                                activeOpacity={0.84}
                                disabled={followPending}
                                style={[
                                    styles.followButton,
                                    profile.isFollowing && styles.followingButton,
                                ]}
                                onPress={() => void handleToggleFollow()}
                            >
                                <Ionicons
                                    name={profile.isFollowing ? "checkmark" : "person-add-outline"}
                                    size={15}
                                    color={profile.isFollowing ? "#FFFFFF" : colors.onAccent}
                                />
                                <Text style={[
                                    styles.followButtonText,
                                    profile.isFollowing && styles.followingButtonText,
                                ]}>
                                    {followPending ? "Please wait" : profile.isFollowing ? "Following" : "Follow"}
                                </Text>
                            </TouchableOpacity>
                        ) : undefined}
                    />

                    <View style={styles.followStats}>
                        <TouchableOpacity
                            style={styles.followStatButton}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${followersCount} followers`}
                            onPress={() => setFollowListKind("followers")}
                        >
                            <Text style={styles.followStatValue}>{followersCount}</Text>
                            <Text style={styles.followStatLabel}>Followers</Text>
                        </TouchableOpacity>
                        <View style={styles.followStatDivider} />
                        <TouchableOpacity
                            style={styles.followStatButton}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${followingCount} following`}
                            onPress={() => setFollowListKind("following")}
                        >
                            <Text style={styles.followStatValue}>{followingCount}</Text>
                            <Text style={styles.followStatLabel}>Following</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {profile.isAccessible ? (
                    <>

                        {/* XP progress */}
                        <View style={styles.sectionCard}>
                            <View style={styles.xpHeader}>
                                <Text style={styles.sectionTitle}>Level Progress</Text>
                                <Text style={styles.xpValue}>
                                    {profile.xp ?? 0} / {xpForNext} Aura
                                </Text>
                            </View>
                            <View style={styles.xpTrack}>
                                <View style={[styles.xpFill, { width: `${xpPercent}%` as `${number}%` }]} />
                            </View>
                        </View>

                        {canViewDetails && exerciseDetail && dietDetail ? (
                            <>
                                <DetailChartCard
                                    title="Exercise Detail"
                                    subtitle="Recorded muscle focus"
                                    tint={colors.accent}
                                    fill={colors.accentSoft}
                                    metrics={exerciseDetail.metrics}
                                    expandedMetrics={exerciseDetail.expandedMetrics}
                                    timeframeMetrics={exerciseTimeframeMetrics}
                                    visualization="workout-radar"
                                    isExpanded={isExerciseDetailsExpanded}
                                    onToggleExpanded={() => setIsExerciseDetailsExpanded((current) => !current)}
                                    accessTier={
                                        profile.viewerIsPremium ? "premium" : "free"
                                    }
                                    onUpgradePress={() => setToastMsg("This user does not have an active coin pass.")}
                                    showOnlyExpandedMetricsWhenExpanded
                                />

                                <DetailChartCard
                                    title="Diet Detail"
                                    subtitle="Goal-normalized nutrition balance"
                                    tint={colors.accent}
                                    fill={colors.accentSoft}
                                    metrics={dietDetail.metrics}
                                    expandedMetrics={dietDetail.expandedMetrics}
                                    timeframeMetrics={dietTimeframeMetrics}
                                    visualization="nutrition-radar"
                                    isExpanded={isDietDetailsExpanded}
                                    onToggleExpanded={() => setIsDietDetailsExpanded((current) => !current)}
                                    accessTier={
                                        profile.viewerIsPremium ? "premium" : "free"
                                    }
                                    onUpgradePress={() => setToastMsg("Use a coin pass to view this detail.")}
                                />
                            </>
                        ) : (
                            <>
                                <LockedDetailCard
                                    title="Exercise Detail"
                                    subtitle={lockedDetailSubtitle}
                                    onUpgradePress={handleUpgradePress}
                                    showAction={!isTargetNotPremium}
                                />
                                <LockedDetailCard
                                    title="Diet Detail"
                                    subtitle={lockedDetailSubtitle}
                                    onUpgradePress={handleUpgradePress}
                                    showAction={!isTargetNotPremium}
                                />
                            </>
                        )}

                        <View style={styles.auraCard}>
                            <View style={styles.auraHeader}>
                                <View>
                                    <Text style={styles.auraTitle}>Aura Earned</Text>
                                    <Text style={styles.auraSubtitle}>Last 7 days · UTC</Text>
                                </View>
                                <Text style={styles.auraTotal}>
                                    {(weeklyAuraActivity?.totalAura ?? 0).toLocaleString()} Aura
                                </Text>
                            </View>
                            {weeklyAuraActivity ? (
                                <AuraEarnedLineChart points={weeklyAuraActivity.points} />
                            ) : (
                                <View style={styles.auraUnavailable}>
                                    <Ionicons
                                        name="analytics-outline"
                                        size={20}
                                        color={colors.textMuted}
                                    />
                                    <Text style={styles.auraUnavailableText}>
                                        Aura history is unavailable.
                                    </Text>
                                </View>
                            )}
                        </View>

                        {/* Posts */}
                        <ProfilePostsList
                            title="Posts"
                            countLabel={`${profile.posts?.length ?? 0}`}
                            emptyText="No posts yet"
                            posts={(profile.posts ?? []).map((post) => ({
                                id: post.id,
                                title: post.title,
                                description: post.description,
                                votes: post.votes,
                                descriptionNumberOfLines: 3,
                            }))}
                        />
                    </>
                ) : (
                    <>
                        <View style={styles.privateCard}>
                            <View style={styles.privateIconCircle}>
                                <Ionicons name="lock-closed" size={26} color={colors.accent} />
                            </View>
                            <Text style={styles.privateTitle}>This Account is Private</Text>
                            <Text style={styles.privateSubtitle}>
                                {profile.postsAccessible
                                    ? "Detailed stats are hidden. You can see posts because this account follows you."
                                    : "Detailed stats and posts are hidden."}
                            </Text>
                        </View>
                        {profile.postsAccessible ? (
                            <ProfilePostsList
                                title="Posts"
                                countLabel={`${profile.posts?.length ?? 0}`}
                                emptyText="No posts yet"
                                posts={(profile.posts ?? []).map((post) => ({
                                    id: post.id,
                                    title: post.title,
                                    description: post.description,
                                    votes: post.votes,
                                    descriptionNumberOfLines: 3,
                                }))}
                            />
                        ) : null}
                    </>
                )}
            </SmoothScrollView>
            <FollowListModal
                visible={followListKind !== null}
                token={token}
                userId={profile.id}
                kind={followListKind ?? "followers"}
                onClose={() => setFollowListKind(null)}
                onUserPress={(followUserItem) => {
                    setFollowListKind(null);
                    if (followUserItem.userId !== profile.id) {
                        navigation.push("UserProfile", {
                            userId: followUserItem.userId,
                            username: followUserItem.username,
                        });
                    }
                }}
            />
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    topBar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    backButton: {
        width: 38,
        height: 38,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
    },
    topBarTitle: {
        flex: 1,
        textAlign: "center",
        fontFamily: fonts.heading,
        fontSize: 17,
        color: colors.text,
    },
    centerFill: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        padding: 24,
    },
    errorText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    retryButton: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: radii.button,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    retryText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },

    scrollContent: {
        paddingTop: 16,
        paddingHorizontal: 0,
        paddingBottom: 40,
        gap: 14,
    },
    profileSocialGroup: {
        marginBottom: 0,
    },
    followButton: {
        minHeight: 34,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 12,
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    followingButton: {
        backgroundColor: "rgba(0, 0, 0, 0.48)",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.42)",
    },
    followButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    followingButtonText: {
        color: "#FFFFFF",
    },
    followStats: {
        marginTop: -12,
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    followStatButton: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
    },
    followStatDivider: {
        width: 1,
        height: 30,
        backgroundColor: colors.border,
    },
    followStatValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
    },
    followStatLabel: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
    },

    heroCard: {
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 22,
        alignItems: "center",
    },
    avatar: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: colors.accentSoft,
        borderWidth: 2,
        borderColor: colors.accentBorder,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 14,
    },
    avatarText: {
        fontFamily: fonts.display,
        fontSize: 30,
        color: colors.accent,
    },
    nameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    name: {
        fontFamily: fonts.display,
        fontSize: 22,
        color: colors.text,
        letterSpacing: -0.3,
    },
    badgeRow: {
        flexDirection: "row",
        gap: 8,
        marginTop: 12,
    },
    badge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    badgeText: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: colors.accent,
    },
    joinedText: {
        marginTop: 14,
        fontFamily: fonts.body,
        fontSize: 12.5,
        color: colors.textMuted,
    },

    statsGrid: {
        flexDirection: "row",
        gap: 10,
    },
    statCard: {
        width: "48%",
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 18,
        alignItems: "center",
        gap: 6,
    },
    statValue: {
        fontFamily: fonts.display,
        fontSize: 24,
        color: colors.text,
    },
    statLabel: {
        fontFamily: fonts.body,
        fontSize: 11.5,
        color: colors.textMuted,
        textAlign: "center",
    },

    sectionCard: {
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 18,
        gap: 14,
    },
    auraCard: {
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
    },
    auraHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 20,
    },
    auraTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
    },
    auraSubtitle: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 10,
    },
    auraTotal: {
        flexShrink: 1,
        color: colors.success,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textAlign: "right",
    },
    auraUnavailable: {
        minHeight: 142,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: radii.input,
        backgroundColor: colors.surfaceMuted,
    },
    auraUnavailableText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },
    lockedDetailCard: {
        minHeight: 112,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        padding: 18,
    },
    lockedDetailIcon: {
        width: 42,
        height: 42,
        borderRadius: radii.input,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    lockedDetailCopy: {
        flex: 1,
        minWidth: 0,
    },
    lockedDetailTitle: {
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.text,
    },
    lockedDetailSubtitle: {
        marginTop: 4,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
        color: colors.textSecondary,
    },
    lockedDetailButton: {
        minHeight: 34,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: 10,
    },
    lockedDetailButtonText: {
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        color: colors.accent,
        fontWeight: "900",
        textTransform: "uppercase",
    },
    sectionTitle: {
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.text,
    },
    xpHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    xpValue: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: colors.accent,
    },
    xpTrack: {
        height: 10,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceMuted,
        overflow: "hidden",
    },
    xpFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },

    postsHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    postsCount: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.textMuted,
    },
    emptyText: {
        fontFamily: fonts.body,
        fontSize: 13,
        color: colors.textMuted,
        textAlign: "center",
        paddingVertical: 12,
    },
    postItem: {
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: 14,
        gap: 6,
    },
    postTitle: {
        fontFamily: fonts.labelStrong,
        fontSize: 15,
        color: colors.text,
    },
    postDescription: {
        fontFamily: fonts.body,
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 19,
    },
    postVotes: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: colors.accent,
    },

    privateCard: {
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 28,
        alignItems: "center",
        gap: 12,
    },
    privateIconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        alignItems: "center",
        justifyContent: "center",
    },
    privateTitle: {
        fontFamily: fonts.heading,
        fontSize: 17,
        color: colors.text,
    },
    privateSubtitle: {
        fontFamily: fonts.body,
        fontSize: 13.5,
        color: colors.textMuted,
        textAlign: "center",
        lineHeight: 20,
        paddingHorizontal: 6,
    },
}));
