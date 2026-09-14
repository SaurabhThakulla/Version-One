import React from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";

import { createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

export type ActivityStatTileProps = {
    label: string;
    value: string;
    unit?: string;
    hint?: string;
    /** Fills the row, for the one metric that leads. */
    wide?: boolean;
    style?: StyleProp<ViewStyle>;
};

/**
 * One metric, sized to be read at a glance.
 *
 * Deliberately renders nothing clever when a value is missing: callers pass
 * "—" and omit the unit, because a dash is honest about a metric the device
 * never measured in a way that a zero is not.
 */
export default function ActivityStatTile({
    label,
    value,
    unit,
    hint,
    wide = false,
    style,
}: ActivityStatTileProps) {
    return (
        <View style={[styles.tile, wide && styles.tileWide, style]}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.valueRow}>
                <Text style={[styles.value, wide && styles.valueWide]}>{value}</Text>
                {unit ? <Text style={styles.unit}>{unit}</Text> : null}
            </View>
            {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    tile: {
        flexGrow: 1,
        flexBasis: "30%",
        minWidth: 96,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    tileWide: {
        flexBasis: "100%",
    },
    label: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.7,
        textTransform: "uppercase",
    },
    valueRow: {
        marginTop: 4,
        flexDirection: "row",
        alignItems: "baseline",
        gap: 4,
    },
    value: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 24,
        lineHeight: 30,
    },
    valueWide: {
        fontSize: 40,
        lineHeight: 48,
    },
    unit: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    hint: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 15,
    },
}));
