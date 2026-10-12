import React from "react";
import { Text, View } from "react-native";
import Svg, {
    Circle,
    Defs,
    Line,
    LinearGradient,
    Path,
    Polyline,
    Stop,
    Text as SvgText,
} from "react-native-svg";

import type { AuraActivityPoint } from "../../api/profile";
import { createThemedStyles, getColors, fonts } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type Props = {
    points: AuraActivityPoint[];
    /** A fixed top of the scale, e.g. 100 for a score; otherwise fitted to the data. */
    maxValue?: number;
    accessibilityLabel?: string;
};

const VIEWBOX_WIDTH = 320;
const VIEWBOX_HEIGHT = 142;
// Room on the left for the Y-axis value labels, matching the step chart.
const LEFT_PADDING = 28;
const RIGHT_PADDING = 12;
const VERTICAL_PADDING = 14;
const TICK_RATIOS = [0, 0.25, 0.5, 0.75, 1] as const;

// The x-labels sit in a plain RN row under the SVG; inset it to the same
// proportions as the graph area so the labels line up with the points.
const LEFT_INSET_PERCENT = `${(LEFT_PADDING / VIEWBOX_WIDTH) * 100}%`;
const RIGHT_INSET_PERCENT = `${(RIGHT_PADDING / VIEWBOX_WIDTH) * 100}%`;

// Compact so the axis and up to 12 points (yearly) read cleanly: 1200 -> "1.2k".
const formatAxisValue = (value: number) => {
    const rounded = Math.max(0, Math.round(value));
    if (rounded < 1000) {
        return String(rounded);
    }
    const thousands = rounded / 1000;
    const label = thousands >= 10 || Number.isInteger(thousands)
        ? Math.round(thousands).toString()
        : thousands.toFixed(1);
    return `${label}k`;
};

// Rounds the axis maximum up to a clean value (1, 2, 2.5, 5, 10 x a power of
// ten) so the gridline labels are tidy - same approach as the step chart.
const niceCeiling = (value: number) => {
    const safe = Math.max(1, Math.ceil(value));
    const magnitude = 10 ** Math.floor(Math.log10(safe));
    const normalized = safe / magnitude;
    const niceNormalized =
        normalized <= 1 ? 1
            : normalized <= 2 ? 2
                : normalized <= 2.5 ? 2.5
                    : normalized <= 5 ? 5
                        : 10;
    return niceNormalized * magnitude;
};

export default function AuraEarnedLineChart({
    points,
    maxValue,
    accessibilityLabel = "Aura earned per day",
}: Props) {
    const colorScheme = useThemeStore((state) => state.scheme);
    const palette = getColors(colorScheme);
    const highestAura = Math.max(...points.map((point) => point.aura), 0);
    // Pad the peak a little so the top point sits under the max gridline.
    const chartMax = maxValue ?? niceCeiling(highestAura * 1.15);
    const graphWidth = VIEWBOX_WIDTH - LEFT_PADDING - RIGHT_PADDING;
    const graphHeight = VIEWBOX_HEIGHT - VERTICAL_PADDING * 2;
    const xStep = points.length > 1 ? graphWidth / (points.length - 1) : 0;
    const coordinates = points.map((point, index) => ({
        x: points.length === 1
            ? LEFT_PADDING + graphWidth / 2
            : LEFT_PADDING + xStep * index,
        y: VERTICAL_PADDING + (1 - point.aura / chartMax) * graphHeight,
    }));
    const polylinePoints = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
    // Closes the line down to the baseline (the 0 gridline) and back, so the
    // area under it can be filled rather than just the stroke.
    const baselineY = VERTICAL_PADDING + graphHeight;
    const areaPath = coordinates.length > 0
        ? [
            `M ${coordinates[0]!.x},${baselineY}`,
            ...coordinates.map(({ x, y }) => `L ${x},${y}`),
            `L ${coordinates[coordinates.length - 1]!.x},${baselineY}`,
            "Z",
        ].join(" ")
        : "";

    return (
        <View accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
            <Svg
                width="100%"
                height={VIEWBOX_HEIGHT}
                viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
            >
                <Defs>
                    <LinearGradient id="auraAreaGradient" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={palette.accent} stopOpacity={0.32} />
                        <Stop offset="1" stopColor={palette.accent} stopOpacity={0.02} />
                    </LinearGradient>
                </Defs>

                {TICK_RATIOS.map((ratio) => {
                    const y = VERTICAL_PADDING + ratio * graphHeight;
                    const tickValue = chartMax * (1 - ratio);

                    return (
                        <React.Fragment key={ratio}>
                            <SvgText
                                x={LEFT_PADDING - 8}
                                y={y + 4}
                                fill={palette.textTertiary}
                                fontFamily={fonts.labelStrong}
                                fontSize={9}
                                textAnchor="end"
                            >
                                {formatAxisValue(tickValue)}
                            </SvgText>
                            <Line
                                x1={LEFT_PADDING}
                                x2={VIEWBOX_WIDTH - RIGHT_PADDING}
                                y1={y}
                                y2={y}
                                stroke={palette.borderSoft}
                                strokeWidth={1}
                                strokeDasharray={ratio === 1 ? undefined : "4 6"}
                            />
                        </React.Fragment>
                    );
                })}
                {areaPath ? (
                    <Path d={areaPath} fill="url(#auraAreaGradient)" stroke="none" />
                ) : null}
                <Polyline
                    points={polylinePoints}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {coordinates.map(({ x, y }, index) => (
                    <Circle
                        key={`${points[index]?.label ?? index}-${index}`}
                        cx={x}
                        cy={y}
                        r={4}
                        fill={palette.homeCardSurface}
                        stroke={palette.accent}
                        strokeWidth={2}
                    />
                ))}
            </Svg>

            <View style={styles.labelsRow}>
                {points.map((point, index) => (
                    <Text
                        key={`${point.label}-${index}`}
                        numberOfLines={1}
                        style={styles.label}
                    >
                        {point.label}
                    </Text>
                ))}
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    labelsRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: LEFT_INSET_PERCENT,
        paddingRight: RIGHT_INSET_PERCENT,
    },
    label: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 8,
        textAlign: "center",
    },
}));
