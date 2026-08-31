import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";
import type Svg from "react-native-svg";

/**
 * Turns a rendered share card into something the OS share sheet will accept.
 *
 * The card is an SVG so it can be rasterised at export resolution rather than
 * at preview resolution, then written to the cache directory and handed to the
 * platform share sheet. Every step can fail on a real device -- no sharing
 * services configured, no space in the cache, a native rasteriser that returns
 * nothing -- so each one falls back to sharing the text summary rather than
 * failing the user's tap.
 */

/** Rasterised export size. Square, which every social target accepts. */
const EXPORT_SIZE = 1080;
const SHARE_DIRECTORY_NAME = "aurax-share";

export type ShareResult =
    | { ok: true; medium: "image" | "text" }
    | { ok: false; reason: "cancelled" | "failed" };

function toDataUrlAsync(
    svg: Svg,
    options: { width: number; height: number }
): Promise<string | null> {
    return new Promise((resolve) => {
        // The native call takes a callback and has no error channel, so a
        // rasteriser that never calls back would hang the share button forever.
        const timeout = setTimeout(() => resolve(null), 8000);

        try {
            svg.toDataURL(
                (base64) => {
                    clearTimeout(timeout);
                    resolve(base64 ?? null);
                },
                options
            );
        } catch {
            clearTimeout(timeout);
            resolve(null);
        }
    });
}

async function writeCardToCache(base64: string): Promise<string | null> {
    try {
        const directory = new Directory(Paths.cache, SHARE_DIRECTORY_NAME);
        if (!directory.exists) {
            directory.create({ intermediates: true });
        }

        // A fresh name per share: overwriting one file means some share targets
        // read a stale copy they had already cached by URI.
        const file = new File(directory, `aurax-${Date.now()}.png`);
        file.create({ overwrite: true });
        file.write(base64, { encoding: "base64" });

        return file.uri;
    } catch {
        return null;
    }
}

async function shareText(message: string): Promise<ShareResult> {
    try {
        const result = await Share.share({ message });
        return result.action === Share.dismissedAction
            ? { ok: false, reason: "cancelled" }
            : { ok: true, medium: "text" };
    } catch {
        return { ok: false, reason: "failed" };
    }
}

/**
 * Shares the card as an image, falling back to the text summary.
 *
 * `fallbackText` is not a consolation prize -- some targets (SMS, plain email)
 * only take text, and a user who picks one should still get something useful.
 */
export async function shareCard(input: {
    svg: Svg | null;
    fallbackText: string;
    dialogTitle?: string;
}): Promise<ShareResult> {
    if (!input.svg) {
        return shareText(input.fallbackText);
    }

    const base64 = await toDataUrlAsync(input.svg, {
        width: EXPORT_SIZE,
        height: EXPORT_SIZE,
    });

    if (!base64) {
        return shareText(input.fallbackText);
    }

    const uri = await writeCardToCache(base64);
    if (!uri) {
        return shareText(input.fallbackText);
    }

    try {
        if (!(await Sharing.isAvailableAsync())) {
            return shareText(input.fallbackText);
        }

        await Sharing.shareAsync(uri, {
            mimeType: "image/png",
            dialogTitle: input.dialogTitle ?? "Share your Aurax card",
            UTI: "public.png",
        });

        return { ok: true, medium: "image" };
    } catch {
        return shareText(input.fallbackText);
    }
}

/**
 * Removes previously exported cards.
 *
 * The cache directory is the OS's to reclaim, but a user who shares often would
 * otherwise accumulate a megabyte of PNGs they can never see or clear from
 * inside the app.
 */
export async function clearShareCache(): Promise<void> {
    try {
        const directory = new Directory(Paths.cache, SHARE_DIRECTORY_NAME);
        if (directory.exists) {
            directory.delete();
        }
    } catch {
        // Nothing depends on this succeeding.
    }
}
