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
    const content = (hasBanner: boolean) => (
        <>
            {hasBanner ? <View style={styles.scrim} /> : null}
            <View
                pointerEvents="none"
                style={[styles.innerStroke, !hasBanner && styles.emptyInnerStroke]}
            />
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
                {content(true)}
            </ImageBackground>
        );
    }

    return (
        <View style={[styles.root, styles.empty, { minHeight: height }]}>
            {content(false)}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        overflow: "hidden",
        borderRadius: 8,
        backgroundColor: colors.surface,
    },
    empty: {
        backgroundColor: colors.surface,
    },
    image: {
        width: "100%",
        height: "100%",
        borderRadius: 8,
        opacity: 0.8,
    },
    scrim: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.overlaySoft,
        opacity: 0.48,
    },
    innerStroke: {
        position: "absolute",
        top: 1,
        right: 1,
        bottom: 1,
        left: 1,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.08)",
    },
    emptyInnerStroke: {
        borderColor: colors.border,
    },
}));
