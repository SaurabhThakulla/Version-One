import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing, type } from "../theme";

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

    backgroundGlowLeft: {
        position: "absolute",
        left: -130,
        top: 300,
        width: 260,
        height: 260,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
    },

    backgroundGlowRight: {
        position: "absolute",
        right: -120,
        top: 520,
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

    adminOnboardingButton: {
        alignSelf: "flex-start",
        minHeight: 34,
        marginTop: 12,
        paddingHorizontal: 12,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
    },

    adminOnboardingButtonText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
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

    quickAction: {
        flex: 1,
        minHeight: 82,
        padding: 11,
        borderRadius: 20,
        backgroundColor: colors.homeCardSurface,
        justifyContent: "space-between",
    },

    quickActionIcon: {
        width: 36,
        height: 36,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    quickActionCopy: {
        marginTop: 8,
        minWidth: 0,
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

    quickActionSubtitle: {
        color: colors.textSecondary,
        fontSize: 9,
        marginTop: 2,
        lineHeight: 12,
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

    featureGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 12,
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

    featureCardFull: {
        width: "100%",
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

    nutritionFeatureCard: {
        minHeight: 218,
    },

    featureBadge: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: colors.accent,
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },

    featureBadgeText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "800",
    },

    featureBadgeDark: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: colors.overlaySoft,
    },

    featureBadgeDarkText: {
        color: colors.inverseText,
        fontSize: 11,
        fontWeight: "900",
    },

    workoutFeatureHeader: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 8,
        zIndex: 1,
    },

    workoutTopChip: {
        minHeight: 28,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        shadowColor: colors.accent,
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },

    workoutTopChipText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    workoutFeatureContent: {
        flex: 1,
        marginTop: 10,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        zIndex: 1,
    },


    workoutFeatureCopyBlock: {
        flex: 1,
        minWidth: 0,
        paddingRight: 6,
    },


    workoutFeatureTitle: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 21,
        lineHeight: 23,
        fontWeight: "900",
    },


    workoutFeatureSubtitle: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 15,
        marginTop: 7,
        maxWidth: 152,
    },

    workoutPillRow: {
        marginTop: 10,
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },

    workoutPill: {
        minHeight: 24,
        paddingHorizontal: 7,
        borderRadius: 999,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },

    workoutPillText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
    },

    workoutStartButton: {
        marginTop: 12,
        minHeight: 40,
        maxWidth: 160,
        borderRadius: 20,
        backgroundColor: colors.accent,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 9,
        paddingVertical: 7,
        gap: 10,
        shadowColor: colors.accent,
        shadowOpacity: 0.35,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 4,
    },


    workoutStartIcon: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: colors.accentBorder,
        alignItems: "center",
        justifyContent: "center",
        transform: [{ rotate: "45deg" }],
    },

    workoutStartButtonText: {
        flexShrink: 1,
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "800",
        textAlign: "center",
    },

    workoutIllustration: {
        width: 82,
        height: 136,
        marginRight: -8,
        marginBottom: -8,
    },


    workoutAthleteImage: {
        width: "100%",
        height: "100%",
    },

    featureButton: {
        alignSelf: "stretch",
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
    activityGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 12,
    },

    activityCard: {
        width: "48%",
        minHeight: 218,
        padding: 15,
        borderRadius: radii.card,
        backgroundColor: colors.homeCardSurface,
        justifyContent: "space-between",
        overflow: "hidden",
    },

    activityCardFull: {
        width: "100%",
    },

    activityHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        zIndex: 1,
    },

    activityIconBox: {
        width: 36,
        height: 36,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    activityTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 14,
    },

    stepsVisualRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginVertical: 8,
        zIndex: 1,
    },

    stepsRingWrap: {
        width: 80,
        alignItems: "center",
        justifyContent: "center",
    },

    stepsCopy: {
        flex: 1,
        alignItems: "flex-start",
    },

    stepsCopyLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    stepsCopyValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        fontWeight: "900",
        marginTop: 2,
    },

    stepsTargetText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        marginTop: 2,
    },

    stepsProgressTrack: {
        width: "100%",
        height: 7,
        borderRadius: 999,
        backgroundColor: colors.border,
        overflow: "hidden",
        marginTop: 10,
    },

    stepsProgressFill: {
        width: "48%",
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    waterVisualRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginVertical: 8,
        zIndex: 1,
    },

    activityBottleWrap: {
        width: 70,
        height: 112,
        alignItems: "center",
        justifyContent: "flex-end",
    },

    waterCopy: {
        flex: 1,
        alignItems: "flex-start",
    },

    waterValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        fontWeight: "900",
    },

    waterGoalText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        marginTop: 2,
    },

    waterProgressTrack: {
        width: "100%",
        height: 7,
        borderRadius: 999,
        backgroundColor: colors.border,
        overflow: "hidden",
        marginTop: 10,
    },

    waterProgressFill: {
        width: "48%",
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    activityFooter: {
        minHeight: 24,
        paddingTop: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        zIndex: 1,
    },

    activityMeta: {
        flex: 1,
        minWidth: 0,
        paddingRight: 4,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        fontWeight: "700",
    },

    progressCard: {
        marginTop: 16,
        paddingHorizontal: 18,
        paddingTop: 16,
        paddingBottom: 18,
        borderRadius: 24,
        backgroundColor: colors.homeCardSurface,
        overflow: "hidden",
    },

    progressGlow: {
        position: "absolute",
        left: 28,
        bottom: -46,
        width: 230,
        height: 150,
        borderRadius: 999,
        backgroundColor: colors.accentStrong,
    },

    cardTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: "500",
    },

    rangeTabs: {
        marginTop: 14,
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        padding: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },

    rangeTabActive: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    rangeTabActiveText: {
        color: colors.onAccent,
        fontSize: 11,
        fontWeight: "700",
    },

    rangeTabText: {
        paddingHorizontal: 10,
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: "500",
    },

    progressHeaderRow: {
        marginTop: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 14,
    },

    progressCopy: {
        flex: 1,
    },

    metricRow: {
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 10,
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

    progressPercentText: {
        color: colors.text,
        fontSize: 18,
        fontWeight: "700",
    },

    progressBarTrack: {
        width: "100%",
        height: 11,
        marginTop: 16,
        borderRadius: 999,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    progressBarFill: {
        width: "82%",
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    cardsRow: {
        marginTop: 16,
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 12,
    },

    workoutCard: {
        width: "48%",
        minHeight: 192,
        borderRadius: 26,
        overflow: "hidden",
    },

    workoutContent: {
        flex: 1,
        padding: 16,
        justifyContent: "space-between",
    },

    workoutTitle: {
        color: colors.onAccent,
        fontSize: 17,
        fontWeight: "700",
        marginBottom: 2,
    },

    workoutSubtitle: {
        color: colors.onAccent,
        fontSize: 12,
    },

    workoutIconWrap: {
        alignItems: "center",
        justifyContent: "center",
        marginVertical: 8,
    },

    darkCard: {
        width: "48%",
        minHeight: 192,
        padding: 16,
        borderRadius: 26,
        backgroundColor: colors.homeCardSurface,
        justifyContent: "space-between",
    },

    fullWidthCard: {
        width: "100%",
    },

    cardLabelRow: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 6,
    },

    cardLabelText: {
        color: colors.textSecondary,
        fontSize: 13,
    },

    stepsValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 13,
        fontWeight: "900",
        lineHeight: 15,
    },

    stepsGoal: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 9,
        fontWeight: "700",
        marginTop: 1,
    },

    waterCardBody: {
        alignItems: "center",
        justifyContent: "center",
        marginTop: 8,
        marginBottom: 14,
    },

    bottleNeck: {
        width: 18,
        height: 12,
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
        borderWidth: 2,
        borderBottomWidth: 0,
        borderColor: colors.accent,
    },

    bottleShell: {
        width: 48,
        height: 110,
        padding: 4,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
        justifyContent: "flex-end",
        overflow: "hidden",
    },

    bottleFill: {
        height: "50%",
        borderRadius: 10,
        backgroundColor: colors.accent,
    },

    bottleShine: {
        position: "absolute",
        left: 14,
        top: 16,
        width: 12,
        height: 72,
        borderRadius: 999,
        backgroundColor: colors.borderSoft,
    },

    waterMetaRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
    },

    waterMetaLabel: {
        color: colors.textSecondary,
        fontSize: 10,
    },

    waterMetaCurrent: {
        color: colors.accent,
        fontSize: 11,
        fontWeight: "700",
    },

    waterMetaDivider: {
        color: colors.textSecondary,
        fontSize: 10,
    },

    waterMetaGoal: {
        color: colors.textSecondary,
        fontSize: 10,
    },

    nutritionHeader: {
        flexDirection: "row",
        width: "100%",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 14,
    },

    nutritionCopy: {
        flex: 1,
        minWidth: 0,
    },

    nutritionTitle: {
        color: colors.text,
        fontSize: 18,
        fontWeight: "700",
        marginBottom: 4,
    },

    nutritionSubtitle: {
        color: colors.accent,
        fontSize: 12,
        lineHeight: 18,
    },

    avocadoWrap: {
        width: 54,
        height: 64,
        alignItems: "center",
        justifyContent: "center",
    },

    avocadoLeaf: {
        position: "absolute",
        top: 8,
        right: 20,
        width: 14,
        height: 10,
        borderTopLeftRadius: 10,
        borderBottomRightRadius: 10,
        backgroundColor: colors.success,
        transform: [{ rotate: "-32deg" }],
    },

    avocadoOuter: {
        width: 48,
        height: 58,
        borderRadius: 28,
        backgroundColor: colors.success,
        alignItems: "center",
        justifyContent: "center",
        transform: [{ rotate: "35deg" }],
    },

    avocadoInner: {
        width: 34,
        height: 42,
        borderRadius: 22,
        backgroundColor: colors.accentSecondary,
        alignItems: "center",
        justifyContent: "center",
    },

    avocadoPit: {
        width: 14,
        height: 14,
        borderRadius: 999,
        backgroundColor: colors.warning,
    },

    qrCard: {
        marginTop: 14,
        padding: 14,
        borderRadius: radii.card,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 12,
    },

    qrIconBox: {
        width: 56,
        height: 56,
        borderRadius: radii.input,
        backgroundColor: colors.accentSoft,
        alignItems: "center",
        justifyContent: "center",
    },

    qrCopy: {
        flex: 1,
        minWidth: 150,
    },

    qrTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
        marginBottom: 2,
    },

    qrSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 16,
    },

    actionButton: {
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "flex-start",
    },

    centeredActionButton: {
        alignSelf: "center",
    },

    nutritionButton: {
        alignSelf: "flex-start",
    },

    actionButtonDark: {
        backgroundColor: colors.inverseSurface,
    },

    actionButtonOutline: {
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: "transparent",
    },

    actionButtonAccent: {
        minHeight: 31,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.accentSoft,
    },

    actionButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "500",
    },

    actionButtonDarkText: {
        color: colors.inverseText,
    },

    actionButtonAccentText: {
        color: colors.accent,
        fontSize: 11,
        fontWeight: "600",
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

    overviewMessageIcon: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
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
    chartTabs: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        padding: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },

    chartTabActive: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: colors.accent,
    },

    chartTabActiveText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },

    chartTabText: {
        paddingHorizontal: 10,
        color: colors.textTertiary,
        fontFamily: fonts.label,
        fontSize: 12,
    },

    chartWrap: {
        marginTop: 12,
        width: "100%",
        alignSelf: "stretch",
    },

    daysRow: {
        marginTop: 8,
        flexDirection: "row",
        justifyContent: "space-between",
    },

    dayText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        textAlign: "center",
    },

    activeDayText: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        fontWeight: "700",
        textAlign: "center",
    },
}));
