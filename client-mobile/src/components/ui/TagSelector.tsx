import { useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors as themeColors, createThemedStyles, fonts, radii } from "../../styling/theme";

type Props = {
    options: readonly string[];
    value: string | null;
    onChange: (value: string) => void;
    disabled?: boolean;
    placeholder?: string;
    /** Accent used to highlight the open state and selected option. */
    accentColor?: string;
};

/**
 * A dropdown for picking a single tag. Renders a trigger showing the current
 * selection (or placeholder); tapping it expands an inline, scrollable menu of
 * options. Used wherever a post tag is chosen (create composer, edit modal).
 */
export default function TagSelector({
    options,
    value,
    onChange,
    disabled = false,
    placeholder = "Select a tag",
    accentColor = themeColors.accent,
}: Props) {
    const [open, setOpen] = useState(false);

    const handleSelect = (option: string) => {
        onChange(option);
        setOpen(false);
    };

    return (
        <View>
            <TouchableOpacity
                style={[styles.trigger, open && { borderColor: accentColor }]}
                onPress={() => setOpen((prev) => !prev)}
                disabled={disabled}
                activeOpacity={1}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={value ? `${value} tag selected` : placeholder}
            >
                <Text
                    style={[styles.triggerText, !value && styles.placeholderText]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                >
                    {value || placeholder}
                </Text>
                <Ionicons
                    name={open ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={themeColors.textSecondary}
                />
            </TouchableOpacity>

            {open ? (
                <ScrollView
                    style={styles.menu}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {options.map((option, index) => {
                        const selected = option === value;
                        return (
                            <TouchableOpacity
                                key={option}
                                style={[
                                    styles.option,
                                    index > 0 && styles.optionDivider,
                                    selected && { backgroundColor: themeColors.accentSoft },
                                ]}
                                onPress={() => handleSelect(option)}
                                activeOpacity={1}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                            >
                                <Text
                                    style={[
                                        styles.optionText,
                                        selected && { color: accentColor, fontFamily: fonts.labelStrong },
                                    ]}
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {option}
                                </Text>
                                {selected ? (
                                    <Ionicons name="checkmark" size={16} color={accentColor} />
                                ) : null}
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    trigger: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    triggerText: {
        flex: 1,
        minWidth: 0,
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 15,
    },
    placeholderText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
    },
    menu: {
        marginTop: 6,
        maxHeight: 220,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    option: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 13,
    },
    optionDivider: {
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    optionText: {
        flex: 1,
        minWidth: 0,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
}));
