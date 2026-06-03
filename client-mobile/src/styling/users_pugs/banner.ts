import { StyleSheet } from "react-native";
import { colors } from "../theme";

const BjpBg = require("../../../assets/bannners/Bjp.png");
const SunsetBg = require("../../../assets/bannners/sunset.png");
const VintageBg = require("../../../assets/bannners/vintage_city.png");

export const LEVEL_THEMES = {
    1: {
        border: colors.border,
        glow: colors.accentSoft,
        accent: colors.accent,
        shine: colors.accentSoft,
        gradientColors: [
            "rgba(255,255,255,0.06)",
            "rgba(200,210,230,0.03)",
            "rgba(255,255,255,0.06)"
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
            "rgba(255,255,255,0.06)",
            "rgba(200,210,230,0.03)",
            "rgba(255,255,255,0.06)"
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
            "rgba(180,20,0,0.45)",
            "rgba(255,80,0,0.28)",
            "rgba(255,140,0,0.08)"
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
            "rgba(30,60,140,0.35)",
            "rgba(80,140,255,0.18)",
            "rgba(180,220,255,0.08)"
        ] as string[],
        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },
    },
};

export const DEFAULT_LEVEL = 5;

const LEVEL_KEYS = Object.keys(LEVEL_THEMES)
    .map((key) => Number(key))
    .filter((key) => Number.isFinite(key))
    .sort((left, right) => left - right) as Array<keyof typeof LEVEL_THEMES>;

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
    const theme = LEVEL_THEMES[getThemeLevelKey(level)];

    return "banner" in theme ? theme.banner : VintageBg;
};

export const createLevelStyles = function (level = DEFAULT_LEVEL) {
    normalizeLevel(level);

    return StyleSheet.create({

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
    });
};

export const getLevelGradient = (level = DEFAULT_LEVEL) => {
    const t = LEVEL_THEMES[getThemeLevelKey(level)];

    return {
        colors: t.gradientColors,
        start: t.gradientStart,
        end: t.gradientEnd,
    };
};
