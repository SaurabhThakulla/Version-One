import { Image, Text, View } from "react-native";

import type { ProfileCatalogItem } from "../../api/profile";
import { createThemedStyles, fonts } from "../../styling/theme";

type Props = {
    avatarUrl?: string | null;
    frame?: ProfileCatalogItem | null;
    initials: string;
    size?: number;
};

export default function AvatarWithFrame({
    avatarUrl,
    frame,
    initials,
    size = 72,
}: Props) {
    return (
        <View style={[styles.root, { width: size, height: size }]}>
            <View
                style={[
                    styles.avatarBase,
                    {
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                    },
                ]}
            >
                {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                    <Text style={[styles.initials, { fontSize: Math.max(16, size * 0.32) }]}>
                        {initials}
                    </Text>
                )}
            </View>
            {frame?.imageUrl ? (
                <Image
                    source={{ uri: frame.imageUrl }}
                    resizeMode="contain"
                    style={[
                        styles.frameImage,
                        {
                            width: size * 1.2,
                            height: size * 1.2,
                            left: size * -0.1,
                            top: size * -0.1,
                        },
                    ]}
                />
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        alignItems: "center",
        justifyContent: "center",
    },
    avatarBase: {
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: colors.accent,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    avatarImage: {
        width: "100%",
        height: "100%",
    },
    initials: {
        color: colors.onAccent,
        fontFamily: fonts.heading,
        fontWeight: "900",
    },
    frameImage: {
        position: "absolute",
    },
}));
