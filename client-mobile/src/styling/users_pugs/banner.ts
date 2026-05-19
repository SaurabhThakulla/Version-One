import { StyleSheet } from "react-native";

export const LEVEL_THEMES = {
    1: {
        border: "rgba(255,255,255,0.08)",
        glow: "rgba(255,255,255,0.12)",
        accent: "#E5E7EB",
        shine: "rgba(255,255,255,0.05)",

        // Gradient tokens
        gradientColors: ["rgba(255,255,255,0.06)", "rgba(200,210,230,0.03)", "rgba(255,255,255,0.06)"] as string[],
        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },

        // Animation config
        animation: {
            type: "shimmer" as const,
            duration: 2800,
            glowPulseMin: 0.08,
            glowPulseMax: 0.22,
            glowPulseDuration: 2400,
        },
    },

    2: {
        border: "#FF6B35",
        glow: "rgba(255,107,53,0.45)",
        accent: "#FF6B35",
        shine: "rgba(255,107,53,0.16)",

        gradientColors: ["rgba(180,20,0,0.45)", "rgba(255,80,0,0.28)", "rgba(255,140,0,0.08)"] as string[],
        gradientStart: { x: 0.5, y: 1 },
        gradientEnd: { x: 0.5, y: 0 },

        animation: {
            type: "flicker" as const,
            duration: 900,
            glowPulseMin: 0.3,
            glowPulseMax: 0.7,
            glowPulseDuration: 900,
        },
    },

    3: {
        border: "#79A8FF",
        glow: "rgba(121,168,255,0.45)",
        accent: "#79A8FF",
        shine: "rgba(121,168,255,0.14)",

        gradientColors: ["rgba(30,60,140,0.35)", "rgba(80,140,255,0.18)", "rgba(180,220,255,0.08)"] as string[],
        gradientStart: { x: 0, y: 0 },
        gradientEnd: { x: 1, y: 1 },

        animation: {
            type: "pulse" as const,
            duration: 2200,
            glowPulseMin: 0.2,
            glowPulseMax: 0.55,
            glowPulseDuration: 2200,
        },
    },

    4: {
        border: "#FFD700",
        glow: "rgba(255,215,0,0.5)",
        accent: "#FFD700",
        shine: "rgba(255,215,0,0.16)",

        gradientColors: ["rgba(255,215,0,0.22)", "rgba(255,180,0,0.12)", "rgba(200,120,0,0.06)"] as string[],
        gradientStart: { x: 0.5, y: 0.5 },
        gradientEnd: { x: 1, y: 1 },

        animation: {
            type: "rotate" as const,
            duration: 8000,
            glowPulseMin: 0.35,
            glowPulseMax: 0.8,
            glowPulseDuration: 2000,
        },
    },

    5: {
        border: "#B44FFF",
        glow: "rgba(180,79,255,0.5)",
        accent: "#B44FFF",
        shine: "rgba(180,79,255,0.18)",

        gradientColors: ["rgba(60,0,100,0.55)", "rgba(100,20,160,0.32)", "rgba(180,79,255,0.12)"] as string[],
        gradientStart: { x: 0, y: 1 },
        gradientEnd: { x: 1, y: 0 },

        animation: {
            type: "orbit" as const,
            duration: 3200,
            glowPulseMin: 0.25,
            glowPulseMax: 0.65,
            glowPulseDuration: 4000,
        },
    },
};

export const createLevelStyles = function (level = 1) {

    const theme = LEVEL_THEMES[level as keyof typeof LEVEL_THEMES] || LEVEL_THEMES[1];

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

        // Glow pulse overlay — apply to an absolutely positioned View over the card
        levelGlowOverlay: {
            ...StyleSheet.absoluteFillObject,
            borderRadius: 16,
            backgroundColor: theme.shine,
            shadowColor: theme.glow,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: theme.animation.glowPulseMax,
            shadowRadius: 32,
            elevation: 0,
        },

    });
};

// ─── Re-export animation config accessor ───────────────────────────────────
// Lets consuming components grab animation params without re-importing LEVEL_THEMES
export const getLevelAnimation = (level = 1) =>
    (LEVEL_THEMES[level as keyof typeof LEVEL_THEMES] || LEVEL_THEMES[1]).animation;

export const getLevelGradient = (level = 1) => {
    const t = LEVEL_THEMES[level as keyof typeof LEVEL_THEMES] || LEVEL_THEMES[1];
    return {
        colors: t.gradientColors,
        start: t.gradientStart,
        end: t.gradientEnd,
    };
};