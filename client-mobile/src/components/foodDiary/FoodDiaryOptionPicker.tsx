import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import {
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Check, ChevronDown } from "lucide-react-native";

import { colors, fonts, radii, spacing } from "../../styling/theme";

export type FoodDiaryPickerOption<Value extends string> = {
    value: Value;
    label: string;
};

type Props<Value extends string> = {
    label: string;
    title: string;
    value: Value;
    options: Array<FoodDiaryPickerOption<Value>>;
    onChange: (value: Value) => void;
};

export default function FoodDiaryOptionPicker<Value extends string>({
    label,
    value,
    options,
    onChange,
}: Props<Value>) {
    const [isOpen, setIsOpen] = useState(false);
    const selectedOption = options.find((option) => option.value === value);

    return (
        <View style={[styles.container, isOpen && styles.containerOpen]}>
            <Text style={styles.label}>{label}</Text>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${selectedOption?.label ?? value}`}
                accessibilityState={{ expanded: isOpen }}
                activeOpacity={0.84}
                style={[
                    styles.trigger,
                    isOpen && styles.triggerOpen,
                ]}
                onPress={() => setIsOpen((current) => !current)}
            >
                <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={styles.triggerText}
                >
                    {selectedOption?.label ?? value}
                </Text>
                <ChevronDown
                    color={colors.textMuted}
                    size={18}
                    style={isOpen ? styles.chevronOpen : undefined}
                />
            </TouchableOpacity>

            {isOpen ? (
                <View style={styles.dropdown}>
                    <ScrollView
                        nestedScrollEnabled
                        style={styles.optionScroll}
                        contentContainerStyle={styles.optionList}
                        showsVerticalScrollIndicator
                    >
                        {options.map((option) => {
                            const isSelected = option.value === value;

                            return (
                                <TouchableOpacity
                                    key={option.value}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: isSelected }}
                                    activeOpacity={0.84}
                                    style={[
                                        styles.option,
                                        isSelected && styles.optionSelected,
                                    ]}
                                    onPress={() => {
                                        onChange(option.value);
                                        setIsOpen(false);
                                    }}
                                >
                                    <Text
                                        numberOfLines={1}
                                        ellipsizeMode="tail"
                                        style={[
                                            styles.optionText,
                                            isSelected && styles.optionTextSelected,
                                        ]}
                                    >
                                        {option.label}
                                    </Text>
                                    {isSelected ? (
                                        <Check color={colors.accent} size={18} strokeWidth={2.6} />
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        position: "relative",
        zIndex: 1,
    },
    containerOpen: {
        zIndex: 30,
    },
    label: {
        marginTop: spacing.md,
        marginBottom: 6,
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    trigger: {
        minHeight: 47,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.surface,
        overflow: "hidden",
    },
    triggerOpen: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderColor: colors.accent,
    },
    triggerText: {
        flex: 1,
        marginRight: spacing.sm,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    chevronOpen: {
        transform: [{ rotate: "180deg" }],
    },
    dropdown: {
        maxHeight: 220,
        borderWidth: 1,
        borderTopWidth: 0,
        borderColor: colors.accent,
        borderBottomLeftRadius: radii.input,
        borderBottomRightRadius: radii.input,
        backgroundColor: colors.surface,
        overflow: "hidden",
    },
    optionScroll: {
        flexGrow: 0,
    },
    optionList: {
        paddingVertical: 4,
    },
    option: {
        minHeight: 44,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.surface,
        overflow: "hidden",
    },
    optionSelected: {
        backgroundColor: colors.accentSoft,
    },
    optionText: {
        flex: 1,
        marginRight: spacing.sm,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    optionTextSelected: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
    },
}));
