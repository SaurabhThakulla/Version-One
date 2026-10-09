import { createThemedStyles } from "../theme";
import { fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: 164,
    },

    backgroundGlowTop: {
        position: "absolute",
        top: -110,
        left: -60,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
    },

    greetingBlock: {
        marginTop: 14,
    },

    greetingEyebrow: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        marginBottom: 4,
    },

    greetingTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        lineHeight: 22,
    },

    reviewOnboardingLink: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        marginTop: spacing.sm,
    },

    reviewOnboardingText: {
        color: colors.accent,
        fontFamily: fonts.label,
        fontSize: 13,
    },

    // The new-user shortcut into quick log, in the brand blue so it is the
    // first thing a new account notices.
    firstWorkoutCard: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radii.card,
        backgroundColor: colors.accent,
    },

    firstWorkoutIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255, 255, 255, 0.18)",
    },

    firstWorkoutCopy: {
        flex: 1,
        gap: 3,
    },

    firstWorkoutTitle: {
        color: colors.onAccent,
        fontFamily: fonts.heading,
        fontSize: 16,
    },

    firstWorkoutSubtitle: {
        color: "rgba(255, 255, 255, 0.85)",
        fontFamily: fonts.body,
        fontSize: 12,
    },

    heroCard: {
        marginTop: spacing.lg,
        padding: spacing.lg,
        borderRadius: radii.card,
        backgroundColor: colors.homeCardSurface,
        overflow: "hidden",
    },

    heroTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
    },

    heroCopy: {
        flex: 1,
        minWidth: 0,
    },

    heroEyebrow: {
        ...type.label,
        color: colors.accent,
        fontSize: 12,
        marginBottom: 8,
    },

    heroTitle: {
        ...type.display,
        color: colors.text,
    },

    heroSubtitle: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
        marginTop: 8,
        maxWidth: 220,
    },

    heroPercentText: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "900",
    },

    heroPercentLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.label,
        fontSize: 10,
        marginTop: 1,
        fontWeight: "700",
    },

    heroMetricRow: {
        marginTop: 18,
        flexDirection: "row",
        gap: 10,
    },

    infoChip: {
        flex: 1,
        minWidth: 0,
        minHeight: 52,
        paddingHorizontal: 14,
        borderRadius: radii.small,
        backgroundColor: colors.elevated,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    infoChipValue: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 10,
        fontWeight: "800",
        lineHeight: 16,
    },

    infoChipLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
        marginTop: 1,
    },

    heroProgressTrack: {
        marginTop: 16,
        height: 3,
        borderRadius: 999,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    heroProgressFill: {
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    quickActionRow: {
        marginTop: 14,
        flexDirection: "row",
        gap: 10,
    },

    homeErrorBanner: {
        marginTop: spacing.sm,
        padding: 12,
        borderRadius: radii.small,
        borderWidth: 1,
        borderColor: colors.warning,
        backgroundColor: colors.warningSoft,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    homeErrorIcon: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
    },
    homeErrorCopy: {
        flex: 1,
        minWidth: 0,
    },
    homeErrorTitle: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
    },
    homeErrorDetail: {
        marginTop: 2,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    homeRetryButton: {
        minWidth: 54,
        minHeight: 36,
        paddingHorizontal: 10,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
    },
    homeRetryText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    quickActionTitle: {
        color: colors.text,
        fontSize: 12,
        fontWeight: "800",
    },

    sectionHeaderRow: {
        marginTop: spacing.xxl,
        marginBottom: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    sectionHeading: {
        ...type.label,
        color: colors.textTertiary,
    },

    layoutToggle: {
        flexDirection: "row",
        alignItems: "center",
        padding: 3,
        gap: 2,
        borderRadius: radii.pill,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },

    layoutToggleOption: {
        minHeight: 30,
        paddingHorizontal: 9,
        borderRadius: radii.pill,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    },

    layoutToggleOptionActive: {
        backgroundColor: colors.accent,
    },

    layoutToggleText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    layoutToggleTextActive: {
        color: colors.onAccent,
    },

    planActivityRail: {
        marginHorizontal: -spacing.lg,
    },

    planActivityRailContent: {
        paddingHorizontal: spacing.lg,
        gap: 12,
    },

    planActivityRailCard: {
        flexShrink: 0,
    },

    planActivityList: {
        overflow: "visible",
    },

    planActivityListContent: {
        gap: 12,
    },

    planActivityListCard: {
        width: "100%",
        flexShrink: 0,
    },

    featureCard: {
        width: "48%",
        minHeight: 218,
        borderRadius: radii.card,
        padding: 16,
        justifyContent: "space-between",
        overflow: "hidden",
    },

    planActivitySurface: {
        backgroundColor: colors.homeCardSurface,
        shadowColor: colors.accent,
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
    },

    workoutFeatureCard: {
        minHeight: 218,
    },

    workoutGlow: {
        position: "absolute",
        top: -72,
        right: -68,
        width: 210,
        height: 210,
        borderRadius: 105,
        backgroundColor: colors.accentSoft,
    },

    workoutAthleteCardImage: {
        position: "absolute",
        right: -10,
        bottom: -8,
        width: 118,
        height: 158,
        opacity: 0.84,
    },

    nutritionRemainingCard: {
        minHeight: 218,
        borderRadius: radii.card,
        backgroundColor: colors.homeCardSurface,
        padding: 16,
        overflow: "hidden",
        shadowColor: colors.accent,
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
    },

    nutritionGlow: {
        position: "absolute",
        top: -70,
        right: -70,
        width: 210,
        height: 210,
        borderRadius: 105,
        backgroundColor: colors.accentSoft,
    },

    nutritionBowlImage: {
        position: "absolute",
        right: -38,
        top: 76,
        width: 132,
        height: 132,
        borderRadius: 66,
        opacity: 0.9,
    },


    // The map sits behind the card's text on the right, like the photos on
    // the Workout and Nutrition cards.


    nutritionCardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        zIndex: 2,
    },

    nutritionIconBox: {
        width: 30,
        height: 30,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    nutritionCardTitle: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 16,
    },

    nutritionDivider: {
        height: 0,
        marginTop: 9,
        marginBottom: 12,
        zIndex: 2,
    },

    nutritionRemainingCopy: {
        zIndex: 2,
        maxWidth: 132,
    },

    nutritionRemainingValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 24,
        lineHeight: 28,
    },

    nutritionRemainingUnit: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 15,
        marginTop: 3,
    },

    nutritionDiaryButton: {
        marginTop: "auto",
        width: 132,
        minHeight: 40,
        borderRadius: 20,
        backgroundColor: colors.accent,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        paddingHorizontal: 8,
        gap: 8,
        zIndex: 2,
        shadowColor: colors.accent,
        shadowOpacity: 0.32,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },

    nutritionDiaryButtonIcon: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: colors.accentBorder,
        alignItems: "center",
        justifyContent: "center",
    },

    nutritionDiaryButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "800",
    },














    // Same segmented control as the Activity screen's mode selector, scaled down.






    cardTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: "500",
    },

    metricValue: {
        color: colors.accent,
        fontSize: 54,
        lineHeight: 60,
        fontWeight: "800",
    },

    metricLabel: {
        marginBottom: 10,
        color: colors.textSecondary,
        fontSize: 12,
    },

    progressRingCenter: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },

    chartCard: {
        marginTop: 16,
        padding: 16,
        borderRadius: radii.card,
        backgroundColor: colors.homeCardSurface,
        minHeight: 320,
        overflow: "hidden",
    },

    chartHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 12,
    },

    chartTitle: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },


    overviewBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.borderStrong,
    },

    overviewBadgeText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },

    overviewMessagesScroll: {
        marginTop: 12,
        flexGrow: 0,
    },

    overviewMessages: {
        gap: 10,
        paddingBottom: 4,
    },

    challengeGroup: {
        gap: 8,
    },

    challengeGroupHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    challengeGroupLabel: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.6,
        textTransform: "uppercase",
    },

    challengeGroupResetTime: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },

    challengeCollectButton: {
        minWidth: 92,
        minHeight: 34,
        paddingHorizontal: 10,
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },

    challengeCollectButtonDisabled: {
        backgroundColor: colors.elevated,
        opacity: 0.6,
    },

    challengeCollectText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 12.5,
    },

    challengeCollectTextDisabled: {
        color: colors.textMuted,
    },

    challengeClaimed: {
        minWidth: 92,
        minHeight: 34,
        alignItems: "center",
        justifyContent: "center",
    },

    overviewMessageRow: {
        borderRadius: radii.input,
        backgroundColor: colors.elevated,
        flexDirection: "row",
        alignItems: "stretch",
        overflow: "hidden",
    },

    overviewMessageAccent: {
        width: 3,
        backgroundColor: colors.accent,
    },

    overviewMessageInner: {
        flex: 1,
        minHeight: 74,
        padding: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
    },

    overviewMessageCopy: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },

    overviewMessageTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13.5,
    },

    overviewMessageDetail: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },

    overviewMessageBarTrack: {
        height: 3,
        borderRadius: 999,
        backgroundColor: colors.border,
        overflow: "hidden",
        marginTop: 2,
    },

    overviewMessageBarFill: {
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

}));


