import { createThemedStyles } from "../../styling/theme";
import { useState } from "react";
import {
    Text,
    TextInput,
    View,
    StyleSheet,
    TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, inputStyle, spacing, type } from "../../styling/theme";

type Props = {
    label: string;
    placeholder: string;
    value?: string;
    onChangeText?: (text: string) => void;
    secureTextEntry?: boolean;
    keyboardType?: "default" | "email-address" | "numeric" | "phone-pad";
    autoCapitalize?: "none" | "sentences" | "words" | "characters";
};

export default function CustomInput({
    label,
    placeholder,
    value,
    onChangeText,
    secureTextEntry,
    keyboardType,
    autoCapitalize = "none",
}: Props) {
    const [emailFocused, setEmailFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    return (
        <View style={styles.wrapper}>
            <Text style={styles.label}>
                {label}
            </Text>

            <View style={styles.inputContainer}>
                <TextInput
                    placeholder={placeholder}
                    value={value}
                    onChangeText={onChangeText}
                    secureTextEntry={secureTextEntry && !showPassword}
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    placeholderTextColor={colors.textTertiary}
                    numberOfLines={1}
                    style={[
                        styles.input,
                        emailFocused && styles.inputFocused
                    ]}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => setEmailFocused(false)}
                />
                {secureTextEntry && (
                    <TouchableOpacity
                        style={styles.eyeIcon}
                        onPress={() => setShowPassword(!showPassword)}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={showPassword ? "eye" : "eye-off"}
                            size={18}
                            color={colors.accent}
                        />
                    </TouchableOpacity>
                )}
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    wrapper: {
        marginBottom: spacing.lg,
    },

    inputContainer: {
        flexDirection: "row",
        alignItems: "center",
        position: "relative",
    },

    label: {
        ...type.label,
        color: colors.textTertiary,
        marginBottom: spacing.sm,
    },

    input: {
        ...inputStyle,
        flex: 1,
        minHeight: 48,
        paddingHorizontal: spacing.lg,
        paddingRight: 44,
        paddingVertical: spacing.sm,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    inputFocused: {
        borderColor: colors.accent,
    },

    eyeIcon: {
        position: "absolute",
        right: 12,
        minHeight: 40,
        justifyContent: "center",
        paddingHorizontal: 8,
    },
}));
