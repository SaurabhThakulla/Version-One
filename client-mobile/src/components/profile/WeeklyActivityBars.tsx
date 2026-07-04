import { Text, View } from "react-native";

import { createThemedStyles } from "../../styling/theme";

type Props = {
    /** Bar values, one per label in `days`. */
    values: number[];
    /** Day labels rendered under each bar (e.g. ["Mon", ... "Sun"]). */
    days: string[];
    /** Highlight the last bar (used to mark "today"). */
    highlightLastDay?: boolean;
};

/**
 * Presentational 7-day activity bar chart. No data fetching — values and
 * labels are passed in by the parent screen.
 */
export default function WeeklyActivityBars({
    values,
    days,
    highlightLastDay = false,
}: Props) {
    const highestValue = Math.max(...values, 0);
    const max = Math.max(highestValue * 1.1, 1);

    return (
        <View style={styles.bars}>
            {days.map((day, index) => {
                const value = values[index] ?? 0;
                const percentage = Math.min((value / max) * 100, 100);
                const isActive = highlightLastDay && index === days.length - 1;

                return (
                    <View key={`${day}-${index}`} style={styles.barWrap}>
                        <Text style={[styles.barValue, isActive && styles.activeText]}>
                            {value}
                        </Text>
                        <View style={styles.barTrack}>
                            <View style={[styles.barFill, { height: `${percentage}%` }]} />
                        </View>
                        <Text style={[styles.barDay, isActive && styles.activeText]}>
                            {day}
                        </Text>
                    </View>
                );
            })}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    bars: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        height: 140,
        gap: 6,
    },
    barWrap: {
        flex: 1,
        alignItems: "center",
        gap: 6,
    },
    barTrack: {
        flex: 1,
        width: "100%",
        backgroundColor: colors.borderSoft,
        borderRadius: 6,
        justifyContent: "flex-end",
        overflow: "hidden",
    },
    barFill: {
        width: "100%",
        backgroundColor: colors.accent,
        borderRadius: 6,
    },
    barValue: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "700",
    },
    barDay: {
        color: colors.success,
        fontSize: 9,
    },
    activeText: {
        color: colors.accent,
    },
}));
