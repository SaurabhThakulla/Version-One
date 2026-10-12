import { createThemedStyles, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    safe: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        flexGrow: 1,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.xs,
        paddingBottom: spacing.xxl,
        alignItems: "stretch",
    },

    // ── Header ──
    topBar: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 40,
    },
    closeButton: {
        width: 40,
        height: 40,
        marginLeft: -8,
        alignItems: "center",
        justifyContent: "center",
    },
    offerTitle: {
        ...type.display,
        fontSize: 28,
        lineHeight: 34,
        color: colors.text,
        textAlign: "center",
        marginTop: spacing.xs,
    },
    offerSubtitle: {
        ...type.body,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textMuted,
        textAlign: "center",
        marginTop: spacing.xs,
    },

    // ── Offer card ──
    offerHero: {
        height: 128,
        marginTop: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
    },
    offerSparkle: {
        position: "absolute",
    },
    // The glow sits on its own view: the card clips its gradient, and a
    // clipped view cannot cast a shadow on iOS.
    offerCardGlow: {
        width: "60%",
        height: 104,
        borderRadius: radii.large,
        backgroundColor: colors.accent,
        shadowColor: colors.accent,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45,
        shadowRadius: 18,
        elevation: 10,
    },
    offerCard: {
        flex: 1,
        borderRadius: radii.large,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
    },
    offerCardText: {
        fontFamily: fonts.display,
        fontSize: 25,
        lineHeight: 31,
        letterSpacing: 0.6,
        color: colors.onAccent,
        textAlign: "center",
        textTransform: "uppercase",
    },
    offerPriceRow: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "center",
        gap: spacing.sm,
        marginTop: spacing.md,
    },
    offerPriceWas: {
        fontFamily: fonts.display,
        fontSize: 20,
        color: colors.text,
        textDecorationLine: "line-through",
    },
    offerPriceNow: {
        fontFamily: fonts.body,
        fontSize: 20,
        color: colors.textSecondary,
    },
    offerCaption: {
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
        textAlign: "center",
        marginTop: 2,
    },

    // ── Benefits ──
    benefitList: {
        alignSelf: "center",
        gap: 6,
        marginTop: spacing.lg,
    },
    benefitRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    benefitText: {
        fontFamily: fonts.label,
        fontSize: 14,
        lineHeight: 19,
        color: colors.textSecondary,
    },

    // ── Plan cards ──
    offerPlanList: {
        gap: spacing.sm,
        marginTop: spacing.lg,
    },
    offerPlan: {
        borderRadius: 16,
        borderWidth: 2,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: "hidden",
    },
    offerPlanSelected: {
        borderColor: colors.accent,
    },
    offerPlanBanner: {
        alignItems: "center",
        paddingVertical: 3,
        backgroundColor: colors.border,
    },
    offerPlanBannerSelected: {
        backgroundColor: colors.accent,
    },
    offerPlanBannerText: {
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 1,
        textTransform: "uppercase",
        color: colors.textSecondary,
    },
    offerPlanBannerTextSelected: {
        color: colors.onAccent,
    },
    offerPlanBody: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 56,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.lg,
    },
    offerPlanCopy: {
        flex: 1,
        minWidth: 0,
    },
    offerPlanName: {
        fontFamily: fonts.display,
        fontSize: 16,
        color: colors.text,
    },
    offerPlanNote: {
        marginTop: 2,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
    },
    offerPlanPriceRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 4,
    },
    offerPlanPrice: {
        fontFamily: fonts.display,
        fontSize: 17,
        color: colors.text,
    },
    offerPlanUnit: {
        fontFamily: fonts.label,
        fontSize: 13,
        color: colors.text,
    },

    title: {
        ...type.display,
        fontSize: 26,
        lineHeight: 32,
        color: colors.text,
        textAlign: "center",
        marginTop: spacing.xs,
    },
    subtitle: {
        ...type.body,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textSecondary,
        textAlign: "center",
        marginTop: spacing.xs,
        paddingHorizontal: spacing.sm,
    },

    // ── Pinned purchase bar ──
    stickyFooter: {
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.md,
        paddingBottom: spacing.xs,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
    },
    stickyPrimary: {
        marginTop: 0,
        minHeight: 54,
        borderRadius: radii.card,
    },
    commitRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        marginTop: spacing.sm,
    },
    commitText: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.text,
    },

    // ── Plan Selector ──
    planRow: {
        flexDirection: "row",
        gap: spacing.sm,
        marginTop: spacing.md,
    },
    planCard: {
        flex: 1,
        minWidth: 0,
        minHeight: 116,
        borderRadius: radii.card,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
    },
    planCardSelected: {
        backgroundColor: colors.accentSoft,
        borderColor: colors.accent,
    },
    planName: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.textSecondary,
    },
    planNameSelected: {
        color: colors.accent,
    },
    planPriceRow: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: 3,
        marginTop: 4,
    },
    planPrice: {
        fontFamily: fonts.display,
        fontSize: 20,
        color: colors.text,
    },
    planPriceSelected: {
        color: colors.accent,
    },
    planPriceUnit: {
        fontFamily: fonts.body,
        fontSize: 11.5,
        color: colors.textMuted,
    },
    planWasPrice: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textMuted,
        textDecorationLine: "line-through",
        marginRight: 2,
    },
    planNote: {
        fontFamily: fonts.body,
        fontSize: 10.5,
        color: colors.textMuted,
        marginTop: 3,
        textAlign: "center",
    },
    planNoteSelected: {
        color: colors.accent,
    },

    // ── Primary CTA ──
    primary: {
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
        marginTop: spacing.lg,
        paddingHorizontal: spacing.lg,
    },
    primaryText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.onAccent,
    },
    disabled: {
        opacity: 0.5,
    },

    // ── Secondary Actions & Footer ──
    dismissButton: {
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: spacing.sm,
        marginTop: 4,
    },
    dismissButtonText: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.textSecondary,
    },
    footerLinksRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: spacing.md,
        marginTop: spacing.lg,
    },
    footerLinkText: {
        fontFamily: fonts.body,
        fontSize: 13,
        color: colors.textMuted,
    },
    footerDot: {
        color: colors.textMuted,
        fontSize: 10,
    },

    // ── Status & Messages ──
    message: {
        ...type.caption,
        color: colors.warning,
        textAlign: "center",
        marginBottom: spacing.sm,
    },
    planLoadError: {
        borderRadius: radii.card,
        backgroundColor: colors.dangerSoft,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
        padding: spacing.md,
        marginTop: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
    },
    planLoadErrorText: {
        flex: 1,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        color: colors.danger,
    },
    planLoadRetry: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
    },
    planLoadRetryText: {
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        color: colors.danger,
    },

    // ── Backward Compatibility (used by PaddleMembershipPicker) ──
    tierBadge: {
        alignSelf: "flex-start",
        marginTop: spacing.md,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    tierBadgeText: {
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        letterSpacing: 0.8,
        color: colors.accent,
    },
    tierName: {
        fontFamily: fonts.display,
        fontSize: 20,
        color: colors.text,
        marginTop: spacing.sm,
    },
    tierTagline: {
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textMuted,
        marginTop: 2,
    },
    highlightList: { gap: spacing.xs, marginTop: spacing.md },
    highlightRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    highlightText: {
        flex: 1,
        minWidth: 0,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    promoBadge: {
        marginTop: 5,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: radii.pill,
        backgroundColor: colors.dangerSoft,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
    },
    promoBadgeText: {
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        letterSpacing: 0.6,
        color: colors.danger,
    },
    linkButton: {
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        marginTop: spacing.sm,
    },
    footerLink: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        color: colors.textSecondary,
    },
}));
