import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({

    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    scrollContainer: {
        paddingTop: 16,
        paddingHorizontal: 0,
        paddingBottom: 120,
    },

    profileSocialGroup: {
        marginBottom: 0,
    },

    heroCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 10,
        marginBottom: 12,
        overflow: "hidden",
    },

    heroShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
        backgroundColor: colors.accentSoft,
    },

    heroGlow: {
        position: "absolute",
        top: -60,
        right: -60,
        width: 180,
        height: 180,
        borderRadius: 999,
        backgroundColor: "transparent",
    },

    eyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
    },

    heroHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 16,
    },

    settingsButton: {
        width: 36,
        height: 36,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    profileRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
    },

    avatar: {
        width: 64,
        height: 64,
        borderRadius: radii.input,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },

    avatarText: {
        color: colors.onAccent,
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "800",
    },

    profileInfo: {
        flex: 1,
    },

    profileName: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
    },

    profileNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 8,
    },

    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: 6,
    },

    badge: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },

    badgeText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "600",
    },

    tasksDone: {
        color: colors.success,
        fontSize: 11,
    },

    xpWrap: {
        marginBottom: 12,
        paddingHorizontal: 12,
    },

    followStats: {
        marginTop: -12,
        minHeight: 62,
        marginBottom: 12,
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

    rankingSection: {
        marginBottom: 12,
        paddingTop: 10,
        paddingBottom: 12,
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    rankingTitle: {
        marginBottom: 9,
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textAlign: "center",
        textTransform: "uppercase",
        letterSpacing: 0.7,
    },

    rankingStats: {
        minHeight: 54,
        flexDirection: "row",
        alignItems: "center",
    },

    rankingStat: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
    },

    rankingDivider: {
        width: 1,
        height: 34,
        backgroundColor: colors.border,
    },

    rankingValue: {
        color: colors.accent,
        fontFamily: fonts.heading,
        fontSize: 18,
    },

    rankingLabel: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    rankingScore: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    xpLabel: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 6,
    },

    xpText: {
        color: colors.success,
        fontSize: 10,
    },

    xpValue: {
        color: colors.success,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "700",
    },

    xpTrack: {
        height: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        overflow: "hidden",
        backgroundColor: colors.borderSoft,
    },

    xpFill: {
        width: "62%",
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.success,
    },

    miniGrid: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 12,
    },

    miniCard: {
        width: "48%",
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
    },

    streakLabelRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 8,
    },

    streakLabelText: {
        marginBottom: 0,
    },

    streakInfoRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 12,
        paddingVertical: 10,
    },

    streakInfoIcon: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    streakInfoCopy: {
        flex: 1,
    },

    streakInfoTitle: {
        color: colors.text,
        fontSize: 14,
        fontWeight: "700",
    },

    streakInfoBody: {
        marginTop: 2,
        color: colors.textMuted,
        fontSize: 12,
        lineHeight: 17,
    },

    streakInfoButton: {
        marginTop: 14,
        minHeight: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },

    streakInfoButtonText: {
        color: colors.onAccent,
        fontSize: 15,
        fontWeight: "700",
    },

    cardLabel: {
        color: colors.success,
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
        marginBottom: 8,
    },

    cardValue: {
        color: colors.text,
        fontSize: 32,
        fontWeight: "800",
        marginBottom: 10,
    },

    miniTrack: {
        height: 4,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: colors.borderSoft,
        marginBottom: 6,
    },

    miniFill: {
        width: "70%",
        height: "100%",
        backgroundColor: colors.accent,
    },

    subText: {
        color: colors.success,
        fontSize: 10,
    },

    detailCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: spacing.lg,
        marginBottom: 12,
        overflow: "hidden",
    },

    detailHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 12,
        marginBottom: 8,
    },

    detailTitle: {
        color: colors.text,
        fontSize: 16,
        fontWeight: "800",
    },

    detailSubtitle: {
        color: colors.textSecondary,
        fontSize: 11,
        marginTop: 3,
    },

    detailHeaderActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    detailBadge: {
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: colors.surfaceMuted,
    },

    collapseCardButton: {
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },

    detailBadgeText: {
        fontSize: 10,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    detailChartWrap: {
        alignItems: "center",
        marginTop: 8,
        marginBottom: 4,
    },

    radarEmpty: {
        height: 200,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: 24,
    },

    radarEmptyText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },

    /** Says why the workout web is at rest, under a web that is still drawn. */
    radarEmptyCaption: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
        marginTop: 8,
        paddingHorizontal: 24,
    },

    detailDateSelector: {
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginTop: 8,
        paddingHorizontal: 14,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    detailDateSelectorText: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        textAlign: "center",
    },
    moreDetailsPremiumPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    moreDetailsPremiumPillText: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "900",
        textTransform: "uppercase",
    },
    timeframeModalRoot: {
        flex: 1,
        justifyContent: "flex-end",
        backgroundColor: colors.overlay,
    },

    timeframeBackdrop: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },

    timeframeSheet: {
        width: "100%",
        maxHeight: "76%",
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.lg,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: colors.border,
        backgroundColor: colors.homeCardSurface,
    },

    timeframeHandle: {
        alignSelf: "center",
        width: 42,
        height: 4,
        marginBottom: 18,
        borderRadius: 999,
        backgroundColor: colors.inactive,
    },

    timeframeSheetTitle: {
        marginBottom: 12,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },

    timeframeOptionsScroll: {
        flexGrow: 0,
    },

    timeframeOptionsContent: {
        paddingBottom: spacing.sm,
    },

    timeframeOption: {
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 8,
        paddingHorizontal: 14,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    timeframeOptionSelected: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    timeframeOptionText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
    },

    timeframeOptionTextSelected: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
    },

    premiumTimeframeOptionLocked: {
        opacity: 0.72,
    },

    premiumTimeframeOptionRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    premiumTimeframePill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    premiumTimeframePillText: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    workoutRadarSection: {
        marginTop: 6,
        marginBottom: 2,
    },

    workoutRadarWrap: {
        alignItems: "center",
    },

    workoutRadarLegend: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: 11,
        marginTop: -7,
        marginBottom: 8,
        paddingHorizontal: 8,
    },

    workoutRadarLegendItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    workoutRadarLegendDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
    },

    workoutRadarLegendTarget: {
        width: 16,
        height: 7,
        borderTopWidth: 2,
        borderStyle: "dashed",
        borderColor: colors.textMuted,
    },

    workoutRadarLegendText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    workoutWarning: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        marginBottom: 18,
        paddingHorizontal: 12,
        paddingVertical: 11,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },

    workoutWarningIcon: {
        width: 32,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 10,
        backgroundColor: colors.homeCardSurface,
    },

    workoutWarningCopy: {
        flex: 1,
    },

    workoutWarningTitle: {
        color: colors.danger,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textTransform: "uppercase",
        letterSpacing: 0.4,
    },

    workoutWarningText: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 15,
    },

    workoutMetricHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
    },

    workoutMetricPillOver: {
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },

    workoutMetricLabelOver: {
        color: colors.danger,
    },

    workoutMetricValueOver: {
        color: colors.danger,
    },

    workoutMetricTarget: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    workoutMetricTargetOver: {
        color: colors.danger,
    },

    metricGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },

    metricPill: {
        width: "48%",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
        paddingHorizontal: 10,
        paddingVertical: 9,
    },

    metricGoalText: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    metricGoalTextOver: {
        color: colors.danger,
    },

    // Sits under the tile's existing readout rather than replacing any of it:
    // the number says how much, the bar says how much of the way there.
    metricBarTrack: {
        marginTop: 6,
        height: 6,
        borderRadius: 999,
        backgroundColor: colors.borderSoft,
        overflow: "hidden",
    },

    metricBarFill: {
        height: "100%",
        borderRadius: 999,
    },

    // Drawn after the fill so it stays visible on a bar that has run past it —
    // which is the case where knowing where the goal was matters most.
    metricBarGoal: {
        position: "absolute",
        top: 0,
        width: 1.5,
        height: "100%",
        backgroundColor: colors.textMuted,
    },

    metricPillInspected: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    metricLabel: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: "700",
        textTransform: "uppercase",
    },

    // The reading, not the caption — it carries the full text colour so it is
    // the first thing the eye lands on inside the tile.
    metricValue: {
        color: colors.text,
        fontSize: 15,
        fontWeight: "700",
    },

    metricValueRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 5,
        marginTop: 4,
    },

    metricValueContext: {
        flexShrink: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
        textTransform: "lowercase",
    },

    moreDetailsButton: {
        minHeight: 42,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        marginTop: 12,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    moreDetailsButtonText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "800",
    },

    chartCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
        marginBottom: 12,
    },

    chartHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 20,
    },

    chartTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: "700",
    },

    chartSub: {
        color: colors.success,
        fontSize: 11,
    },

    auraActivitySubtitle: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    auraActivityTabs: {
        flexDirection: "row",
        gap: 6,
        marginBottom: 14,
    },

    auraActivityTab: {
        flex: 1,
        minHeight: 34,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        paddingHorizontal: 5,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    auraActivityTabSelected: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accent,
    },

    auraActivityTabText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "800",
    },

    auraActivityTabTextSelected: {
        color: colors.onAccent,
    },

    auraActivityTabTextLocked: {
        color: colors.warning,
    },

    auraActivityUnavailable: {
        minHeight: 142,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: radii.input,
        backgroundColor: colors.surfaceMuted,
    },

    auraActivityUnavailableText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },

    bars: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        height: 140,
        gap: 6,
    },

    barWrap: {
        flex: 1,
        alignItems: "center",
        gap: 6,
    },

    barTrack: {
        flex: 1,
        width: "100%",
        backgroundColor: colors.borderSoft,
        borderRadius: 6,
        justifyContent: "flex-end",
        overflow: "hidden",
    },

    barFill: {
        width: "100%",
        backgroundColor: colors.accent,
        borderRadius: 6,
    },

    activeBarFill: {
        backgroundColor: colors.accent,
    },

    barValue: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "700",
    },

    barDay: {
        color: colors.success,
        fontSize: 9,
    },

    activeBarText: {
        color: colors.accent,
    },

    postsCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
    },

    postsHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 14,
    },

    postsTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: "700",
    },

    postsCount: {
        color: colors.textSecondary,
        fontSize: 11,
    },

    settingsFeedList: {
        gap: 16,
        marginHorizontal: -spacing.lg,
    },

    settingsFeedHeader: {
        paddingHorizontal: spacing.lg,
    },

    settingsFeedItem: {
        backgroundColor: "transparent",
    },

    settingsFeedActions: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 8,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.card,
    },

    emptyText: {
        color: colors.textSecondary,
        textAlign: "center",
        paddingVertical: 20,
    },

    postItem: {
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },

    postTopRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
    },

    postBadges: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },

    postTag: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },

    postTagText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
    },

    editedTag: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },

    editedTagText: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
    },

    dietTag: {
        backgroundColor: colors.accentSoft,
        borderColor: colors.accentStrong,
    },

    dietTagText: {
        color: colors.accent,
    },

    postTime: {
        color: colors.textSecondary,
        fontSize: 10,
    },

    postTitle: {
        color: colors.text,
        fontSize: 13,
        fontWeight: "600",
        lineHeight: 20,
        marginBottom: 6,
    },

    postDescription: {
        color: colors.textSecondary,
        fontSize: 11,
        lineHeight: 17,
        marginBottom: 8,
    },

    postMeta: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    postActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    postActionButton: {
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },

    postActionText: {
        color: colors.accent,
        fontSize: 10,
        fontWeight: "800",
    },

    deletePostButton: {
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },

    deletePostText: {
        color: colors.danger,
    },

    votes: {
        color: colors.accent,
        fontSize: 10,
    },

    metaText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    modalBackdrop: {
        flex: 1,
        backgroundColor: colors.overlay,
        justifyContent: "center",
        padding: spacing.lg,
    },

    editModalCard: {
        width: "100%",
        maxWidth: 520,
        alignSelf: "center",
        backgroundColor: colors.homeCardSurface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 18,
    },

    confirmModalCard: {
        width: "100%",
        maxWidth: 420,
        alignSelf: "center",
        backgroundColor: colors.homeCardSurface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 18,
    },

    editProfileBackdrop: {
        justifyContent: "flex-end",
        paddingHorizontal: 0,
        paddingTop: 54,
        paddingBottom: 0,
    },

    editProfileCard: {
        width: "100%",
        maxHeight: "94%",
        alignSelf: "stretch",
        overflow: "hidden",
        backgroundColor: colors.card,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: colors.border,
        paddingTop: 10,
        shadowColor: "#000",
        shadowOpacity: 0.34,
        shadowRadius: 30,
        shadowOffset: { width: 0, height: -10 },
        elevation: 18,
    },

    editProfileHandle: {
        width: 44,
        height: 4,
        alignSelf: "center",
        marginBottom: 12,
        borderRadius: 999,
        backgroundColor: colors.inactive,
    },

    editProfileTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "900",
    },

    editProfileHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingHorizontal: 18,
        paddingBottom: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSoft,
    },

    settingsDetailCard: {
        width: "100%",
        maxHeight: "86%",
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 18,
    },

    settingsDetailHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 14,
    },

    settingsDetailCopy: {
        flex: 1,
    },

    settingsDetailTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "800",
    },

    settingsDetailSubtitle: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    settingsDetailScroll: {
        paddingBottom: 2,
    },

    activityBackButton: {
        alignSelf: "flex-start",
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        marginBottom: 12,
        paddingHorizontal: 10,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    activityBackText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "800",
    },

    activityState: {
        minHeight: 120,
        alignItems: "center",
        justifyContent: "center",
    },

    activityStateText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 20,
        textAlign: "center",
        paddingVertical: 28,
    },

    editProfileSubtitle: {
        marginTop: 2,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    editProfileCloseButton: {
        width: 38,
        height: 38,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    editProfileCloseButtonDisabled: {
        opacity: 0.5,
    },

    editProfileScroll: {
        paddingHorizontal: 18,
        paddingTop: 14,
        paddingBottom: 20,
    },

    editPreviewCard: {
        overflow: "hidden",
        marginBottom: 18,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.surfaceMuted,
    },

    editPreviewBanner: {
        minHeight: 14,
        justifyContent: "flex-end",
        backgroundColor: colors.elevated,
    },

    editPreviewBannerImage: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        width: "100%",
        height: "100%",
        opacity: 0.9,
    },

    editPreviewBannerEmpty: {
        flex: 1,
        minHeight: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    editPreviewScrim: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.overlaySoft,
        opacity: 0.58,
    },

    editPreviewTopRow: {
        position: "absolute",
        top: 12,
        left: 12,
        right: 12,
        zIndex: 2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },

    editPreviewPill: {
        maxWidth: "48%",
        minHeight: 28,
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 1,
        gap: 5,
        paddingHorizontal: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.22)",
        backgroundColor: "rgba(0, 0, 0, 0.48)",
    },

    editPreviewPillText: {
        flexShrink: 1,
        color: "#FFFFFF",
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
    },

    editPreviewBody: {
        zIndex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 14,
        paddingTop: 50,
        paddingBottom: 12,
    },

    editPreviewAvatarWrap: {
        padding: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.warning,
        backgroundColor: "rgba(0, 0, 0, 0.58)",
    },

    editPreviewCopy: {
        flex: 1,
        minWidth: 0,
    },

    editPreviewName: {
        color: "#FFFFFF",
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "900",
    },

    editPreviewMeta: {
        marginTop: 2,
        color: "rgba(255, 255, 255, 0.76)",
        fontFamily: fonts.body,
        fontSize: 11,
    },

    editPreviewStatRow: {
        flexDirection: "row",
        gap: 8,
        marginTop: 9,
    },

    editPreviewStat: {
        minWidth: 76,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.18)",
        backgroundColor: "rgba(0, 0, 0, 0.42)",
        paddingHorizontal: 9,
        paddingVertical: 7,
    },

    editPreviewStatValue: {
        color: "#FFFFFF",
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "900",
    },

    editPreviewStatLabel: {
        marginTop: 1,
        color: colors.warning,
        fontFamily: fonts.label,
        fontSize: 9,
        textTransform: "uppercase",
    },

    editModalTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "800",
        marginBottom: 10,
    },

    editFieldLabel: {
        marginBottom: 6,
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "800",
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },

    editInput: {
        minHeight: 52,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.elevated,
        color: colors.text,
        fontFamily: fonts.body,
        paddingHorizontal: 14,
        paddingVertical: 13,
        fontSize: 15,
        marginBottom: 12,
    },

    editTagSelector: {
        marginBottom: 12,
    },

    // Read-only field (e.g. email) — looks like an input but isn't editable.
    editReadonlyField: {
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: 14,
        paddingVertical: 13,
        marginBottom: 12,
        opacity: 0.8,
    },

    editReadonlyText: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 15,
    },

    editTextArea: {
        minHeight: 110,
        lineHeight: 18,
    },

    uploadButtonRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
        marginBottom: 18,
    },

    removeAvatarButton: {
        flex: 1,
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 9,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },

    removeAvatarButtonDisabled: {
        opacity: 0.45,
    },

    removeAvatarButtonText: {
        color: colors.danger,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "900",
    },

    removeAvatarConfirmIcon: {
        width: 48,
        height: 48,
        marginBottom: 12,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },

    editFieldGroup: {
        marginBottom: 6,
    },

    editProfileSectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 14,
        fontWeight: "800",
    },

    editProfileSectionSubtitle: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 16,
    },

    customizationSection: {
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.borderSoft,
    },

    customizationHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 10,
    },

    customizationHeaderCopy: {
        flex: 1,
    },

    collectionCountPill: {
        minWidth: 48,
        minHeight: 30,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: 9,
    },

    collectionCountText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "900",
    },

    catalogRow: {
        gap: 10,
        paddingRight: 18,
        paddingBottom: 4,
    },

    catalogItem: {
        width: 88,
        minHeight: 126,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        padding: 9,
        alignItems: "center",
        justifyContent: "space-between",
    },

    catalogItemSelected: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    catalogItemDisabled: {
        opacity: 0.56,
    },

    catalogThumb: {
        width: 56,
        height: 56,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    catalogEmptyThumb: {
        width: 56,
        height: 56,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },

    catalogImage: {
        width: "86%",
        height: "86%",
    },

    catalogItemText: {
        width: "100%",
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textAlign: "center",
    },

    catalogActionPill: {
        minHeight: 24,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "stretch",
        marginTop: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: 8,
    },

    catalogActionPillActive: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accent,
    },

    catalogActionText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    catalogActionTextActive: {
        color: colors.onAccent,
    },

    clearStyleButton: {
        minHeight: 58,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        padding: 11,
    },

    clearStyleButtonActive: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    clearStyleIcon: {
        width: 36,
        height: 36,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },

    clearStyleCopy: {
        flex: 1,
    },

    clearStyleTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "800",
    },

    clearStyleSubtitle: {
        marginTop: 2,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
    },

    clearStyleActionText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    catalogLoadingRow: {
        minHeight: 42,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 8,
    },

    catalogLoadingText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    bannerCatalogRow: {
        gap: 10,
        paddingRight: 18,
        paddingBottom: 4,
    },

    bannerCatalogItem: {
        width: 172,
        minHeight: 172,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        padding: 9,
    },

    bannerCatalogPreview: {
        height: 78,
        overflow: "hidden",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },

    bannerCatalogImage: {
        width: "100%",
        height: "100%",
    },

    bannerCatalogEmpty: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },

    catalogActiveBadge: {
        position: "absolute",
        right: 7,
        top: 7,
        minHeight: 22,
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        borderRadius: 999,
        backgroundColor: colors.accent,
        paddingHorizontal: 7,
    },

    catalogActiveBadgeText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    bannerCatalogTitle: {
        marginTop: 9,
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "800",
    },

    bannerCatalogSubtitle: {
        minHeight: 34,
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 16,
    },

    catalogEmptyState: {
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },

    catalogEmptyText: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    editActions: {
        flexDirection: "row",
        gap: 10,
        marginTop: 16,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },

    editProfileActions: {
        marginTop: 0,
        paddingHorizontal: 18,
        paddingTop: 12,
        paddingBottom: 18,
        borderTopColor: colors.borderSoft,
        backgroundColor: colors.card,
    },

    cancelEditButton: {
        flex: 1,
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: 16,
    },

    cancelEditText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "800",
    },

    saveEditButton: {
        flex: 1.5,
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 12,
        backgroundColor: colors.accent,
        paddingHorizontal: 16,
    },

    saveEditButtonDisabled: {
        opacity: 0.6,
    },

    saveEditText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "900",
        letterSpacing: 0.2,
    },

    deleteConfirmText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 20,
        marginBottom: 12,
    },

    deleteConfirmTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "800",
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },

    confirmDeleteButton: {
        flex: 1,
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 14,
        backgroundColor: colors.danger,
        paddingHorizontal: 16,
    },

    confirmDeleteText: {
        color: colors.onDanger,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "800",
    },

    settingsModalRoot: {
        flex: 1,
        backgroundColor: colors.card,
    },

    settingsBackdropPressable: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },

    settingsSheet: {
        flex: 1,
        backgroundColor: colors.card,
    },

    settingsHandle: {
        alignSelf: "center",
        width: 44,
        height: 4,
        borderRadius: 999,
        backgroundColor: colors.textSecondary,
        marginBottom: 16,
    },

    settingsSheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 52,
        paddingHorizontal: 6,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSoft,
    },

    settingsHeaderBackButton: {
        width: 42,
        height: 42,
        alignItems: "center",
        justifyContent: "center",
    },

    settingsSheetTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 21,
        fontWeight: "800",
    },

    settingsSheetSubtitle: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    settingsSearchBar: {
        minHeight: 38,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 10,
        marginHorizontal: spacing.lg,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: colors.borderSoft,
    },

    settingsSearchInput: {
        flex: 1,
        minHeight: 38,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
        paddingVertical: 0,
    },

    settingsEmptySearchText: {
        marginTop: 28,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        textAlign: "center",
    },

    settingsContent: {
        paddingHorizontal: spacing.lg,
        paddingBottom: 40,
    },

    settingsSectionTitle: {
        marginTop: 24,
        marginBottom: 5,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "800",
    },

    settingsAction: {
        minHeight: 54,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSoft,
        backgroundColor: colors.card,
    },

    settingsActionIcon: {
        width: 30,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
    },

    settingsActionCopy: {
        flex: 1,
    },

    settingsActionTitle: {
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
    },

    settingsActionSubtitle: {
        marginTop: 3,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    settingsTestAction: {
        alignSelf: "flex-start",
        marginTop: 7,
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    logoutAction: {
        borderBottomColor: colors.borderSoft,
        backgroundColor: colors.card,
    },

    logoutActionIcon: {
        backgroundColor: "transparent",
    },

    logoutActionTitle: {
        color: colors.danger,
    },

}));
