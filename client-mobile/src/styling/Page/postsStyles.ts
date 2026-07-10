import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    backgroundGlowGreen: {
        position: "absolute",
        left: -80,
        top: 240,
        zIndex: -1,
        width: 180,
        height: 180,
        borderRadius: 999,
        backgroundColor: "transparent",
    },

    backgroundGlowBlue: {
        position: "absolute",
        right: -60,
        bottom: 120,
        zIndex: -1,
        width: 160,
        height: 160,
        borderRadius: 999,
        backgroundColor: "transparent",
    },

    scrollContainer: {
        paddingHorizontal: 18,
        paddingBottom: 120,
        paddingTop: 8,
    },

    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        zIndex: -1,
        paddingVertical: 14,
        marginBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSoft,
    },

    headerLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },

    logoBox: {
        width: 42,
        height: 42,
        borderRadius: 15,

        backgroundColor: colors.accent,

        alignItems: "center",
        justifyContent: "center",
    },

    logoText: {
        color: "black",
        fontWeight: "700",
        fontSize: 14,
    },

    communityText: {
        color: colors.textSecondary,
        textTransform: "uppercase",
        letterSpacing: 1.3,
        fontSize: 7,
    },

    appTitle: {
        color: colors.textTertiary,
        fontSize: 24,
        fontWeight: "700",
    },

    searchWrapper: {
        marginTop: 18,
    },

    searchBox: {
        minHeight: 48,
        borderRadius: radii.input,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 8,
        gap: 12,
    },

    searchInput: {
        flex: 1,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 15,
    },

    storiesSection: {
        marginTop: 18,
        marginHorizontal: -18,
    },

    storiesHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 18,
        marginBottom: 12,
    },

    smallPostButton: {
        minHeight: 34,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    smallPostButtonText: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        textAlign: "center",
    },

    storiesHint: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    storiesRail: {
        paddingHorizontal: 18,
    },

    storyCard: {
        width: 70,
        alignItems: "center",
        gap: 6,
        marginRight: 12,
    },

    storyAvatarRing: {
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: colors.accent,
        backgroundColor: colors.card,
    },

    storyName: {
        width: "100%",
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        textAlign: "center",
    },

    storyStreakPill: {
        minWidth: 38,
        height: 20,
        paddingHorizontal: 7,
        borderRadius: 999,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    storyStreakText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    storiesSkeletonRow: {
        flexDirection: "row",
        gap: 12,
        paddingHorizontal: 18,
    },

    storySkeleton: {
        width: 70,
        height: 96,
        borderRadius: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    storyLoadingCard: {
        width: 48,
        height: 96,
        alignItems: "center",
        justifyContent: "center",
    },

    feedTabs: {
        flexDirection: "row",
        alignSelf: "flex-start",
        gap: 6,
        marginTop: 22,
        marginBottom: 18,
        padding: 4,
        borderRadius: 999,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    feedTab: {
        minHeight: 36,
        minWidth: 96,
        paddingHorizontal: 16,
        borderRadius: 999,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
    },

    feedTabActive: {
        backgroundColor: colors.accent,
    },

    feedTabText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },

    feedTabTextActive: {
        color: colors.onAccent,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",

        marginTop: 4,
        marginBottom: 16,
    },

    sectionTitle: {
        ...type.label,
        color: colors.textTertiary,
    },

    trendingBadge: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    trendingText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 8,
        fontWeight: "600",
    },

    postsWrapper: {
        gap: 16,
        // Bleed post cards edge-to-edge (full width) by cancelling the
        // scrollContainer's horizontal padding for this section only.
        marginHorizontal: -18,
    },

    feedItem: {
        marginHorizontal: -18,
        marginBottom: 16,
    },

    nativeAdWrap: {
        marginTop: 16,
    },

    emptyState: {
        alignItems: "center",
        paddingVertical: 40,
        paddingHorizontal: 18,
    },

    emptyStateText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
        textAlign: "center",
    },

    footerLoader: {
        alignItems: "center",
        paddingVertical: 20,
    },

    endOfFeedText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    postCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.card,
        padding: 16,
        overflow: "hidden",
    },

    postCardShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
        backgroundColor: colors.accentSoft,
    },

    postTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },

    authorRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    voteRow: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        overflow: "hidden",
    },

    voteButton: {
        width: 32,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        overflow: "visible",
    },

    voteGlow: {
        position: "absolute",
        width: 28,
        height: 28,
        borderRadius: 14,
    },

    voteParticle: {
        position: "absolute",
        width: 5,
        height: 5,
        borderRadius: 999,
    },

    voteInfinityMark: {
        fontFamily: fonts.body,
        fontSize: 23,
        lineHeight: 26,
        fontWeight: "400",
    },

    voteCount: {
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        paddingHorizontal: 10,
        height: 30,
        textAlignVertical: "center",
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: colors.border,
    },

    postBottom: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 14,
    },

    actionsRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    actionBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
    },

    bottomActionText: {
        color: colors.textSecondary,
        fontSize: 11,
    },

    tagBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
    },

    avatarBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },

    avatarText: {
        color: colors.onAccent,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
    },

    authorName: {
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
    },

    authorNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },

    postTime: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        marginTop: 1,
    },

    postTitle: {
        color: colors.textTertiary,
        fontFamily: fonts.heading,
        fontSize: 15,
        lineHeight: 21,
        marginBottom: 7,
    },

    postDescription: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
    },
}));
