import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { fonts, radii, spacing } from "../theme";

export const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    centered: {
        alignItems: "center",
        justifyContent: "center",
    },

    logList: {
        flex: 1,
    },

    taskList: {
        paddingHorizontal: spacing.lg,
        paddingBottom: 108,
    },

    listHeader: {
        paddingTop: spacing.sm,
        paddingBottom: 6,
    },

    topHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.lg,
    },

    headerLeft: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },

    backButton: {
        width: 36,
        height: 36,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.homeCardSurface,
    },

    headerTitle: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 28,
        lineHeight: 32,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    headerDate: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 16,
        lineHeight: 20,
        marginTop: 4,
    },

    headerAddButton: {
        width: 50,
        height: 50,
        borderRadius: 25,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSecondary,
        shadowColor: colors.accent,
        shadowOpacity: 0.34,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },

    weekPanel: {
        minHeight: 126,
        marginHorizontal: -spacing.lg,
        paddingHorizontal: spacing.md,
        paddingTop: 16,
        paddingBottom: 12,
        borderRadius: 26,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        justifyContent: "space-between",
    },

    weekDay: {
        flex: 1,
        minWidth: 0,
        alignItems: "center",
    },

    weekLabel: {
        color: colors.textMuted,
        fontFamily: fonts.bodyStrong,
        fontSize: 10,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    weekLabelSelected: {
        color: colors.text,
    },

    weekDateBubble: {
        width: 40,
        height: 40,
        marginTop: 14,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
    },

    weekDateBubbleSelected: {
        backgroundColor: colors.accentSecondary,
    },

    weekDate: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 19,
        lineHeight: 23,
        fontWeight: "900",
    },

    weekDateSelected: {
        color: colors.onAccent,
    },

    weekIndicator: {
        width: 0,
        height: 7,
        marginTop: 7,
        borderRadius: 999,
    },

    weekIndicatorSelected: {
        width: 28,
        backgroundColor: colors.accentSecondary,
    },

    filterRail: {
        paddingTop: spacing.lg,
        paddingBottom: spacing.md,
        gap: 10,
    },

    filterChip: {
        minWidth: 112,
        height: 50,
        paddingHorizontal: spacing.lg,
        borderRadius: 25,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        backgroundColor: colors.homeCardSurface,
    },

    filterChipActive: {
        backgroundColor: colors.accentSecondary,
    },

    filterChipText: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 13,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    filterChipTextActive: {
        color: colors.onAccent,
    },

    sectionHeaderRow: {
        minHeight: 38,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        paddingBottom: spacing.sm,
    },

    sectionTitle: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 15,
        lineHeight: 19,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    sectionSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
        marginTop: 2,
    },

    sectionCount: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 13,
        fontWeight: "900",
    },

    taskTimelineRow: {
        minHeight: 88,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 10,
    },

    checkButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        borderWidth: 2,
        borderColor: colors.accentSecondary,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.background,
        overflow: "hidden",
    },

    checkButtonDone: {
        borderColor: colors.accentSecondary,
    },

    checkButtonMuted: {
        opacity: 0.62,
    },

    checkButtonFill: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: colors.accentSecondary,
    },

    taskCard: {
        flex: 1,
        minHeight: 78,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 20,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        shadowColor: "#000000",
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },

    taskDone: {
        opacity: 0.82,
    },

    taskIconBox: {
        width: 38,
        height: 38,
        alignItems: "center",
        justifyContent: "center",
    },

    taskCopy: {
        flex: 1,
        minWidth: 0,
    },

    taskName: {
        color: colors.textSecondary,
        fontFamily: fonts.heading,
        fontSize: 17,
        lineHeight: 22,
        fontWeight: "900",
    },

    taskNameDone: {
        color: colors.textMuted,
    },

    taskStatusRow: {
        marginTop: 5,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },

    taskStatusText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 16,
    },

    taskStatusTextDone: {
        color: colors.textMuted,
    },

    taskMoreButton: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
    },

    createHabitButton: {
        minHeight: 58,
        marginTop: spacing.sm,
        marginHorizontal: 38,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.homeCardSurface,
        shadowColor: "#000000",
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 5 },
        elevation: 3,
    },

    createHabitButtonText: {
        color: colors.textSecondary,
        fontFamily: fonts.heading,
        fontSize: 16,
        lineHeight: 20,
        fontWeight: "900",
        textAlign: "center",
        textTransform: "uppercase",
    },

    emptyState: {
        minHeight: 120,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xl,
    },

    emptyStateText: {
        color: colors.textMuted,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        textAlign: "center",
    },

    loadingState: {
        minHeight: 132,
        alignItems: "center",
        justifyContent: "center",
    },

    progressCard: {
        marginTop: spacing.lg,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 22,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
    },

    progressRingWrap: {
        width: 64,
        height: 64,
        alignItems: "center",
        justifyContent: "center",
    },

    progressRingCenter: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
    },

    progressRingPercent: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "900",
    },

    progressCopy: {
        flex: 1,
        minWidth: 0,
    },

    progressValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
        lineHeight: 21,
        fontWeight: "900",
    },

    progressLabel: {
        marginTop: 3,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 17,
    },

    progressCheckPill: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    skeletonRow: {
        minHeight: 88,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 10,
    },

    skeletonCheck: {
        width: 38,
        height: 38,
    },

    skeletonCard: {
        flex: 1,
        minHeight: 78,
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },

    skeletonIconBox: {
        width: 38,
        height: 38,
    },

    skeletonCopy: {
        flex: 1,
        minWidth: 0,
        gap: 8,
    },

    skeletonLineWide: {
        width: "72%",
        height: 15,
    },

    skeletonLineNarrow: {
        width: "40%",
        height: 12,
    },

    emptyIconWrap: {
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.homeCardSurface,
        marginBottom: spacing.md,
    },

    emptyStateTitle: {
        color: colors.textSecondary,
        fontFamily: fonts.heading,
        fontSize: 17,
        fontWeight: "900",
        textAlign: "center",
    },

    emptyStateSubtitle: {
        marginTop: 6,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        textAlign: "center",
    },

    deleteBackdrop: {
        flex: 1,
        backgroundColor: colors.overlay,
        justifyContent: "center",
        padding: spacing.xl,
    },

    deleteDialog: {
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.xl,
    },

    deleteTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "900",
        marginBottom: spacing.sm,
    },

    deleteMessage: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 20,
        marginBottom: spacing.lg,
    },

    deleteActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: spacing.sm,
    },

    deleteCancelButton: {
        minHeight: 42,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },

    deleteCancelText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
    },

    deleteConfirmButton: {
        minHeight: 42,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.danger,
    },

    deleteConfirmText: {
        color: colors.onDanger,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "800",
    },
}));
