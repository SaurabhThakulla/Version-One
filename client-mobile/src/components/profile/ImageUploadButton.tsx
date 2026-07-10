import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import type { ComponentProps } from "react";
import { Text, TouchableOpacity } from "react-native";

import type { ProfileImagePayload } from "../../api/profile";
import { colors, createThemedStyles, fonts } from "../../styling/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

type Props = {
    label: string;
    iconName?: IconName;
    aspect?: [number, number];
    disabled?: boolean;
    onImagePicked: (payload: ProfileImagePayload) => Promise<void> | void;
    onError?: (message: string) => void;
};

export default function ImageUploadButton({
    label,
    iconName = "image-outline",
    aspect = [1, 1],
    disabled = false,
    onImagePicked,
    onError,
}: Props) {
    const handlePress = async () => {
        if (disabled) {
            return;
        }

        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            onError?.("Photo library permission is required.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect,
            quality: 0.88,
            base64: true,
        });

        if (result.canceled) {
            return;
        }

        const asset = result.assets[0];
        if (!asset?.base64) {
            onError?.("Could not read the selected image.");
            return;
        }

        const payload: ProfileImagePayload = { image: asset.base64 };
        if (asset.mimeType) {
            payload.mimeType = asset.mimeType;
        }

        await onImagePicked(payload);
    };

    return (
        <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.84}
            disabled={disabled}
            style={[styles.button, disabled && styles.buttonDisabled]}
            onPress={() => {
                void handlePress();
            }}
        >
            <Ionicons name={iconName} size={17} color={colors.accent} />
            <Text style={styles.label}>{label}</Text>
        </TouchableOpacity>
    );
}

const styles = createThemedStyles((colors) => ({
    button: {
        flex: 1,
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 9,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.elevated,
    },
    buttonDisabled: {
        opacity: 0.55,
    },
    label: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "900",
    },
}));
