import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import {
    ColorScheme,
    setActiveColorScheme,
} from "../styling/theme";

const THEME_KEY = "app_color_scheme";

type ThemeState = {
    scheme: ColorScheme;
    isHydrated: boolean;
    hydrateTheme: () => Promise<void>;
    setScheme: (scheme: ColorScheme) => Promise<void>;
};

const isColorScheme = (value: string | null): value is ColorScheme =>
    value === "dark" || value === "light";

export const useThemeStore = create<ThemeState>((set) => ({
    scheme: "dark",
    isHydrated: false,
    hydrateTheme: async () => {
        try {
            const storedScheme = await SecureStore.getItemAsync(THEME_KEY);
            const scheme = isColorScheme(storedScheme) ? storedScheme : "dark";

            setActiveColorScheme(scheme);
            set({ scheme, isHydrated: true });
        } catch (error) {
            console.warn("Could not load the saved app theme:", error);
            setActiveColorScheme("dark");
            set({ scheme: "dark", isHydrated: true });
        }
    },
    setScheme: async (scheme) => {
        setActiveColorScheme(scheme);
        set({ scheme });

        try {
            await SecureStore.setItemAsync(THEME_KEY, scheme);
        } catch (error) {
            console.warn("Could not save the app theme:", error);
        }
    },
}));
