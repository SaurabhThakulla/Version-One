import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    ImageBackground,
    Modal,
    Pressable,
    ScrollView,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import type { LeaderboardEntry } from "../../api/leaderboard";
import { colors, createThemedStyles, fonts, radii } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import BannerAdCard from "../../components/ads/BannerAdCard";
import AvatarWithFrame from "../../components/profile/AvatarWithFrame";
import { AD_UNIT_IDS } from "../../config/ads";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useLeaderboardQuery } from "../../hooks/queries/useLeaderboardQuery";

type Props = NativeStackScreenProps<RootStackParamList, "RankingLeaderboard">;

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const getResetCountdown = (nextResetAt: string, nowMs: number) => {
    const resetMs = new Date(nextResetAt).getTime();
    const remainingMinutes = Number.isFinite(resetMs)
        ? Math.max(0, Math.ceil((resetMs - nowMs) / 60_000))
        : 0;

    return {
        days: Math.floor(remainingMinutes / (24 * 60)),
        hours: Math.floor((remainingMinutes % (24 * 60)) / 60),
        minutes: remainingMinutes % 60,
    };
};

const formatLocalResetTime = (nextResetAt: string) => {
    const resetDate = new Date(nextResetAt);

    if (!Number.isFinite(resetDate.getTime())) {
        return "Reset time unavailable";
    }

    return resetDate.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
    });
};

const medalColor = (rank: number) => {
    if (rank === 1) return "#F5B942";
    if (rank === 2) return "#AAB4C3";
    if (rank === 3) return "#C77C4D";
    return colors.textSecondary;
};

const WEEKLY_COIN_REWARDS_BY_RANK: Record<number, number> = {
    1: 200,
    2: 100,
    3: 50,
};

