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
        paddingHorizontal: 14,
        paddingBottom: 92,
    },

    listHeader: {
        paddingTop: 4,
        paddingBottom: 4,
    },

    topHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
        gap: 10,
    },

    headerLeft: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },

    headerCopy: {
        flex: 1,
        minWidth: 0,
    },

    backButton: {
        width: 34,
        height: 34,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.homeCardSurface,
    },

    headerTitle: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 23,
        lineHeight: 27,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    headerDate: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        marginTop: 2,
    },

    topActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    headerDatePill: {
        maxWidth: 112,
        minHeight: 36,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    headerDatePillText: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
        fontWeight: "800",
    },

    headerAddButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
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
        minHeight: 82,
        marginHorizontal: -14,
        paddingVertical: 8,
        borderRadius: 18,
        backgroundColor: colors.homeCardSurface,
    },

    weekStripContent: {
        paddingHorizontal: 10,
        gap: 8,
    },

    weekDay: {
        width: 50,
        minHeight: 64,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
    },

    weekDaySelected: {
        backgroundColor: colors.surfaceMuted,
    },

    weekDayToday: {
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    weekLabel: {
        color: colors.textMuted,
        fontFamily: fonts.bodyStrong,
        fontSize: 9,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    weekLabelToday: {
        color: colors.accent,
    },

    weekLabelSelected: {
        color: colors.text,
    },

    weekDateBubble: {
        width: 34,
        minHeight: 34,
        marginTop: 8,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
    },

    weekDateBubbleSelected: {
        backgroundColor: colors.accentSecondary,
    },

    weekDateBubbleToday: {
        borderWidth: 1,
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },

    weekDate: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 16,
        lineHeight: 20,
        fontWeight: "900",
    },

    weekDateToday: {
        color: colors.accent,
    },

    weekDateSelected: {
        color: colors.onAccent,
    },

    weekIndicator: {
        width: 0,
        height: 5,
        marginTop: 5,
        borderRadius: 999,
    },

    weekIndicatorSelected: {
        width: 22,
        backgroundColor: colors.accentSecondary,
    },

    weekIndicatorToday: {
        width: 14,
        backgroundColor: colors.accent,
    },

    filterRail: {
        paddingTop: 12,
        paddingBottom: 9,
        gap: 8,
    },

    filterChip: {
        minWidth: 92,
        minHeight: 40,
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 18,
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
        flexShrink: 1,
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 12,
        fontWeight: "900",
        textTransform: "uppercase",
    },

    filterChipTextActive: {
        color: colors.onAccent,
    },

    sectionHeaderRow: {
        minHeight: 32,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        paddingBottom: 6,
    },

    sectionTitle: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 13,
        lineHeight: 17,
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
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 8,
    },

    checkButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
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
        minHeight: 64,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 16,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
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
        width: 32,
        height: 32,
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
        fontSize: 15,
        lineHeight: 19,
        fontWeight: "900",
    },

    taskNameDone: {
        color: colors.textMuted,
    },

    taskStatusRow: {
        marginTop: 4,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    taskStatusText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 15,
    },

    taskStatusTextDone: {
        color: colors.textMuted,
    },

    taskMoreButton: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    createHabitButton: {
        minHeight: 48,
        marginTop: spacing.sm,
        marginHorizontal: 24,
        borderRadius: 16,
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
        fontSize: 14,
        lineHeight: 18,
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
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 8,
    },

    skeletonCheck: {
        width: 32,
        height: 32,
    },

    skeletonCard: {
        flex: 1,
        minHeight: 64,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 9,
        backgroundColor: colors.homeCardSurface,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },

    skeletonIconBox: {
        width: 32,
        height: 32,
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

    calendarBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: colors.overlay,
    },

    calendarCard: {
        borderRadius: 20,
        padding: 16,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    calendarHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    calendarEyebrow: {
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 10,
        lineHeight: 13,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    calendarTitle: {
        marginTop: 3,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        lineHeight: 25,
        fontWeight: "900",
    },

    calendarCloseButton: {
        width: 40,
        height: 40,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        shadowColor: colors.accent,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 2,
    },

    calendarControls: {
        marginTop: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },

    calendarNavButton: {
        width: 38,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },

    calendarTodayButton: {
        minHeight: 34,
        borderRadius: 12,
        paddingHorizontal: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    calendarTodayText: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
        fontWeight: "800",
    },

    calendarWeekdayRow: {
        marginTop: 16,
        flexDirection: "row",
    },

    calendarWeekdayText: {
        width: "14.285%",
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
        lineHeight: 15,
        textAlign: "center",
    },

    calendarGrid: {
        marginTop: 8,
        flexDirection: "row",
        flexWrap: "wrap",
    },

    calendarDay: {
        width: "14.285%",
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "transparent",
    },

    calendarDayMuted: {
        opacity: 0.42,
    },

    calendarDayToday: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    calendarDaySelected: {
        backgroundColor: colors.accentSecondary,
        borderColor: colors.accentSecondary,
    },

    calendarDayText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        lineHeight: 17,
        fontWeight: "800",
    },

    calendarDayMutedText: {
        color: colors.textMuted,
    },

    calendarDaySelectedText: {
        color: colors.onAccent,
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
