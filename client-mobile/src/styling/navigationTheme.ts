import { DarkTheme, DefaultTheme, Theme } from "@react-navigation/native";
import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";

import { colors, getActiveColorScheme } from "./theme";

export const getNavigationTheme = (): Theme => {
    const baseTheme = getActiveColorScheme() === "dark" ? DarkTheme : DefaultTheme;

    return {
        ...baseTheme,
        colors: {
            ...baseTheme.colors,
            primary: colors.accent,
            background: colors.background,
            card: colors.card,
            text: colors.text,
            border: colors.border,
            notification: colors.accent,
        },
    };
};

export const getStackScreenOptions = (): NativeStackNavigationOptions => ({
    animation: "slide_from_right" as const,
    presentation: "card",
    contentStyle: {
        backgroundColor: colors.background,
    },
    headerShown: false,
    navigationBarColor: colors.background,
    statusBarBackgroundColor: colors.background,
    statusBarStyle: getActiveColorScheme() === "dark" ? "light" : "dark",
});

export const getFoodStackScreenOptions = (): NativeStackNavigationOptions => ({
    ...getStackScreenOptions(),
    animation: "slide_from_right",
    freezeOnBlur: false,
});

export const getFoodEntryStackScreenOptions = (): NativeStackNavigationOptions => ({
    ...getFoodStackScreenOptions(),
    presentation: "card",
});

export const getOverlayStackScreenOptions = (): NativeStackNavigationOptions => ({
    ...getStackScreenOptions(),
    presentation: "transparentModal",
    contentStyle: {
        backgroundColor: "transparent",
    },
});
