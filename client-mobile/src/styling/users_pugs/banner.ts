import { StyleSheet } from "react-native";

const BjpBg = require("../../../assets/bannners/Bjp.png");
const SunsetBg = require("../../../assets/bannners/sunset.png");
const VintageBg = require("../../../assets/bannners/vintage_city.png");

export const LEVEL_THEMES = {
    1: {
        border: "rgba(255,255,255,0.08)",
        glow: "rgba(255,255,255,0.12)",
        accent: "#E5E7EB",
        shine: "rgba(255,255,255,0.05)",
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
        border: "rgba(255,255,255,0.08)",
        glow: "rgba(255,255,255,0.12)",
        accent: "#E5E7EB",
        shine: "rgba(255,255,255,0.05)",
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
        border: "#FF6B35",
        glow: "rgba(255,107,53,0.45)",
        accent: "#FF6B35",
        shine: "rgba(255,107,53,0.16)",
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
        border: "#79A8FF",
        glow: "rgba(121,168,255,0.45)",
        accent: "#79A8FF",
        shine: "rgba(121,168,255,0.14)",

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
    const theme = LEVEL_THEMES[getThemeLevelKey(level)];

    return StyleSheet.create({

        levelHeroCard: {
            borderWidth: 1.5,
            borderColor: theme.border,

            shadowColor: theme.glow,

            shadowOffset: {
                width: 0,
                height: 10,
            },

            shadowOpacity: 0.45,
            shadowRadius: 24,
            elevation: 14,
        },

        levelHeroShine: {
            backgroundColor: theme.shine,
        },

        levelHeroGlow: {
            backgroundColor: theme.glow,
        },

        levelAvatarBorder: {
            borderWidth: 2.5,
            borderColor: theme.border,

            shadowColor: theme.glow,

            shadowOffset: {
                width: 0,
                height: 6,
            },

            shadowOpacity: 0.35,
            shadowRadius: 16,
            elevation: 8,
        },

        levelBadge: {
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.shine,
        },

        levelBadgeText: {
            color: theme.accent,
        },

        levelBadgeDot: {
            backgroundColor: theme.accent,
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