export default function RankingLeaderboardScreen({ navigation, route }: Props) {
    const { period } = route.params;
    const insets = useSafeAreaInsets();
    const { width: screenWidth } = useWindowDimensions();
    const podiumColumnWidth = Math.floor((screenWidth - 40) / 3);
    const { isFreeUser } = useAdEligibility();
    const leaderboardQuery = useLeaderboardQuery();
    const periodSnapshot = leaderboardQuery.data?.data[period];
    const leaders = periodSnapshot?.leaders ?? [];
    const podiumUsers = leaders.slice(0, 3);
    const tableUsers = leaders.slice(3);
    const [showAuraGuide, setShowAuraGuide] = useState(false);
    const [clockMs, setClockMs] = useState(() => Date.now());
    const lastAutoRefetchedReset = useRef<string | null>(null);

    useEffect(() => {
        const interval = setInterval(() => setClockMs(Date.now()), 30_000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const nextResetAt = periodSnapshot?.nextResetAt;
        if (!nextResetAt || lastAutoRefetchedReset.current === nextResetAt) {
            return;
        }

        const resetMs = new Date(nextResetAt).getTime();
        if (Number.isFinite(resetMs) && clockMs >= resetMs) {
            lastAutoRefetchedReset.current = nextResetAt;
            void leaderboardQuery.refetch();
        }
    }, [clockMs, leaderboardQuery, periodSnapshot?.nextResetAt]);

    const renderHeader = () => (
        <View style={styles.header}>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Go back"
                activeOpacity={0.75}
                style={styles.backButton}
                onPress={() => navigation.goBack()}
            >
                <Ionicons name="chevron-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.headerCopy}>
                <Text style={styles.headerTitle}>{titleCase(period)} Ranking</Text>
            </View>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="View how to earn Aura"
                activeOpacity={0.75}
                disabled={!periodSnapshot}
                style={[styles.infoButton, !periodSnapshot && styles.infoButtonDisabled]}
                onPress={() => setShowAuraGuide(true)}
            >
                <Ionicons name="information-circle-outline" size={22} color={colors.accent} />
            </TouchableOpacity>
        </View>
    );

    if (!periodSnapshot) {
        const loading = leaderboardQuery.isPending;

        return (
            <SafeAreaView style={styles.container} edges={["top"]}>
                {renderHeader()}
                <View style={styles.stateContainer}>
                    {loading ? <ActivityIndicator color={colors.accent} size="large" /> : null}
                    <Text style={styles.stateTitle}>
                        {loading ? "Loading ranking" : "Could not load ranking"}
                    </Text>
                    <Text style={styles.stateText}>
                        {loading
                            ? "Fetching the latest Aura standings..."
                            : "Check your connection and try again."}
                    </Text>
                    {!loading ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.8}
                            style={styles.stateRetryButton}
                            onPress={() => void leaderboardQuery.refetch()}
                        >
                            <Text style={styles.stateRetryButtonText}>Try again</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </SafeAreaView>
        );
    }

    const currentUser = periodSnapshot.currentUser;
    const equippedBannerUrl = currentUser.bannerUrl;
    const currentUserAvatarUrl = currentUser.avatarUrl;
    const displayName = currentUser.username.trim() || "You";
    const initials = displayName.slice(0, 2).toUpperCase();
    const resetCountdown = getResetCountdown(periodSnapshot.nextResetAt, clockMs);
    const localResetTime = formatLocalResetTime(periodSnapshot.nextResetAt);

    const openUserProfile = (entry: LeaderboardEntry) => {
        navigation.navigate("UserProfile", {
            userId: entry.userId,
            username: entry.username,
        });
    };

    const renderRanking = ({ item }: { item: LeaderboardEntry }) => {
        const isCurrentUser = item.userId === currentUser.userId;

        return (
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`View ${item.username}'s profile`}
                activeOpacity={0.82}
                style={[styles.rankingRow, isCurrentUser && styles.rankingRowCurrent]}
                onPress={() => openUserProfile(item)}
            >
                {item.bannerUrl ? (
                    <ImageBackground
                        source={{ uri: item.bannerUrl }}
                        resizeMode="cover"
                        style={styles.equippedBanner}
                        imageStyle={styles.equippedBannerImage}
                    >
                        <View style={styles.equippedBannerScrim} />
                    </ImageBackground>
                ) : null}
                <Text style={[styles.rankNumber, item.bannerUrl && styles.textOnBanner, isCurrentUser && styles.rankNumberCurrent]}>{item.rank}</Text>
                <AvatarWithFrame
                    avatarUrl={item.avatarUrl}
                    frame={item.activeFrame}
                    initials={item.username.slice(0, 2).toUpperCase()}
                    size={38}
                />
                <View style={styles.tableUserCopy}>
                    <Text style={[styles.username, item.bannerUrl && styles.textOnBanner]} numberOfLines={1}>{item.username}</Text>
                </View>
                <View style={styles.rowMeta}>
                    <View style={styles.auraValueRow}>
                        <Ionicons name="flash" size={14} color={colors.accent} />
                        <Text style={[styles.auraValue, item.bannerUrl && styles.textOnBanner]}>{item.aura.toLocaleString()}</Text>
                    </View>
                    <Text style={[styles.auraCaption, item.bannerUrl && styles.mutedTextOnBanner]}>Aura</Text>
                </View>
            </TouchableOpacity>
        );
    };

    const renderPodiumUser = (item: LeaderboardEntry, place: "left" | "center" | "right") => (
        <TouchableOpacity
            key={item.userId}
            accessibilityRole="button"
            accessibilityLabel={`View ${item.username}'s profile`}
            activeOpacity={0.82}
            style={[
                styles.podiumSlot,
                { width: podiumColumnWidth, maxWidth: podiumColumnWidth },
                place === "center" && styles.podiumSlotCenter,
            ]}
            onPress={() => openUserProfile(item)}
        >
            <View style={styles.floatingRankHeader}>
                <Text style={[styles.floatingRankNumber, { color: medalColor(item.rank) }]}>0{item.rank}.</Text>
                {item.rank === 1 ? <Ionicons name="trophy" size={18} color="#FFD738" /> : null}
            </View>
            <AvatarWithFrame
                avatarUrl={item.avatarUrl}
                frame={item.activeFrame}
                initials={item.username.slice(0, 2).toUpperCase()}
                size={item.rank === 1 ? 62 : 48}
            />
            <Text style={styles.podiumName} numberOfLines={1}>{item.username}</Text>
            <View style={styles.podiumAuraRow}>
                <Ionicons name="flash" size={13} color="#277DFF" />
                <Text style={[styles.podiumAura, item.rank === 1 && styles.podiumAuraWinner]}>{item.aura.toLocaleString()}</Text>
                <Text style={styles.podiumAuraUnit}>Aura</Text>
            </View>
            {period === "monthly" ? (
                <View style={styles.podiumRewardBadge}>
                    <Ionicons name="gift" size={10} color="#59ED70" />
                    <Text style={styles.podiumRewardText}>Coin Pass</Text>
                </View>
            ) : null}
            {period === "weekly" ? (
                <View style={styles.weeklyCoinRewardBadge}>
                    <Ionicons name="cash" size={10} color="#FFD65A" />
                    <Text style={styles.weeklyCoinRewardText}>
                        {WEEKLY_COIN_REWARDS_BY_RANK[item.rank]} Coins
                    </Text>
                </View>
            ) : null}
        </TouchableOpacity>
    );

    const podiumUsersInDisplayOrder = [podiumUsers[1], podiumUsers[0], podiumUsers[2]];

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
            {renderHeader()}

            <FlatList
                data={tableUsers}
                keyExtractor={(item) => item.userId}
                renderItem={renderRanking}
                contentContainerStyle={[
                    styles.listContent,
                    { paddingBottom: 116 + insets.bottom },
                ]}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                refreshing={leaderboardQuery.isRefetching}
                onRefresh={() => void leaderboardQuery.refetch()}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={(
                    <View>
                        {period === "monthly" ? <View style={styles.monthlyRewardCard}>
                            <View style={styles.monthlyRewardIcon}>
                                <Ionicons name="trophy" size={26} color="#FFFFFF" />
                            </View>
                            <View style={styles.monthlyRewardCopy}>
                                <Text style={styles.monthlyRewardEyebrow}>TOP 3 REWARD</Text>
                                <Text style={styles.monthlyRewardTitle}>Finish in the top 3</Text>
                                <Text style={styles.monthlyRewardText}>Get a free 1-month <Text style={styles.coinPassText}>Coin Pass</Text></Text>
                            </View>
                            <View style={styles.coinPassCard}>
                                <Text style={styles.coinPassCardText}>COIN{`\n`}PASS</Text>
                                <Ionicons name="trophy" size={19} color="#FFD738" />
                            </View>
                        </View>
                        : null}
                        <View style={styles.podiumRow}>
                            <View pointerEvents="none" style={styles.podiumBannerGrid}>
                                {podiumUsersInDisplayOrder.map((item, index) => (
                                    <View
                                        key={item?.userId ?? `empty-podium-banner-${index}`}
                                        style={[
                                            styles.podiumBannerCell,
                                            { width: podiumColumnWidth, maxWidth: podiumColumnWidth },
                                        ]}
                                    >
                                        {item?.bannerUrl ? (
                                            <ImageBackground
                                                source={{ uri: item.bannerUrl }}
                                                resizeMode="cover"
                                                style={styles.podiumBanner}
                                            >
                                                <View style={styles.podiumBannerScrim} />
                                            </ImageBackground>
                                        ) : null}
                                    </View>
                                ))}
                            </View>
                            {podiumUsers[1] ? renderPodiumUser(podiumUsers[1], "left") : null}
                            {podiumUsers[0] ? renderPodiumUser(podiumUsers[0], "center") : null}
                            {podiumUsers[2] ? renderPodiumUser(podiumUsers[2], "right") : null}
                        </View>
                        <View style={styles.leaderboardAd}>
                            <BannerAdCard
                                enabled={isFreeUser}
                                unitId={AD_UNIT_IDS.leaderboardBanner}
                            />
                        </View>
                    </View>
                )}
            />

            <View style={[styles.currentUserDock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="View your profile"
                    activeOpacity={0.82}
                    style={styles.currentUserRow}
                    onPress={() => openUserProfile(currentUser)}
                >
                    {equippedBannerUrl ? (
                        <ImageBackground
                            source={{ uri: equippedBannerUrl }}
                            resizeMode="cover"
                            style={styles.equippedBanner}
                            imageStyle={styles.equippedBannerImage}
                        >
                            <View style={styles.equippedBannerScrimStrong} />
                        </ImageBackground>
                    ) : null}
                    <View style={styles.currentRankBlock}>
                        <Text style={styles.youLabel}>YOUR POSITION</Text>
                        <Text style={styles.currentRank}>#{currentUser.rank}</Text>
                    </View>
                    <AvatarWithFrame
                        avatarUrl={currentUserAvatarUrl}
                        frame={currentUser.activeFrame}
                        initials={initials}
                        size={38}
                    />
                    <View style={styles.currentCopy}>
                        <Text style={styles.currentUsername} numberOfLines={1}>{displayName}</Text>
                        <Text style={styles.currentCaption}>You</Text>
                    </View>
                    <View style={styles.currentAuraBlock}>
                        <Text style={styles.currentAura}>{currentUser.aura.toLocaleString()} Aura</Text>
                        <View style={styles.currentTrendRow}>
                            <Ionicons name="trending-up" size={14} color={colors.success} />
                            <Text style={styles.currentTrendText}>Keep climbing</Text>
                        </View>
                    </View>
                </TouchableOpacity>
            </View>

            <Modal
                animationType="fade"
                transparent
                visible={showAuraGuide}
                onRequestClose={() => setShowAuraGuide(false)}
            >
                <Pressable style={styles.modalBackdrop} onPress={() => setShowAuraGuide(false)}>
                    <Pressable style={styles.auraGuideCard} onPress={(event) => event.stopPropagation()}>
                        <View style={styles.auraGuideHeader}>
                            <View style={styles.auraGuideIcon}>
                                <Ionicons name="flash" size={22} color={colors.onAccent} />
                            </View>
                            <View style={styles.auraGuideHeadingCopy}>
                                <Text style={styles.auraGuideTitle}>How to earn Aura</Text>
                                <Text style={styles.auraGuideSubtitle}>Build Aura through daily activity</Text>
                            </View>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close Aura guide"
                                style={styles.closeButton}
                                onPress={() => setShowAuraGuide(false)}
                            >
                                <Ionicons name="close" size={22} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.auraGuideScrollContent}
                        >
                            <View style={styles.resetCountdownCard}>
                                <View style={styles.resetCountdownHeader}>
                                    <Ionicons name="time-outline" size={18} color={colors.accent} />
                                    <View style={styles.resetCountdownHeadingCopy}>
                                        <Text style={styles.resetCountdownTitle}>
                                            {titleCase(period)} ranking resets in
                                        </Text>
                                        <Text style={styles.resetCountdownTime}>{localResetTime}</Text>
                                    </View>
                                </View>
                                <View style={styles.resetCountdownGrid}>
                                    <View style={styles.resetCountdownStat}>
                                        <Text style={styles.resetCountdownValue}>{resetCountdown.days}</Text>
                                        <Text style={styles.resetCountdownLabel}>Days</Text>
                                    </View>
                                    <View style={styles.resetCountdownDivider} />
                                    <View style={styles.resetCountdownStat}>
                                        <Text style={styles.resetCountdownValue}>{resetCountdown.hours}</Text>
                                        <Text style={styles.resetCountdownLabel}>Hours</Text>
                                    </View>
                                    <View style={styles.resetCountdownDivider} />
                                    <View style={styles.resetCountdownStat}>
                                        <Text style={styles.resetCountdownValue}>{resetCountdown.minutes}</Text>
                                        <Text style={styles.resetCountdownLabel}>Min</Text>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.auraGuideList}>
                                <AuraGuideRow icon="checkbox" title="Complete tasks" detail="5 Aura each, up to 20 Aura per day" />
                                <AuraGuideRow icon="barbell" title="Finish a workout" detail="5 Aura once per local day" />
                                <AuraGuideRow icon="restaurant" title="Log a meal" detail="5 Aura once per local day" />
                                <AuraGuideRow icon="calendar" title="Daily check-in" detail="5 Aura once per local day" />
                                <AuraGuideRow icon="heart" title="Receive a vote" detail="2 Aura per vote on your post; removed votes deduct 2 Aura" />
                            </View>

                            <View style={styles.auraNote}>
                                <Ionicons name="information-circle" size={17} color={colors.accent} />
                                <Text style={styles.auraNoteText}>
                                    Hydration and steps are tracked, but do not award Aura yet. Rankings reset for each displayed period.
                                </Text>
                            </View>

                            {period === "monthly" ? (
                                <View style={styles.rewardNote}>
                                    <Ionicons name="gift" size={18} color={colors.success} />
                                    <Text style={styles.rewardNoteText}>Monthly top 3 receive a free 1-month Coin Pass.</Text>
                                </View>
                            ) : null}
                            {period === "weekly" ? (
                                <View style={[styles.rewardNote, styles.weeklyRewardNote]}>
                                    <Ionicons name="cash" size={18} color="#FFD65A" />
                                    <Text style={[styles.rewardNoteText, styles.weeklyRewardNoteText]}>
                                        Weekly rewards: 1st earns 200 coins, 2nd earns 100, and 3rd earns 50.
                                    </Text>
                                </View>
                            ) : null}
                        </ScrollView>
                    </Pressable>
                </Pressable>
            </Modal>
        </SafeAreaView>
    );
}

