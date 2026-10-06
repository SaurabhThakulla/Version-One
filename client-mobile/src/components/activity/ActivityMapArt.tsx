import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { colors } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type ActivityMapArtProps = {
    style?: StyleProp<ViewStyle>;
};

// A made-up bit of town, drawn rather than shipped as an image so it follows
// the theme: a shoreline, a street grid, two main roads and a route on them.
const WATER =
    "M0 70 C18 64 30 78 44 92 C58 106 50 124 64 138 C74 148 70 156 72 160 L0 160 Z";

const MAIN_ROADS = [
    "M52 0 C58 30 64 52 78 70 C92 88 118 92 160 86",
    "M78 70 C84 96 82 128 90 160",
    "M160 40 C130 44 104 52 78 70",
];

const STREETS = [
    "M0 22 C20 18 34 30 56 26",
    "M14 0 C16 20 8 36 18 50",
    "M30 44 C44 40 56 50 66 58",
    "M96 0 C98 18 108 30 104 52",
    "M120 0 C122 14 134 22 132 42",
    "M104 52 C120 60 140 58 160 64",
    "M96 110 C112 104 132 112 160 108",
    "M104 88 C110 104 106 124 114 140",
    "M130 90 C136 108 128 124 138 140",
    "M90 138 C108 134 128 142 160 136",
    "M114 140 C118 150 116 156 118 160",
    "M68 12 C80 16 88 8 100 12",
];

// Along the main roads, so it reads as a route actually taken.
const ROUTE = "M58 28 C62 48 68 58 78 70 C92 88 118 92 146 88";

export default function ActivityMapArt({ style }: ActivityMapArtProps) {
    // Re-render on theme change; `colors` reads the current scheme.
    useThemeStore((state) => state.scheme);

    return (
        <Svg viewBox="0 0 160 160" style={style} pointerEvents="none">
            <Defs>
                {/* Fades the left edge into the card, under the text. */}
                <LinearGradient id="activityMapFade" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={colors.homeCardSurface} stopOpacity={1} />
                    <Stop offset="0.45" stopColor={colors.homeCardSurface} stopOpacity={0} />
                </LinearGradient>
            </Defs>

            <Path d={WATER} fill={colors.accent} fillOpacity={0.22} />

            <G stroke={colors.text} strokeLinecap="round" fill="none">
                {STREETS.map((d) => (
                    <Path key={d} d={d} strokeWidth={2} strokeOpacity={0.16} />
                ))}
                {MAIN_ROADS.map((d) => (
                    <Path key={d} d={d} strokeWidth={4.5} strokeOpacity={0.3} />
                ))}
            </G>

            <Path
                d={ROUTE}
                stroke={colors.accent}
                strokeWidth={3.5}
                strokeLinecap="round"
                fill="none"
            />
            <Circle cx={58} cy={28} r={4} fill={colors.homeCardSurface} stroke={colors.accent} strokeWidth={2.5} />
            <Circle cx={146} cy={88} r={6} fill={colors.accent} stroke={colors.homeCardSurface} strokeWidth={2.5} />

            <Rect x={0} y={0} width={160} height={160} fill="url(#activityMapFade)" />
        </Svg>
    );
}
