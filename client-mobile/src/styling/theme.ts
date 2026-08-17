import { Platform, StyleSheet } from "react-native";
import type { ImageStyle, TextStyle, ViewStyle } from "react-native";

const dark = {
    // True-black dark surfaces; accents stay blue below.
    background: "#000000",
    card: "#111214",
    elevated: "#17191C",
    surface: "#141518",
    surfaceMuted: "#24262A",
    border: "#2C2C30",
    borderStrong: "#3C3C42",
    text: "#FFFFFF",
    textSecondary: "#F4F4F5",
    textTertiary: "#E4E4E7",
    textMuted: "#A1A1AA",
    inactive: "#3C3C42",
    accent: "#1D4ED8",
    accentSecondary: "#3B82F6",
    onAccent: "#FFFFFF",
    onAccentMuted: "rgba(255, 255, 255, 0.72)",
    onAccentSoft: "rgba(255, 255, 255, 0.16)",
    inverseSurface: "#000000",
    inverseText: "#FFFFFF",
    accentSoft: "rgba(29, 78, 216, 0.16)",
    accentStrong: "rgba(29, 78, 216, 0.26)",
    accentBorder: "#1E3A8A",
    homeCardBorder: "#00008B",
    homeCardSurface: "#1d1e20",
    success: "#80D65F",
    successSoft: "rgba(128, 214, 95, 0.10)",
    successBorder: "rgba(128, 214, 95, 0.32)",
    warning: "#F6B44B",
    warningSoft: "rgba(246, 180, 75, 0.10)",
    warningBorder: "rgba(246, 180, 75, 0.32)",
    danger: "#FF6E6C",
    onDanger: "#000000",
    dangerSoft: "rgba(255, 110, 108, 0.10)",
    dangerBorder: "rgba(255, 110, 108, 0.28)",
    borderSoft: "rgba(255, 255, 255, 0.08)",
    textSoft: "rgba(255, 255, 255, 0.82)",
    overlay: "rgba(0, 0, 0, 0.82)",
    overlaySoft: "rgba(0, 0, 0, 0.55)",
} as const;

const light = {
    background: "#F3F7FC",
    card: "#F8FAFC",
    elevated: "#EEF2F7",
    surface: "#F1F5F9",
    surfaceMuted: "#D8DEE7",
    border: "#D6E1ED",
    borderStrong: "#BCCCDD",
    text: "#000000",
    textSecondary: "#1F2937",
    textTertiary: "#374151",
    textMuted: "#5B6472",
    inactive: "#BCCCDD",
    accent: "#1E40AF",
    accentSecondary: "#1D4ED8",
    onAccent: "#FFFFFF",
    onAccentMuted: "rgba(255, 255, 255, 0.72)",
    onAccentSoft: "rgba(255, 255, 255, 0.14)",
    inverseSurface: "#0D1526",
    inverseText: "#FFFFFF",
    accentSoft: "rgba(30, 64, 175, 0.10)",
    accentStrong: "rgba(30, 64, 175, 0.16)",
    accentBorder: "#1E3A8A",
    homeCardBorder: "#000000",
    homeCardSurface: "#E5E7EB",
    success: "#3D8C28",
    successSoft: "rgba(61, 140, 40, 0.10)",
    successBorder: "rgba(61, 140, 40, 0.28)",
    warning: "#B87820",
    warningSoft: "rgba(184, 120, 32, 0.10)",
    warningBorder: "rgba(184, 120, 32, 0.28)",
    danger: "#C94040",
    onDanger: "#FFFFFF",
    dangerSoft: "rgba(201, 64, 64, 0.10)",
    dangerBorder: "rgba(201, 64, 64, 0.24)",
    borderSoft: "rgba(170, 188, 207, 0.50)",
    textSoft: "rgba(0, 0, 0, 0.72)",
    overlay: "rgba(20, 32, 51, 0.72)",
    overlaySoft: "rgba(20, 32, 51, 0.44)",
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

/**
 * The auth flow's brand colour: the coloured band behind the logo, and the
 * inline links and accents on the card below it.
 *
 * Deliberately a fixed value rather than `colors.accent`. The band always
 * carries white text, so it has to stay the same in light and dark, where
 * `accent` shifts. Defined once here because it was previously copy-pasted
 * into eight screens as a local constant, and they had drifted -- six were
 * green, two were blue, and one of the green ones was even named BRAND_TEAL
 * while holding the blue value.
 */
export const brandBlue = "#2563EB";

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
    ...textRenderingFix,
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
