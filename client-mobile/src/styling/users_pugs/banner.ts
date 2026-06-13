import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors } from "../theme";

const BjpBg = require("../../../assets/bannners/Bjp.png");
const SunsetBg = require("../../../assets/bannners/sunset.png");
const VintageBg = require("../../../assets/bannners/vintage_city.png");

const createLevelThemes = () => ({
    1: {
        border: colors.border,
        glow: colors.accentSoft,
        accent: colors.accent,
        shine: colors.accentSoft,
        gradientColors: [
            colors.borderSoft,
            colors.borderSoft,
            colors.borderSoft
        ] as string[],

        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },
    },
    2: {
        banner: BjpBg,
        border: colors.border,
        glow: colors.accentSoft,
        accent: colors.accent,
        shine: colors.accentSoft,
        gradientColors: [
            colors.borderSoft,
            colors.borderSoft,
            colors.borderSoft
        ] as string[],

        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },
    },

    3: {
        banner: SunsetBg,
        border: colors.accentBorder,
        glow: colors.accentSoft,
        accent: colors.accent,
        shine: colors.accentSoft,
        gradientColors: [
            colors.dangerBorder,
            colors.dangerSoft,
            colors.dangerSoft
        ] as string[],

        gradientStart: { x: 0.5, y: 1 },
        gradientEnd: { x: 0.5, y: 0 },
    },

    4: {
        banner: VintageBg,
        border: colors.accentBorder,
        glow: colors.accentSoft,
        accent: colors.accent,
        shine: colors.accentSoft,

        gradientColors: [
            colors.accentStrong,
            colors.accentStrong,
            colors.accentSoft
        ] as string[],
        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },
    },
});

export const DEFAULT_LEVEL = 5;

const LEVEL_KEYS = [1, 2, 3, 4] as const;

export const normalizeLevel = (level = DEFAULT_LEVEL) => {
    const parsedLevel = Math.floor(Number(level));

    if (!Number.isFinite(parsedLevel) || parsedLevel < 1) {
        return DEFAULT_LEVEL;
    }

    return parsedLevel;
};

const getThemeLevelKey = (level = DEFAULT_LEVEL) => {
    const parsedLevel = normalizeLevel(level);
    const levelIndex = (parsedLevel - 1) % LEVEL_KEYS.length;

    return LEVEL_KEYS[levelIndex] || LEVEL_KEYS[0];
};

export const getLevelBanner = (level = DEFAULT_LEVEL) => {
    const theme = createLevelThemes()[getThemeLevelKey(level)];

    return "banner" in theme ? theme.banner : VintageBg;
};

export const createLevelStyles = function (level = DEFAULT_LEVEL) {
    normalizeLevel(level);

    return createThemedStyles((colors) => ({

        levelHeroCard: {
            borderWidth: 1,
            borderColor: colors.border,
        },

        levelHeroShine: {
            backgroundColor: colors.accentSoft,
        },

        levelHeroGlow: {
            backgroundColor: "transparent",
        },

        levelAvatarBorder: {
            borderWidth: 1,
            borderColor: colors.accent,
        },

        levelBadge: {
            borderWidth: 1,
            borderColor: colors.accentBorder,
            backgroundColor: colors.accentSoft,
        },

        levelBadgeText: {
            color: colors.accent,
        },

        levelBadgeDot: {
            backgroundColor: colors.accent,
        },
    }));
};

export const getLevelGradient = (level = DEFAULT_LEVEL) => {
    const t = createLevelThemes()[getThemeLevelKey(level)];

    return {
        colors: t.gradientColors,
        start: t.gradientStart,
        end: t.gradientEnd,
    };
};
