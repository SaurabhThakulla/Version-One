import { Platform, StyleSheet } from "react-native";
import type { ImageStyle, TextStyle, ViewStyle } from "react-native";

const dark = {
    background: "#0F120D",
    card: "#171B12",
    elevated: "#1E2318",
    surface: "#171B12",
    surfaceMuted: "#20251A",
    border: "#2A311F",
    borderStrong: "#3A4429",
    text: "#E4E8D8",
    textSecondary: "#A8B09A",
    textTertiary: "#7A8470",
    textMuted: "#5C6452",
    inactive: "#2A311F",
    accent: "#A7D129",
    accentSecondary: "#D6F36A",
    onAccent: "#11150D",
    onAccentMuted: "rgba(17, 21, 13, 0.72)",
    onAccentSoft: "rgba(17, 21, 13, 0.14)",
    inverseSurface: "#11150D",
    inverseText: "#E4E8D8",
    accentSoft: "rgba(167, 209, 41, 0.10)",
    accentStrong: "rgba(167, 209, 41, 0.16)",
    accentBorder: "#3A4A1A",
    success: "#80D65F",
    successSoft: "rgba(128, 214, 95, 0.10)",
    successBorder: "rgba(128, 214, 95, 0.32)",
    warning: "#F6B44B",
    warningSoft: "rgba(246, 180, 75, 0.10)",
    warningBorder: "rgba(246, 180, 75, 0.32)",
    danger: "#FF6E6C",
    onDanger: "#171B12",
    dangerSoft: "rgba(255, 110, 108, 0.10)",
    dangerBorder: "rgba(255, 110, 108, 0.28)",
    borderSoft: "rgba(42, 49, 31, 0.64)",
    textSoft: "rgba(168, 176, 154, 0.78)",
    overlay: "rgba(15, 18, 13, 0.82)",
    overlaySoft: "rgba(15, 18, 13, 0.58)",
} as const;

const light = {
    background: "#F4F1EA",
    card: "#FFFDF8",
    elevated: "#FFFFFF",
    surface: "#FFFDF8",
    surfaceMuted: "#ECE8DF",
    border: "#DDD8CC",
    borderStrong: "#C8C2B4",
    text: "#1A1C16",
    textSecondary: "#5A5E50",
    textTertiary: "#7A7E70",
    textMuted: "#9A9E90",
    inactive: "#C8C2B4",
    accent: "#6E9A0F",
    accentSecondary: "#8DC214",
    onAccent: "#17200C",
    onAccentMuted: "rgba(23, 32, 12, 0.72)",
    onAccentSoft: "rgba(23, 32, 12, 0.12)",
    inverseSurface: "#171B12",
    inverseText: "#F5F7EF",
    accentSoft: "rgba(110, 154, 15, 0.10)",
    accentStrong: "rgba(110, 154, 15, 0.14)",
    accentBorder: "#C4D9A0",
    success: "#3D8C28",
    successSoft: "rgba(61, 140, 40, 0.10)",
    successBorder: "rgba(61, 140, 40, 0.28)",
    warning: "#B87820",
    warningSoft: "rgba(184, 120, 32, 0.10)",
    warningBorder: "rgba(184, 120, 32, 0.28)",
    danger: "#C94040",
    onDanger: "#FFFDF8",
    dangerSoft: "rgba(201, 64, 64, 0.10)",
    dangerBorder: "rgba(201, 64, 64, 0.24)",
    borderSoft: "rgba(180, 174, 160, 0.50)",
    textSoft: "rgba(90, 94, 80, 0.72)",
    overlay: "rgba(26, 28, 22, 0.72)",
    overlaySoft: "rgba(26, 28, 22, 0.44)",
} as const;

export const themes = { dark, light } as const;

export type ColorScheme = keyof typeof themes;
export type AppColors = {
    [Key in keyof typeof dark]: string;
};

type NamedStyles<T> = {
    [Key in keyof T]: ViewStyle | TextStyle | ImageStyle;
};

let activeColorScheme: ColorScheme = "dark";

export const getColors = (scheme: ColorScheme): AppColors => themes[scheme];

export const getActiveColorScheme = () => activeColorScheme;

export const setActiveColorScheme = (scheme: ColorScheme) => {
    activeColorScheme = scheme;
};

export const getStatusBarStyle = () =>
    activeColorScheme === "dark" ? "light-content" as const : "dark-content" as const;

export const colors = new Proxy({} as AppColors, {
    get: (_target, property: keyof AppColors) =>
        getColors(activeColorScheme)[property],
    ownKeys: () => Reflect.ownKeys(getColors(activeColorScheme)),
    getOwnPropertyDescriptor: () => ({
        enumerable: true,
        configurable: true,
    }),
});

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

export const textRenderingFix: TextStyle = Platform.select<TextStyle>({
    android: {
        textShadowColor: "transparent",
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 0,
        includeFontPadding: false,
    },
    default: {},
});

export const type = {
    display: {
        fontFamily: fonts.display,
        fontSize: 28,
        lineHeight: 36,
        ...textRenderingFix,
    },
    heading: {
        fontFamily: fonts.heading,
        fontSize: 20,
        lineHeight: 28,
        ...textRenderingFix,
    },
    label: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        lineHeight: 18,
        letterSpacing: 0.6,
        textTransform: "uppercase" as const,
        ...textRenderingFix,
    },
    body: {
        fontFamily: fonts.body,
        fontSize: 15,
        lineHeight: 22,
        ...textRenderingFix,
    },
    caption: {
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        ...textRenderingFix,
    },
} as const;

export const cardStyle = {
    get backgroundColor() {
        return colors.card;
    },
    borderWidth: 1,
    get borderColor() {
        return colors.border;
    },
    borderRadius: radii.card,
};

export const inputStyle = {
    minHeight: 48,
    borderRadius: radii.input,
    borderWidth: 1,
    get borderColor() {
        return colors.border;
    },
    get backgroundColor() {
        return colors.surface;
    },
    get color() {
        return colors.text;
    },
};

export const createThemedStyles = <
    T extends NamedStyles<T>,
>(
    createStyles: (activeColors: AppColors) => T
): T => {
    const cache = new Map<ColorScheme, T>();

    const getStyles = () => {
        const scheme = getActiveColorScheme();
        const cachedStyles = cache.get(scheme);

        if (cachedStyles) {
            return cachedStyles;
        }

        const nextStyles = StyleSheet.create(createStyles(getColors(scheme))) as T;
        cache.set(scheme, nextStyles);
        return nextStyles;
    };

    return new Proxy({} as T, {
        get: (_target, property) => getStyles()[property as keyof T],
        ownKeys: () => Reflect.ownKeys(getStyles()),
        getOwnPropertyDescriptor: () => ({
            enumerable: true,
            configurable: true,
        }),
    });
};

export const getTheme = (scheme = getActiveColorScheme()) => ({
    colors: getColors(scheme),
    spacing,
    radii,
    fonts,
    type,
});

export type AppTheme = ReturnType<typeof getTheme>;
