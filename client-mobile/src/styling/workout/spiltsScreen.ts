import { createThemedStyles } from "../theme";
import { colors, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 130,
        alignItems: "stretch",
    },

    // ── Header Bar ──
    headerContainer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 10,
        marginBottom: 16,
    },
    headerTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 28,
        fontWeight: "800",
        letterSpacing: -0.5,
    },
    headerRightActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    headerCalendarButton: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },

    // ── Active Workout Banner ──
    activeWorkoutBanner: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 16,
    },
    activeWorkoutLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        flex: 1,
        marginRight: 8,
    },
    activeWorkoutPulseDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.accent,
    },
    activeWorkoutTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 14,
        fontWeight: "700",
    },
    activeWorkoutSubtitle: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        marginTop: 2,
    },
    activeWorkoutResumeBtn: {
        backgroundColor: colors.accent,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    activeWorkoutResumeText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
        fontWeight: "700",
    },

    // ── Start Empty Workout Card ──
    startEmptyCard: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        paddingVertical: 14,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 24,
    },
    startEmptyText: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "600",
    },

    // ── Routines Section Header ──
    routinesSectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },
    routinesTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 22,
        fontWeight: "700",
    },
    routinesFolderBtn: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },

    // ── Action Buttons (New Routine / Explore) ──
    dualActionRow: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 20,
    },
    actionPill: {
        flex: 1,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    actionPillText: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "600",
    },

    // ── Accordion Header ──
    accordionHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 14,
    },
    accordionTitle: {
        color: colors.textMuted,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "500",
    },

    // ── Routine Cards ──
    routineList: {
        gap: 12,
        width: "100%",
    },
    routineCard: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        padding: 16,
    },
    routineCardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 6,
    },
    routineCardTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "700",
        flex: 1,
        marginRight: 8,
    },
    routineCardMoreBtn: {
        padding: 4,
        marginRight: -4,
    },
    routineCardExercises: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 14,
    },
    startRoutineBtn: {
        backgroundColor: colors.accent,
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: "center",
        justifyContent: "center",
    },
    startRoutineBtnText: {
        color: colors.onAccent,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
    },
    btnDisabled: {
        opacity: 0.5,
    },

    // ── Empty State ──
    emptyRoutinesNotice: {
        width: "100%",
        paddingVertical: 32,
        paddingHorizontal: 20,
        alignItems: "center",
        justifyContent: "center",
    },
    emptyRoutinesText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        textAlign: "center",
    },

    // ── Dropdown Menu ──
    dropdownOverlay: {
        flex: 1,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    dropdownContent: {
        position: "absolute",
        top: 60,
        left: 16,
        width: 230,
        backgroundColor: colors.elevated,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 6,
        elevation: 8,
    },
    dropdownItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    dropdownItemActive: {
        backgroundColor: colors.accentSoft,
    },
    dropdownItemText: {
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
        fontWeight: "600",
    },
    dropdownItemTextActive: {
        color: colors.accent,
    },

    // ── Bottom Sheet Menus ──
    sheetOverlay: {
        flex: 1,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        justifyContent: "flex-end",
    },
    sheetContent: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 20,
        paddingBottom: 36,
        borderTopWidth: 1,
        borderColor: colors.border,
    },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 16,
    },
    sheetTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "700",
    },
    sheetItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    sheetItemLast: {
        borderBottomWidth: 0,
    },
    sheetItemText: {
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
        fontWeight: "600",
    },
    sheetItemDangerText: {
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 15,
        fontWeight: "600",
    },

    // ── New Routine Modal ──
    modalInput: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
        marginBottom: 20,
    },
    inputLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 12,
        fontWeight: "600",
        marginBottom: 8,
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },
    createModalButton: {
        backgroundColor: colors.accent,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
    },
    createModalButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "700",
    },

    // ── Template / Explore Cards inside Explore Modal ──
    exploreCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        gap: 10,
    },
    exploreCardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    exploreCardIcon: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: colors.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
    },
    exploreCardTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "700",
    },
    exploreCardSubtitle: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        marginTop: 2,
    },
    exploreExercisesList: {
        gap: 4,
        paddingVertical: 8,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    exploreExerciseRow: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
    },
    exploreFooter: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 2,
    },
    exploreMeta: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    exploreActions: {
        flexDirection: "row",
        gap: 8,
    },
    explorePreviewBtn: {
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    explorePreviewBtnText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 13,
        fontWeight: "600",
    },
    exploreAddBtn: {
        backgroundColor: colors.accent,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    exploreAddBtnText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
        fontWeight: "700",
    },

    errorText: {
        color: colors.danger,
        marginTop: 10,
        textAlign: "center",
    },
}));
