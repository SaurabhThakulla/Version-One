import { Text, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import type { AuraActivityPoint } from "../../api/profile";
import { createThemedStyles, getColors, fonts } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type Props = {
    points: AuraActivityPoint[];
};

const VIEWBOX_WIDTH = 320;
const VIEWBOX_HEIGHT = 142;
const HORIZONTAL_PADDING = 12;
const VERTICAL_PADDING = 12;

export default function AuraEarnedLineChart({ points }: Props) {
    const colorScheme = useThemeStore((state) => state.scheme);
    const palette = getColors(colorScheme);
    const highestAura = Math.max(...points.map((point) => point.aura), 1);
    const graphWidth = VIEWBOX_WIDTH - HORIZONTAL_PADDING * 2;
    const graphHeight = VIEWBOX_HEIGHT - VERTICAL_PADDING * 2;
    const xStep = points.length > 1 ? graphWidth / (points.length - 1) : 0;
    const coordinates = points.map((point, index) => ({
        x: HORIZONTAL_PADDING + xStep * index,
        y: VERTICAL_PADDING + graphHeight - (point.aura / highestAura) * graphHeight,
    }));
    const polylinePoints = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");

    return (
        <View accessibilityRole="image" accessibilityLabel="Aura earned line graph">
            <Svg
                width="100%"
                height={VIEWBOX_HEIGHT}
                viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
            >
                {[0, 0.5, 1].map((position) => {
                    const y = VERTICAL_PADDING + graphHeight * position;
                    return (
                        <Line
                            key={position}
                            x1={HORIZONTAL_PADDING}
                            x2={VIEWBOX_WIDTH - HORIZONTAL_PADDING}
                            y1={y}
                            y2={y}
                            stroke={palette.borderSoft}
                            strokeWidth={1}
                        />
                    );
                })}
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
    },
    label: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 8,
        textAlign: "center",
    },
}));