function AuraGuideRow({ icon, title, detail }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string }) {
    return (
        <View style={styles.auraGuideRow}>
            <View style={styles.auraGuideRowIcon}>
                <Ionicons name={icon} size={17} color={colors.accent} />
            </View>
            <View style={styles.auraGuideRowCopy}>
                <Text style={styles.auraGuideRowTitle}>{title}</Text>
                <Text style={styles.auraGuideRowDetail}>{detail}</Text>
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        minHeight: 84,
        paddingHorizontal: 18,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.background,
    },
    backButton: {
        width: 42,
        height: 42,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
    },
    headerCopy: { flex: 1, alignItems: "flex-start", paddingLeft: 8 },
    headerTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 24 },
    stateContainer: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        paddingHorizontal: 28,
    },
    stateTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 18, textAlign: "center" },
    stateText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
    stateRetryButton: {
        minHeight: 44,
        marginTop: 6,
        paddingHorizontal: 22,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    stateRetryButtonText: { color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 13 },
    infoButton: {
        width: 42,
        height: 42,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
    },
    infoButtonDisabled: { opacity: 0.45 },
    listContent: { paddingHorizontal: 16, paddingTop: 8 },
    rankingRow: {
        minHeight: 66,
        paddingHorizontal: 14,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        overflow: "hidden",
    },
    rankingRowCurrent: { borderColor: colors.accent, borderWidth: 1.5, backgroundColor: colors.accentSoft },
    equippedBanner: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    equippedBannerImage: { borderRadius: 13, opacity: 0.78 },
    equippedBannerScrim: { flex: 1, borderRadius: 13, backgroundColor: "rgba(2, 7, 20, 0.58)" },
    equippedBannerScrimStrong: { flex: 1, borderRadius: 13, backgroundColor: "rgba(2, 7, 20, 0.66)" },
    rankBadge: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceMuted },
    rankNumber: { color: colors.textSecondary, fontFamily: fonts.heading, fontSize: 13 },
    rankNumberCurrent: { color: colors.accent },
    tableUserCopy: { flex: 1, gap: 3 },
    username: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 14 },
    tablePositionLabel: { color: colors.textTertiary, fontFamily: fonts.body, fontSize: 10 },
    rowMeta: { minWidth: 64, alignItems: "flex-end", gap: 1 },
    auraValueRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
    },
    auraValue: { color: colors.text, fontFamily: fonts.heading, fontSize: 14 },
    auraCaption: { color: colors.textTertiary, fontFamily: fonts.labelStrong, fontSize: 8, letterSpacing: 0.7 },
    textOnBanner: { color: "#FFFFFF" },
    mutedTextOnBanner: { color: "#D6DCE8" },
    rewardBadge: {
        marginTop: 3,
        paddingHorizontal: 6,
        paddingVertical: 3,
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        borderRadius: radii.pill,
        backgroundColor: colors.successSoft,
    },
    rewardBadgeText: { color: colors.success, fontFamily: fonts.labelStrong, fontSize: 8 },
    separator: { height: 10 },
    leaderboardAd: { marginBottom: 12 },
    monthlyRewardCard: {
        marginBottom: 22,
        padding: 16,
        minHeight: 112,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
        borderRadius: radii.card,
        backgroundColor: "#160B38",
        borderWidth: 1,
        borderColor: "#6332D8",
    },
    monthlyRewardIcon: {
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#6327DA",
        borderWidth: 1,
        borderColor: "#9E48FF",
    },
    monthlyRewardCopy: { flex: 1, gap: 4 },
    monthlyRewardEyebrow: { color: "#D268FF", fontFamily: fonts.labelStrong, fontSize: 11, letterSpacing: 0.8 },
    monthlyRewardTitle: { color: "#FFFFFF", fontFamily: fonts.heading, fontSize: 17 },
    monthlyRewardText: { color: "#C9C4D8", fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
    coinPassText: { color: "#FFDA43", fontFamily: fonts.labelStrong },
    coinPassCard: { width: 62, height: 52, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 8, borderWidth: 1, borderColor: "#D265FF", backgroundColor: "#7621B9", transform: [{ rotate: "6deg" }] },
    coinPassCardText: { color: "#FFFFFF", fontFamily: fonts.heading, fontSize: 9, lineHeight: 11 },
    podiumRow: { minHeight: 168, paddingTop: 24, paddingBottom: 12, paddingHorizontal: 6, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 4, marginTop: 10, marginBottom: 12, borderRadius: 22, borderWidth: 1, borderColor: "#352273", backgroundColor: "#100B25", overflow: "hidden" },
    podiumSlot: { flexGrow: 0, flexShrink: 0, minWidth: 0, alignItems: "center" },
    podiumSlotCenter: { zIndex: 2, transform: [{ translateY: -18 }] },
    podiumBannerGrid: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, paddingHorizontal: 6, flexDirection: "row", justifyContent: "space-between", gap: 4 },
    podiumBannerCell: { flexGrow: 0, flexShrink: 0, minWidth: 0, height: "100%", overflow: "hidden" },
    podiumBanner: { flex: 1 },
    podiumBannerScrim: { flex: 1, backgroundColor: "rgba(4, 7, 18, 0.55)" },
    floatingRankHeader: { minHeight: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
    floatingRankNumber: { fontFamily: fonts.heading, fontSize: 12 },
    podiumName: { width: "100%", marginTop: 7, paddingHorizontal: 1, color: "#FFFFFF", fontFamily: fonts.labelStrong, fontSize: 9, textAlign: "center" },
    podiumAuraRow: { marginTop: 5, flexDirection: "row", alignItems: "center", gap: 1 },
    podiumAura: { color: "#FFFFFF", fontFamily: fonts.heading, fontSize: 9 },
    podiumAuraWinner: { color: "#FFDA43" },
    podiumAuraUnit: { color: "#B8B3C8", fontFamily: fonts.body, fontSize: 8 },
    podiumRewardBadge: { marginTop: 5, paddingHorizontal: 5, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 6, backgroundColor: "rgba(36,150,72,0.18)" },
    podiumRewardText: { color: "#59ED70", fontFamily: fonts.labelStrong, fontSize: 7 },
    weeklyCoinRewardBadge: { marginTop: 5, paddingHorizontal: 5, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 6, backgroundColor: "rgba(170,120,20,0.25)" },
    weeklyCoinRewardText: { color: "#FFD65A", fontFamily: fonts.labelStrong, fontSize: 7 },
    currentUserDock: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 12,
        paddingTop: 10,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    youLabel: { color: "#8D85FF", fontFamily: fonts.labelStrong, fontSize: 8, letterSpacing: 0.7 },
    currentUserRow: {
        minHeight: 86,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderWidth: 1,
        borderColor: "#2768DD",
        borderRadius: radii.card,
        backgroundColor: "#071632",
        overflow: "hidden",
    },
    currentRankBlock: { minWidth: 70, gap: 3 },
    currentRank: { color: "#277DFF", fontFamily: fonts.heading, fontSize: 28 },
    currentCopy: { flex: 1 },
    currentUsername: { color: "#FFFFFF", fontFamily: fonts.labelStrong, fontSize: 13 },
    currentCaption: { color: "#B9C7DD", fontFamily: fonts.body, fontSize: 10 },
    currentAuraBlock: { alignItems: "flex-end", gap: 4 },
    currentAura: { color: "#277DFF", fontFamily: fonts.heading, fontSize: 17 },
    currentTrendRow: { flexDirection: "row", alignItems: "center", gap: 4 },
    currentTrendText: { color: "#B9C7DD", fontFamily: fonts.body, fontSize: 9 },
    modalBackdrop: {
        flex: 1,
        padding: 20,
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.62)",
    },
    auraGuideCard: {
        maxHeight: "92%",
        padding: 18,
        gap: 16,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.homeCardSurface,
    },
    auraGuideHeader: { flexDirection: "row", alignItems: "center", gap: 11 },
    auraGuideScrollContent: { gap: 16, paddingBottom: 2 },
    auraGuideIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
    auraGuideHeadingCopy: { flex: 1, gap: 2 },
    auraGuideTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 17 },
    auraGuideSubtitle: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11 },
    resetCountdownCard: { padding: 13, gap: 12, borderRadius: radii.input, borderWidth: 1, borderColor: colors.accentBorder, backgroundColor: colors.accentSoft },
    resetCountdownHeader: { flexDirection: "row", alignItems: "center", gap: 9 },
    resetCountdownHeadingCopy: { flex: 1, gap: 2 },
    resetCountdownTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    resetCountdownTime: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 9 },
    resetCountdownGrid: { minHeight: 48, flexDirection: "row", alignItems: "center" },
    resetCountdownStat: { flex: 1, alignItems: "center", gap: 2 },
    resetCountdownValue: { color: colors.accent, fontFamily: fonts.heading, fontSize: 20 },
    resetCountdownLabel: { color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 8, textTransform: "uppercase", letterSpacing: 0.6 },
    resetCountdownDivider: { width: 1, height: 30, backgroundColor: colors.accentBorder },
    closeButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18 },
    auraGuideList: { gap: 12 },
    auraGuideRow: { flexDirection: "row", alignItems: "center", gap: 11 },
    auraGuideRowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
    auraGuideRowCopy: { flex: 1, gap: 2 },
    auraGuideRowTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    auraGuideRowDetail: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11 },
    auraNote: { padding: 11, flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: radii.input, backgroundColor: colors.surfaceMuted },
    auraNoteText: { flex: 1, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10, lineHeight: 15 },
    rewardNote: { padding: 11, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radii.input, backgroundColor: colors.successSoft },
    rewardNoteText: { flex: 1, color: colors.success, fontFamily: fonts.labelStrong, fontSize: 11 },
    weeklyRewardNote: { backgroundColor: "rgba(170,120,20,0.16)" },
    weeklyRewardNoteText: { color: "#FFD65A" },
}));
