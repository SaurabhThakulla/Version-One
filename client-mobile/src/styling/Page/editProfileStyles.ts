import { createThemedStyles, fonts, radii, spacing, type } from "../theme";

const HERO_HEIGHT = 250;
const AVATAR_SIZE = 104;
// How far the avatar drops below the banner's bottom edge.
const AVATAR_OVERLAP = 46;

export const styles = createThemedStyles((colors) => ({
    root: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: spacing.huge },

    // --- Full-bleed hero ---
    hero: {
        height: HERO_HEIGHT,
        backgroundColor: colors.surfaceMuted,
    },
    heroImage: { width: "100%", height: "100%" },
    heroEmpty: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    // Stacked translucent layers stand in for a gradient (no gradient lib in
    // this project) so the header controls and avatar stay legible over any
    // banner photo without needing one.
    heroScrimTop: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 90,
        backgroundColor: colors.overlay,
        opacity: 0.32,
    },
    heroScrimBottom: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 110,
        backgroundColor: colors.overlay,
        opacity: 0.4,
    },

    // Header floats over the hero; padded by the safe-area inset at render
    // time since the hero deliberately sits behind the status bar.
    heroHeader: {
        position: "absolute",
        left: 0,
        right: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.lg,
    },
    heroIconButton: {
        width: 38,
        height: 38,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(10, 12, 16, 0.55)",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.18)",
    },
    heroEditBannerButton: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 34,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        backgroundColor: "rgba(10, 12, 16, 0.55)",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.18)",
    },
    heroEditBannerText: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: "#FFFFFF",
    },

    // Avatar sits centred, straddling the banner's bottom edge.
    avatarWrap: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: -AVATAR_OVERLAP,
        alignItems: "center",
    },
    avatarTouchable: { width: AVATAR_SIZE, height: AVATAR_SIZE },
    avatarRing: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: radii.pill,
        borderWidth: 4,
        borderColor: colors.background,
        backgroundColor: colors.background,
        alignItems: "center",
        justifyContent: "center",
    },
    avatarEditBadge: {
        position: "absolute",
        right: -2,
        bottom: -2,
        width: 32,
        height: 32,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
        borderWidth: 3,
        borderColor: colors.background,
    },
    avatarRemoveBadge: {
        position: "absolute",
        left: -2,
        top: -2,
        width: 26,
        height: 26,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.danger,
        borderWidth: 3,
        borderColor: colors.background,
    },

    // --- Rising content sheet ---
    sheet: {
        marginTop: AVATAR_OVERLAP + spacing.md,
        paddingHorizontal: spacing.lg,
    },
    identityBlock: {
        alignItems: "center",
        marginBottom: spacing.xl,
        gap: 2,
    },
    identityName: {
        ...type.heading,
        color: colors.text,
    },
    identityEmail: {
        ...type.caption,
        color: colors.textMuted,
    },

    section: { marginBottom: spacing.xl },
    sectionTitle: {
        ...type.label,
        color: colors.textMuted,
        marginBottom: spacing.sm,
        paddingHorizontal: 2,
    },
    group: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: "hidden",
    },
    rowDivider: {
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },

    // --- Inputs ---
    inputRow: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
        gap: 8,
    },
    inputLabelRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    inputLabel: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: colors.textMuted,
    },
    inputCounter: {
        ...type.caption,
        color: colors.textMuted,
    },
    input: {
        minHeight: 46,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        color: colors.text,
        paddingHorizontal: spacing.md,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    inputFocused: { borderColor: colors.accent },
    inputError: { borderColor: colors.danger },
    fieldError: {
        ...type.caption,
        color: colors.danger,
    },

    // --- Frames ---
    frameScroll: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
        gap: spacing.md,
    },
    frameOption: {
        width: 76,
        alignItems: "center",
        gap: 6,
        paddingVertical: spacing.sm,
        paddingHorizontal: 4,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: "transparent",
    },
    frameOptionSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    frameNone: {
        width: 54,
        height: 54,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
    },
    frameLabel: {
        fontFamily: fonts.label,
        fontSize: 10,
        color: colors.textMuted,
        textAlign: "center",
    },
    frameLabelSelected: { color: colors.accent },
    frameEmpty: {
        ...type.caption,
        color: colors.textMuted,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
    },
    frameLoading: { paddingVertical: spacing.xl },

    // --- Sticky save ---
    footer: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.xl,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
        backgroundColor: colors.background,
    },
    saveButton: {
        height: 52,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: spacing.sm,
        backgroundColor: colors.accent,
    },
    saveButtonDisabled: { opacity: 0.45 },
    saveButtonText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.onAccent,
    },
    savingOverlayText: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
        marginTop: spacing.sm,
    },
}));
