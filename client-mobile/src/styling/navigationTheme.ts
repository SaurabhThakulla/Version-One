import { DarkTheme, Theme } from "@react-navigation/native";
import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";

import { colors } from "./theme";

export const navigationTheme: Theme = {
    ...DarkTheme,
    colors: {
        ...DarkTheme.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.card,
        text: colors.text,
        border: colors.border,
        notification: colors.accent,
    },
};

export const stackScreenOptions: NativeStackNavigationOptions = {
    animation: "slide_from_right" as const,
    contentStyle: {
        backgroundColor: colors.background,
    },
    headerShown: false,
    navigationBarColor: colors.background,
    statusBarBackgroundColor: colors.background,
    statusBarStyle: "light",
};

export const overlayStackScreenOptions: NativeStackNavigationOptions = {
    ...stackScreenOptions,
    presentation: "transparentModal",
    contentStyle: {
        backgroundColor: "transparent",
    },
};
