import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
    DUMMY_CURRENT_USER_RANKING,
    getDummyRankingUsers,
    type RankingListItem,
} from "../../data/rankingDummyData";
import { useAuthStore } from "../../store/authStore";
import { colors, createThemedStyles, fonts, radii } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";

type Props = NativeStackScreenProps<RootStackParamList, "RankingLeaderboard">;

const PAGE_SIZE = 5;
const LOAD_DELAY_MS = 450;

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const medalColor = (rank: number) => {
    if (rank === 1) return "#F5B942";
    if (rank === 2) return "#AAB4C3";
    if (rank === 3) return "#C77C4D";
    return colors.textSecondary;
};

export default function RankingLeaderboardScreen({ navigation, route }: Props) {
    const { period } = route.params;
    const insets = useSafeAreaInsets();
    const user = useAuthStore((state) => state.user);
    const allUsers = useMemo(() => getDummyRankingUsers(period), [period]);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [loadingMore, setLoadingMore] = useState(false);
    const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
        setLoadingMore(false);
        return () => {
            if (loadTimerRef.current) clearTimeout(loadTimerRef.current);
        };
    }, [period]);

    const loadMore = useCallback(() => {
        if (loadingMore || visibleCount >= allUsers.length) return;

        setLoadingMore(true);
        loadTimerRef.current = setTimeout(() => {
            setVisibleCount((count) => Math.min(count + PAGE_SIZE, allUsers.length));
            setLoadingMore(false);
            loadTimerRef.current = null;
        }, LOAD_DELAY_MS);
    }, [allUsers.length, loadingMore, visibleCount]);

    const currentUser = DUMMY_CURRENT_USER_RANKING[period];
    const displayName = user?.username?.trim() || "You";
    const initials = displayName.slice(0, 2).toUpperCase();

    const renderRanking = ({ item }: { item: RankingListItem }) => (
        <View style={styles.rankingRow}>
            <Text style={[styles.rankNumber, { color: medalColor(item.rank) }]}>
                #{item.rank}
            </Text>
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.username.slice(0, 2).toUpperCase()}</Text>
            </View>
            <Text style={styles.username} numberOfLines={1}>{item.username}</Text>
            {period === "monthly" && item.rank <= 3 ? (
                <View style={styles.rewardBadge}>
                    <Ionicons name="gift" size={12} color={colors.success} />
                    <Text style={styles.rewardBadgeText}>1 Month Pass</Text>
                </View>
            ) : null}
            <View style={styles.xpPill}>
                <Ionicons name="flash" size={13} color={colors.accent} />
                <Text style={styles.xpText}>{item.xp.toLocaleString()} XP</Text>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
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
                    <Text style={styles.headerSubtitle}>Top 10 athletes</Text>
                </View>
                <View style={styles.headerSpacer} />
            </View>

            <FlatList
                data={allUsers.slice(0, visibleCount)}
                keyExtractor={(item) => item.id}
                renderItem={renderRanking}
                contentContainerStyle={[
                    styles.listContent,
                    { paddingBottom: 116 + insets.bottom },
                ]}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                onEndReached={loadMore}
                onEndReachedThreshold={0.35}
                showsVerticalScrollIndicator={false}
                ListFooterComponent={loadingMore ? (
                    <View style={styles.loader}>
                        <ActivityIndicator color={colors.accent} />
                        <Text style={styles.loaderText}>Loading more rankings...</Text>
                    </View>
                ) : visibleCount >= allUsers.length ? (
                    <Text style={styles.endText}>Top 10 loaded</Text>
                ) : null}
                ListHeaderComponent={period === "monthly" ? (
                    <View style={styles.monthlyRewardCard}>
                        <View style={styles.monthlyRewardIcon}>
                            <Ionicons name="trophy" size={22} color={colors.onAccent} />
                        </View>
                        <View style={styles.monthlyRewardCopy}>
                            <Text style={styles.monthlyRewardTitle}>Monthly Top 3 Reward</Text>
                            <Text style={styles.monthlyRewardText}>
                                Finish in the top 3 and get a free 1-month Coin Pass.
                            </Text>
                        </View>
                    </View>
                ) : null}
            />

            <View style={[styles.currentUserDock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
                <Text style={styles.youLabel}>YOUR POSITION</Text>
                <View style={styles.currentUserRow}>
                    <Text style={styles.currentRank}>#{currentUser.rank}</Text>
                    <View style={styles.currentAvatar}>
                        <Text style={styles.currentAvatarText}>{initials}</Text>
                    </View>
                    <View style={styles.currentCopy}>
                        <Text style={styles.currentUsername} numberOfLines={1}>{displayName}</Text>
                        <Text style={styles.currentCaption}>You</Text>
                    </View>
                    <Text style={styles.currentXp}>{currentUser.xp.toLocaleString()} XP</Text>
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        minHeight: 68,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.homeCardSurface,
    },
    backButton: {
        width: 42,
        height: 42,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
    },
    headerCopy: { flex: 1, alignItems: "center", gap: 2 },
    headerTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 18 },
    headerSubtitle: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11 },
    headerSpacer: { width: 42 },
    listContent: { paddingHorizontal: 12, paddingTop: 14 },
    rankingRow: {
        minHeight: 68,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.card,
    },
    rankNumber: { width: 34, color: colors.textSecondary, fontFamily: fonts.heading, fontSize: 15 },
    avatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    avatarText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    username: { flex: 1, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    xpPill: {
        paddingHorizontal: 9,
        paddingVertical: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
    },
    xpText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 11 },
    rewardBadge: {
        paddingHorizontal: 7,
        paddingVertical: 5,
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        borderRadius: radii.pill,
        backgroundColor: colors.successSoft,
    },
    rewardBadgeText: { color: colors.success, fontFamily: fonts.labelStrong, fontSize: 9 },
    separator: { height: 9 },
    monthlyRewardCard: {
        marginBottom: 12,
        padding: 13,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accent,
    },
    monthlyRewardIcon: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    monthlyRewardCopy: { flex: 1, gap: 2 },
    monthlyRewardTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 13 },
    monthlyRewardText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11, lineHeight: 16 },
    loader: { paddingVertical: 20, alignItems: "center", gap: 8 },
    loaderText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11 },
    endText: { paddingVertical: 18, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11, textAlign: "center" },
    currentUserDock: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 12,
        paddingTop: 8,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    youLabel: { marginBottom: 5, color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 9, letterSpacing: 0.8 },
    currentUserRow: {
        minHeight: 64,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderWidth: 1.5,
        borderColor: colors.accent,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
    },
    currentRank: { width: 38, color: colors.accent, fontFamily: fonts.heading, fontSize: 17 },
    currentAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    currentAvatarText: { color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 12 },
    currentCopy: { flex: 1 },
    currentUsername: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    currentCaption: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10 },
    currentXp: { color: colors.accent, fontFamily: fonts.heading, fontSize: 13 },
}));
