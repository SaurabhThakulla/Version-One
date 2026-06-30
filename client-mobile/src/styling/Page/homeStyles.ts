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

    heroCard: {
        marginTop: spacing.lg,
        padding: spacing.lg,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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

    sectionHint: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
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

    featureCard: {
        width: "48%",
        minHeight: 218,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        padding: 16,
        justifyContent: "space-between",
        overflow: "hidden",
    },

    featureCardFull: {
        width: "100%",
    },

    planActivitySurface: {
        backgroundColor: colors.card,
        borderColor: colors.homeCardBorder,
        shadowColor: colors.accent,
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
    },

    planActivityBlobOne: {
        position: "absolute",
        top: -54,
        right: 40,
        width: 148,
        height: 148,
        borderRadius: 74,
        backgroundColor: colors.accentSoft,
        opacity: 0.82,
    },

    planActivityBlobTwo: {
        position: "absolute",
        right: -16,
        bottom: 6,
        width: 148,
        height: 132,
        borderRadius: 100,
        backgroundColor: colors.accentStrong,
        opacity: 0.72,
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

    workoutCardBlobOne: {
        position: "absolute",
        top: -54,
        right: 40,
        width: 148,
        height: 148,
        borderRadius: 74,
        backgroundColor: colors.accentSoft,
        opacity: 0.82,
    },

    workoutCardBlobTwo: {
        position: "absolute",
        right: -16,
        bottom: 6,
        width: 148,
        height: 132,
        borderRadius: 70,
        backgroundColor: colors.accentStrong,
        opacity: 0.72,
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
        height: 40,
        maxWidth: 160,
        borderRadius: 20,
        backgroundColor: colors.accent,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 9,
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
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "800",
    },

    workoutIllustration: {
        width: 82,
        height: 136,
        marginRight: -8,
        marginBottom: -8,
    },

    workoutKcalChip: {
        position: "absolute",
        top: 6,
        right: 2,
        minHeight: 25,
        paddingHorizontal: 9,
        borderRadius: 999,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 4,
        shadowColor: colors.accent,
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },

    workoutKcalChipText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    workoutHead: {
        position: "absolute",
        top: 32,
        left: 38,
        width: 19,
        height: 21,
        borderRadius: 10,
        backgroundColor: colors.warning,
        zIndex: 3,
    },

    workoutTorso: {
        position: "absolute",
        top: 51,
        left: 31,
        width: 30,
        height: 38,
        borderRadius: 14,
        backgroundColor: colors.elevated,
        borderWidth: 2,
        borderColor: colors.textMuted,
        transform: [{ rotate: "15deg" }],
        zIndex: 2,
    },

    workoutArmLeft: {
        position: "absolute",
        top: 60,
        left: 18,
        width: 27,
        height: 7,
        borderRadius: 8,
        backgroundColor: colors.warning,
        transform: [{ rotate: "-34deg" }],
        zIndex: 3,
    },

    workoutArmRight: {
        position: "absolute",
        top: 73,
        left: 52,
        width: 29,
        height: 7,
        borderRadius: 8,
        backgroundColor: colors.warning,
        transform: [{ rotate: "35deg" }],
        zIndex: 3,
    },

    workoutBall: {
        position: "absolute",
        top: 78,
        left: 40,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.borderStrong,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 4,
    },

    workoutLegLeft: {
        position: "absolute",
        top: 89,
        left: 28,
        width: 36,
        height: 10,
        borderRadius: 8,
        backgroundColor: colors.textSecondary,
        transform: [{ rotate: "22deg" }],
        zIndex: 1,
    },

    workoutLegRight: {
        position: "absolute",
        top: 99,
        left: 48,
        width: 34,
        height: 10,
        borderRadius: 8,
        backgroundColor: colors.textSecondary,
        transform: [{ rotate: "62deg" }],
        zIndex: 1,
    },

    workoutShoeLeft: {
        position: "absolute",
        bottom: 9,
        left: 18,
        width: 23,
        height: 8,
        borderRadius: 8,
        backgroundColor: colors.text,
        transform: [{ rotate: "-8deg" }],
    },

    workoutShoeRight: {
        position: "absolute",
        bottom: 8,
        right: -2,
        width: 23,
        height: 8,
        borderRadius: 8,
        backgroundColor: colors.text,
        transform: [{ rotate: "5deg" }],
    },

    featureButton: {
        alignSelf: "stretch",
    },

    nutritionFeatureTop: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },

    nutritionFeatureCopy: {
        alignItems: "flex-start",
    },

    nutritionFeatureValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 15,
        lineHeight: 32,
        fontWeight: "500",
    },

    nutritionFeatureLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        fontWeight: "700",
    },

    macroStrip: {
        flexDirection: "row",
        height: 3,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: colors.border,
        marginBottom: 14,
        marginTop: 14,
    },

    macroStripPart: {
        height: "100%",
    },

    macroProtein: {
        width: "34%",
        backgroundColor: colors.accent,
    },

    macroCarbs: {
        width: "36%",
        backgroundColor: colors.accent,
        opacity: 0.72,
    },

    macroFats: {
        width: "30%",
        backgroundColor: colors.accent,
        opacity: 0.44,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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

    stepsMiniWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        marginVertical: 8,
        zIndex: 1,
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
        width: 62,
        height: 104,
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
        borderTopWidth: 1,
        borderTopColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        zIndex: 1,
    },

    activityMeta: {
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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

    stepsContent: {
        flex: 1,
        width: "100%",
        alignItems: "center",
        justifyContent: "space-between",
    },

    stepsRingWrap: {
        alignItems: "center",
        justifyContent: "center",
        marginTop: 6,
        marginBottom: 10,
    },

    stepsValue: {
        color: colors.text,
        fontSize: 18,
        fontWeight: "700",
    },

    stepsGoal: {
        color: colors.textSecondary,
        fontSize: 10,
        marginTop: 2,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
        backgroundColor: colors.card,
        height: 320,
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
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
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
