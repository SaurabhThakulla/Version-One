import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";
import type Svg from "react-native-svg";

import StoryShare, { type StoryTargetId } from "../../../modules/story-share";

export type { StoryTargetId };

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

/**
 * Meta requires a Facebook App ID on Stories shares. Instagram still accepts
 * one without it on many builds, so it falls back to the package name there.
 */
const FACEBOOK_APP_ID = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID?.trim() || null;
/** Shown behind the sticker until the user picks a photo of their own. */
const STORY_BACKGROUND_TOP = "#0B1220";
const STORY_BACKGROUND_BOTTOM = "#1D4ED8";

export type ShareResult =
    | { ok: true; medium: "image" | "gif" | "text" }
    | { ok: false; reason: "cancelled" | "failed" };

export type SaveResult =
    | { ok: true }
    | { ok: false; reason: "denied" | "failed" };

export function rasteriseCard(
    svg: Svg | null,
    size: number
): Promise<string | null> {
    return svg ? toDataUrlAsync(svg, { width: size, height: size }) : Promise.resolve(null);
}

function toDataUrlAsync(
    svg: Svg,
    options: { width: number; height: number }
): Promise<string | null> {
    return new Promise((resolve) => {
        // The native call takes a callback and has no error channel, so a
        // rasteriser that never calls back would hang the share button forever.
        const timeout = setTimeout(() => {
            console.warn("[share] rasterise timed out after 8s");
            resolve(null);
        }, 8000);

        try {
            svg.toDataURL(
                (base64) => {
                    clearTimeout(timeout);
                    if (!base64) console.warn("[share] rasterise: toDataURL returned nothing");
                    resolve(base64 ?? null);
                },
                options
            );
        } catch (error) {
            clearTimeout(timeout);
            console.warn("[share] rasterise failed:", error);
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
    } catch (error) {
        console.warn("[share] writing the PNG to cache failed:", error);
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
 * Hands an already-written file to the OS share sheet.
 *
 * Split out from shareCard because the GIF export arrives as a file rather than
 * as an SVG to rasterise, and everything after that point is identical.
 */
export async function shareFile(input: {
    uri: string;
    mimeType: string;
    uti: string;
    medium: "image" | "gif";
    fallbackText: string;
    dialogTitle?: string;
}): Promise<ShareResult> {
    try {
        if (!(await Sharing.isAvailableAsync())) {
            return shareText(input.fallbackText);
        }

        await Sharing.shareAsync(input.uri, {
            mimeType: input.mimeType,
            dialogTitle: input.dialogTitle ?? "Share your Aurax card",
            UTI: input.uti,
        });

        return { ok: true, medium: input.medium };
    } catch {
        return shareText(input.fallbackText);
    }
}

/**
 * Stories apps that can take the card as a sticker, installed on this device.
 *
 * Only these keep the PNG's transparency: the card lands as a movable layer
 * over the user's own photo. Everything else goes through the share sheet as a
 * flat image. Facebook refuses the intent without an app ID, so it is only
 * offered when one is configured.
 */
export async function getStoryTargets(): Promise<StoryTargetId[]> {
    if (!StoryShare) {
        return [];
    }

    try {
        const targets = await StoryShare.getAvailableTargetsAsync();
        return FACEBOOK_APP_ID
            ? targets
            : targets.filter((target) => target !== "facebook");
    } catch {
        return [];
    }
}

/** Opens the Stories composer with the exported card as a sticker. */
export async function shareToStory(
    target: StoryTargetId,
    uri: string
): Promise<boolean> {
    if (!StoryShare) {
        return false;
    }

    try {
        return await StoryShare.shareStickerAsync(
            target,
            uri,
            FACEBOOK_APP_ID,
            STORY_BACKGROUND_TOP,
            STORY_BACKGROUND_BOTTOM
        );
    } catch (error) {
        console.warn(`[share] ${target} story failed:`, error);
        return false;
    }
}

/**
 * Saves an exported card to the device's photo library.
 *
 * Sharing and saving are different intents and the share sheet is a poor way to
 * do the second: it puts "save to files" behind a grid of chat apps, and on iOS
 * some targets re-encode a GIF into a still on the way through. Asking for the
 * permission directly and writing to the library keeps the animation intact.
 *
 * Write-only permission where the platform offers it -- saving a card is no
 * reason to be able to read someone's photos.
 */
// The package root now exports the new API, and its saveToLibraryAsync is a
// stub that always throws ("legacy method") -- which made every save fail. The
// permission + save functions this uses live under /legacy.
type MediaLibraryModule = typeof import("expo-media-library/legacy");
function loadMediaLibrary(): MediaLibraryModule {
    return require("expo-media-library/legacy") as MediaLibraryModule;
}

export async function saveToLibrary(uri: string): Promise<SaveResult> {
    try {
        const MediaLibrary = loadMediaLibrary();
        const existing = await MediaLibrary.getPermissionsAsync(true);
        const permission = existing.granted
            ? existing
            : await MediaLibrary.requestPermissionsAsync(true);

        if (!permission.granted) {
            console.warn("[share] photo library permission not granted:", permission.status);
            return { ok: false, reason: "denied" };
        }

        await MediaLibrary.saveToLibraryAsync(uri);
        return { ok: true };
    } catch (error) {
        // Surfaced so a failed save can be diagnosed from the device log; the
        // user still gets the friendly message from the share sheet.
        console.warn("[share] saving to the photo library failed:", error);
        return { ok: false, reason: "failed" };
    }
}

/**
 * Shares the card as an image, falling back to the text summary.
 *
 * `fallbackText` is not a consolation prize -- some targets (SMS, plain email)
 * only take text, and a user who picks one should still get something useful.
 */
/** Rasterises the card and writes it to the cache, returning the file. */
export async function exportCardImage(svg: Svg | null): Promise<string | null> {
    const base64 = await rasteriseCard(svg, EXPORT_SIZE);

    return base64 ? writeCardToCache(base64) : null;
}

export async function shareCard(input: {
    svg: Svg | null;
    fallbackText: string;
    dialogTitle?: string;
}): Promise<ShareResult> {
    const uri = await exportCardImage(input.svg);

    if (!uri) {
        return shareText(input.fallbackText);
    }

    return shareFile({
        uri,
        mimeType: "image/png",
        uti: "public.png",
        medium: "image",
        fallbackText: input.fallbackText,
        ...(input.dialogTitle ? { dialogTitle: input.dialogTitle } : {}),
    });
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
