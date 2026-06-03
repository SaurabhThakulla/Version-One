export const colors = {
    background: "#0A0A0A",
    card: "#111111",
    elevated: "#1A1A1A",
    surface: "#1C1C1E",
    border: "#2C2C2E",
    borderStrong: "#3A3A3C",
    text: "#FFFFFF",
    textSecondary: "#EBEBF5CC",
    textTertiary: "#EBEBF599",
    textMuted: "#8E8E93",
    inactive: "#48484A",
    accent: "#C8FF00",
    accentSoft: "rgba(200, 255, 0, 0.10)",
    accentBorder: "rgba(200, 255, 0, 0.26)",
    success: "#30D158",
    warning: "#FFD60A",
    danger: "#FF453A",
    overlay: "rgba(0, 0, 0, 0.72)",
} as const;

export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
    huge: 40,
    giant: 48,
} as const;

export const radii = {
    small: 8,
    button: 10,
    input: 12,
    card: 14,
    large: 20,
    pill: 9999,
} as const;

export const fonts = {
    display: "DMSans_700Bold",
    heading: "DMSans_600SemiBold",
    button: "DMSans_600SemiBold",
    body: "DMSans_400Regular",
    label: "DMSans_500Medium",
    labelStrong: "DMSans_600SemiBold",
    bodyStrong: "DMSans_700Bold",
} as const;

export const type = {
    display: {
        fontFamily: fonts.display,
        fontSize: 28,
        lineHeight: 36,
    },
    heading: {
        fontFamily: fonts.heading,
        fontSize: 20,
        lineHeight: 28,
    },
    label: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        lineHeight: 18,
        letterSpacing: 0.6,
        textTransform: "uppercase" as const,
    },
    body: {
        fontFamily: fonts.body,
        fontSize: 15,
        lineHeight: 22,
    },
    caption: {
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
    },
} as const;

export const cardStyle = {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
} as const;

export const inputStyle = {
    minHeight: 48,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
} as const;

export const theme = {
    colors,
    spacing,
    radii,
    fonts,
    type,
} as const;

export type AppTheme = typeof theme;
