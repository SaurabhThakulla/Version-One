import { onlineManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
    cacheExerciseMedia,
    resolveLocalMediaUri,
} from "../services/workout/exerciseMediaCache";

type DemoSourceOptions = {
    /**
     * Whether a miss should be downloaded to the cache.
     *
     * Off by default, and deliberately so. The exercise lists render one demo
     * per row, and the image component fetches the remote URL for display
     * anyway -- turning this on there would fetch every visible GIF a second
     * time purely to store it, doubling the bytes on a scroll through two
     * hundred exercises, on whatever connection the user happens to be paying
     * for.
     *
     * The cache is filled from two places instead: the prefetch that runs after
     * a catalog sync, which takes the exercises in the user's own splits, and
     * the detail view, where opening an exercise is a real signal that this is
     * one they intend to use.
     */
    download?: boolean;
};

/**
 * Where to play an exercise's demo from.
 *
 * Local file first, Cloudinary second. The order matters in both directions: a
 * cached file plays with no connection and no request, and the remote URL is
 * still what an uncached exercise falls back to.
 *
 * Returns the remote URL on the first render rather than waiting for the disk
 * lookup, so an online view never sees the demo pop in late; the local URI
 * replaces it once resolved. Offline the remote source simply fails to load and
 * the local one arrives a moment later.
 */
export function useExerciseDemoSource(
    exerciseId: string | null | undefined,
    remoteUrl: string | null | undefined,
    options: DemoSourceOptions = {}
) {
    const { download = false } = options;
    const [uri, setUri] = useState<string | null>(remoteUrl ?? null);

    useEffect(() => {
        let active = true;

        if (!exerciseId || !remoteUrl) {
            setUri(remoteUrl ?? null);
            return;
        }

        setUri(remoteUrl);

        void (async () => {
            const cached = await resolveLocalMediaUri(exerciseId, remoteUrl);
            if (!active) {
                return;
            }

            if (cached) {
                setUri(cached);
                return;
            }

            if (!download || !onlineManager.isOnline()) {
                return;
            }

            // Nothing on disk. Downloading it now is what makes the *next*
            // viewing work offline -- including the one during a workout the
            // user starts in a basement gym an hour from now.
            const downloaded = await cacheExerciseMedia(exerciseId, remoteUrl);
            if (active && downloaded) {
                setUri(downloaded);
            }
        })();

        return () => {
            active = false;
        };
    }, [download, exerciseId, remoteUrl]);

    return uri;
}
