import type { ReactNode } from "react";
import { ImageBackground, View } from "react-native";

import { createThemedStyles } from "../../styling/theme";

type Props = {
    bannerUrl?: string | null;
    height?: number;
    children?: ReactNode;
};

export default function ProfileBanner({
    bannerUrl,
    height = 128,
    children,
}: Props) {
    const content = (
        <>
            <View style={styles.scrim} />
            {children}
        </>
    );

    if (bannerUrl) {
        return (
            <ImageBackground
                source={{ uri: bannerUrl }}
                resizeMode="cover"
                style={[styles.root, { minHeight: height }]}
                imageStyle={styles.image}
            >
                {content}
            </ImageBackground>
        );
    }

    return <View style={[styles.root, styles.empty, { minHeight: height }]}>{content}</View>;
}

const styles = createThemedStyles((colors) => ({
    root: {
        overflow: "hidden",
        backgroundColor: colors.surfaceMuted,
    },
    empty: {
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    image: {
        width: "100%",
        height: "100%",
    },
    scrim: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.overlaySoft,
        opacity: 0.36,
    },
}));
