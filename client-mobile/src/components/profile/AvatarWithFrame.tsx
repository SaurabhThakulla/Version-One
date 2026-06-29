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
    const hasFrame = Boolean(frame?.imageUrl);
    const avatarSize = hasFrame ? size * 0.76 : size;
    const frameSize = size * 2.34;

    return (
        <View style={[styles.root, { width: size, height: size }]}>
            <View
                style={[
                    styles.avatarBase,
                    {
                        width: avatarSize,
                        height: avatarSize,
                        borderRadius: avatarSize / 2,
                    },
                ]}
            >
                {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                    <Text style={[styles.initials, { fontSize: Math.max(16, avatarSize * 0.32) }]}>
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
                            width: frameSize,
                            height: frameSize,
                            zIndex:0,
                            left: (size - frameSize) / 2,
                            top: (size - frameSize) / 2,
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
        overflow: "visible",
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
        zIndex: 2,
    },
}));
