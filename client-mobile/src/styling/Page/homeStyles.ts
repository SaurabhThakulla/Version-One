import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing, type } from "../theme";

export const styles = StyleSheet.create({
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
        backgroundColor: "rgba(30, 70, 126, 0.28)",
    },

    backgroundGlowLeft: {
        position: "absolute",
        left: -130,
        top: 300,
        width: 260,
        height: 260,
        borderRadius: 999,
        backgroundColor: "rgba(184, 248, 79, 0.10)",
    },

    backgroundGlowRight: {
        position: "absolute",
        right: -120,
        top: 520,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: "rgba(96, 160, 255, 0.12)",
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
        borderColor: colors.border,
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
        borderColor: colors.border,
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
        borderColor: "rgba(97, 123, 170, 0.20)",
        backgroundColor: "#0D1527",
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
        color: "#F5F7FF",
        fontSize: 12,
        fontWeight: "800",
    },

    quickActionSubtitle: {
        color: "#8F9DB9",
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

    workoutFeatureCard: {
        backgroundColor: colors.accent,
    },

    nutritionFeatureCard: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    featureBadge: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.06)",
    },

    featureBadgeText: {
        color: colors.textTertiary,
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
        backgroundColor: "rgba(11, 20, 8, 0.14)",
    },

    featureBadgeDarkText: {
        color: "#15210C",
        fontSize: 11,
        fontWeight: "900",
    },

    workoutFeatureBody: {
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        marginVertical: 6,
    },

    workoutFeatureTitle: {
        color: "#111A09",
        fontSize: 21,
        fontWeight: "900",
        textAlign: "center",
    },

    workoutFeatureSubtitle: {
        color: "rgba(16, 23, 10, 0.78)",
        fontSize: 12,
        textAlign: "center",
        lineHeight: 16,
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
        minHeight: 188,
        padding: 15,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        justifyContent: "space-between",
    },

    activityCardFull: {
        width: "100%",
    },

    activityHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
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
    },

    waterVisualRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginVertical: 8,
    },

    activityBottleWrap: {
        width: 54,
        alignItems: "center",
        justifyContent: "center",
    },

    activityBottleNeck: {
        width: 16,
        height: 10,
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
        borderWidth: 2,
        borderBottomWidth: 0,
        borderColor: colors.accent,
    },

    activityBottleShell: {
        width: 42,
        height: 76,
        padding: 4,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
        justifyContent: "flex-end",
        overflow: "hidden",
    },

    activityBottleFill: {
        height: "48%",
        borderRadius: 10,
        backgroundColor: colors.accent,
    },

    activityBottleShine: {
        position: "absolute",
        left: 12,
        top: 12,
        width: 9,
        height: 48,
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.18)",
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
        borderColor: "rgba(97, 123, 170, 0.28)",
        backgroundColor: "#0D1527",
        overflow: "hidden",
    },

    progressGlow: {
        position: "absolute",
        left: 28,
        bottom: -46,
        width: 230,
        height: 150,
        borderRadius: 999,
        backgroundColor: "rgba(184, 248, 79, 0.16)",
    },

    cardTitle: {
        color: "#F0F4FF",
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
        borderColor: "#2B3A59",
        backgroundColor: "#101C35",
    },

    rangeTabActive: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: "#B8F84F",
    },

    rangeTabActiveText: {
        color: "#0F1808",
        fontSize: 11,
        fontWeight: "700",
    },

    rangeTabText: {
        paddingHorizontal: 10,
        color: "#94A5C8",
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
        color: "#B8F84F",
        fontSize: 54,
        lineHeight: 60,
        fontWeight: "800",
    },

    metricLabel: {
        marginBottom: 10,
        color: "#97A4BF",
        fontSize: 12,
    },

    progressRingCenter: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },

    progressPercentText: {
        color: "#EDF5FF",
        fontSize: 18,
        fontWeight: "700",
    },

    progressBarTrack: {
        width: "100%",
        height: 11,
        marginTop: 16,
        borderRadius: 999,
        backgroundColor: "#27344E",
        overflow: "hidden",
    },

    progressBarFill: {
        width: "82%",
        height: "100%",
        borderRadius: 999,
        backgroundColor: "#B8F84F",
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
        color: "#121A09",
        fontSize: 17,
        fontWeight: "700",
        marginBottom: 2,
    },

    workoutSubtitle: {
        color: "rgba(16, 23, 10, 0.88)",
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
        borderColor: "rgba(97, 123, 170, 0.22)",
        backgroundColor: "#0D1527",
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
        color: "#A5B3D0",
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
        color: "#FFFFFF",
        fontSize: 18,
        fontWeight: "700",
    },

    stepsGoal: {
        color: "#A1AECB",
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
        borderColor: "#00AAFF",
    },

    bottleShell: {
        width: 48,
        height: 110,
        padding: 4,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: "#00AAFF",
        backgroundColor: "rgba(255,255,255,0.04)",
        justifyContent: "flex-end",
        overflow: "hidden",
    },

    bottleFill: {
        height: "50%",
        borderRadius: 10,
        backgroundColor: "#2FAEFF",
    },

    bottleShine: {
        position: "absolute",
        left: 14,
        top: 16,
        width: 12,
        height: 72,
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.18)",
    },

    waterMetaRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
    },

    waterMetaLabel: {
        color: "#94A8C9",
        fontSize: 10,
    },

    waterMetaCurrent: {
        color: "#00CCFF",
        fontSize: 11,
        fontWeight: "700",
    },

    waterMetaDivider: {
        color: "#7B88A8",
        fontSize: 10,
    },

    waterMetaGoal: {
        color: "#B7C3DE",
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
        color: "#F5F7FF",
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
        backgroundColor: "#7BE053",
        transform: [{ rotate: "-32deg" }],
    },

    avocadoOuter: {
        width: 48,
        height: 58,
        borderRadius: 28,
        backgroundColor: "#7DE65A",
        alignItems: "center",
        justifyContent: "center",
        transform: [{ rotate: "35deg" }],
    },

    avocadoInner: {
        width: 34,
        height: 42,
        borderRadius: 22,
        backgroundColor: "#C7F86A",
        alignItems: "center",
        justifyContent: "center",
    },

    avocadoPit: {
        width: 14,
        height: 14,
        borderRadius: 999,
        backgroundColor: "#8B5A32",
    },

    qrCard: {
        marginTop: 14,
        padding: 14,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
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
        backgroundColor: colors.background,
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
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    actionButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "500",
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
        borderColor: colors.border,
        backgroundColor: colors.card,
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
        color: colors.background,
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
});
