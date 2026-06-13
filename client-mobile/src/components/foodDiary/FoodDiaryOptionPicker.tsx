import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Check, ChevronDown, X } from "lucide-react-native";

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
    title,
    value,
    options,
    onChange,
}: Props<Value>) {
    const [isOpen, setIsOpen] = useState(false);
    const selectedOption = options.find((option) => option.value === value);

    const close = () => setIsOpen(false);

    return (
        <>
            <Text style={styles.label}>{label}</Text>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${selectedOption?.label ?? value}`}
                accessibilityState={{ expanded: isOpen }}
                activeOpacity={0.84}
                style={styles.trigger}
                onPress={() => setIsOpen(true)}
            >
                <Text style={styles.triggerText}>
                    {selectedOption?.label ?? value}
                </Text>
                <ChevronDown color={colors.textMuted} size={18} />
            </TouchableOpacity>

            <Modal
                visible={isOpen}
                transparent
                animationType="slide"
                onRequestClose={close}
            >
                <View style={styles.modalRoot}>
                    <Pressable style={styles.backdrop} onPress={close} />
                    <View style={styles.sheet}>
                        <View style={styles.handle} />
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>{title}</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Close ${title}`}
                                style={styles.closeButton}
                                onPress={close}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            style={styles.optionScroll}
                            contentContainerStyle={styles.optionList}
                            showsVerticalScrollIndicator={false}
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
                                            close();
                                        }}
                                    >
                                        <Text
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
                </View>
            </Modal>
        </>
    );
}

const styles = createThemedStyles((colors) => ({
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
    },
    triggerText: {
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    modalRoot: {
        flex: 1,
        justifyContent: "flex-end",
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: colors.overlay,
    },
    sheet: {
        maxHeight: "78%",
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.xxl,
        backgroundColor: colors.card,
    },
    handle: {
        width: 42,
        height: 4,
        marginTop: spacing.sm,
        marginBottom: spacing.md,
        borderRadius: radii.pill,
        alignSelf: "center",
        backgroundColor: colors.borderStrong,
    },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    sheetTitle: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    closeButton: {
        width: 36,
        height: 36,
        borderRadius: radii.small,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    optionScroll: {
        marginTop: spacing.md,
    },
    optionList: {
        gap: spacing.sm,
        paddingBottom: spacing.md,
    },
    option: {
        minHeight: 48,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.surface,
    },
    optionSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    optionText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    optionTextSelected: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
    },
}));
