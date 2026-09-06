import { Image as ExpoImage } from "expo-image";
import React from "react";
import type { StyleProp, ImageStyle } from "react-native";

import { useExerciseDemoSource } from "../../hooks/useExerciseDemoSource";

type ExerciseDemoImageProps = {
    exerciseId: string | null | undefined;
    remoteUrl: string | null | undefined;
    style?: StyleProp<ImageStyle>;
    contentFit?: "cover" | "contain" | "fill" | "none" | "scale-down";
    accessibilityLabel?: string;
    /**
     * Store this demo for offline use if it is not already stored.
     *
     * Left off for list rows: this component fetches the remote URL to draw it,
     * so caching there would pull every visible GIF down a second time. The
     * split prefetch and the detail view fill the cache instead.
     */
    cacheForOffline?: boolean;
};

/**
 * An exercise's demo, played from the device when it is there.
 *
 * The list thumbnails render one of these per exercise, which is why the
 * local-file lookup lives in a component rather than in the screens: a hook
 * cannot be called inside the `.map()` that draws them.
 *
 * Falls back to the Cloudinary URL, so an exercise whose demo has not been
 * cached yet still shows something while online. Pass `cacheForOffline` to also
 * store it; see the prop for why that is not the default.
 */
function ExerciseDemoImage({
    exerciseId,
    remoteUrl,
    style,
    contentFit = "cover",
    accessibilityLabel,
    cacheForOffline = false,
}: ExerciseDemoImageProps) {
    const uri = useExerciseDemoSource(exerciseId, remoteUrl, {
        download: cacheForOffline,
    });

    if (!uri) {
        return null;
    }

    return (
        <ExpoImage
            source={{ uri, isAnimated: true }}
            style={style}
            contentFit={contentFit}
            accessibilityLabel={accessibilityLabel}
            // The demo is a loop of a movement: restarting it on every scroll
            // into view is what the exercise list wants, and holding the last
            // frame is what a paused one should look like.
            autoplay
            cachePolicy="disk"
        />
    );
}

export default React.memo(ExerciseDemoImage);
