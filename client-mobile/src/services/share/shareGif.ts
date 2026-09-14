import { Directory, File, Paths } from "expo-file-system";
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import UPNG from "upng-js";

/**
 * Turning a share card into an animated GIF of the route drawing itself on.
 *
 * The frames are the real card, rasterised by the same native call that exports
 * the still image -- the caller renders it at a series of progress values and
 * hands each one back as PNG base64. Nothing about the card is reimplemented
 * here, so a change to the design shows up in the GIF without anyone
 * remembering to update two things.
 *
 * The cost of that is a PNG decode per frame, which is why the defaults below
 * are as small as they are. A phone can do this; it cannot do it at 1080 square
 * and thirty frames without the user watching a spinner for a minute.
 */

/**
 * Export size, in pixels.
 *
 * Square, like the still card. Smaller than the still's 1080 on purpose: a GIF
 * carries every frame uncompressed-ish in a 256-colour palette, and 1080 square
 * would produce a file too large for most messaging apps to accept.
 */
export const GIF_SIZE = 480;

/** Frames spent drawing the route on. */
export const GIF_DRAW_FRAMES = 14;

/**
 * Frames the finished route is held for at the end.
 *
 * A loop that snaps back the instant the line completes never lets anyone read
 * the thing they are sharing. The hold is the point of the animation.
 */
export const GIF_HOLD_FRAMES = 8;

/** Milliseconds per frame while drawing, and for the closing hold. */
export const GIF_FRAME_DELAY_MS = 80;
export const GIF_HOLD_DELAY_MS = 120;

export const GIF_TOTAL_FRAMES = GIF_DRAW_FRAMES + GIF_HOLD_FRAMES;

const SHARE_DIRECTORY_NAME = "aurax-share";

const BASE64_ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * base64 -> bytes, by hand.
 *
 * `atob` is not reliably present across React Native runtimes, and pulling a
 * polyfill in for fourteen calls per share is not worth the dependency. The
 * lookup table is built once.
 */
const BASE64_LOOKUP = (() => {
    const table = new Uint8Array(256).fill(255);
    for (let i = 0; i < BASE64_ALPHABET.length; i++) {
        table[BASE64_ALPHABET.charCodeAt(i)] = i;
    }
    return table;
})();

export function base64ToBytes(base64: string): Uint8Array {
    // Data URLs and bare payloads both turn up depending on the caller.
    const payload = base64.includes(",")
        ? base64.slice(base64.indexOf(",") + 1)
        : base64;

    let length = payload.length;
    while (length > 0 && payload[length - 1] === "=") {
        length--;
    }

    const bytes = new Uint8Array(Math.floor((length * 3) / 4));
    let byteIndex = 0;
    let buffer = 0;
    let bits = 0;

    for (let i = 0; i < length; i++) {
        const value = BASE64_LOOKUP[payload.charCodeAt(i)];
        if (value === 255) {
            // Whitespace and stray characters, which some encoders insert.
            continue;
        }

        buffer = (buffer << 6) | value;
        bits += 6;

        if (bits >= 8) {
            bits -= 8;
            bytes[byteIndex++] = (buffer >> bits) & 0xff;
        }
    }

    return byteIndex === bytes.length ? bytes : bytes.subarray(0, byteIndex);
}

/** The progress value each frame of the animation is drawn at. */
export function gifFrameProgress(index: number): number {
    if (index >= GIF_DRAW_FRAMES) {
        return 1;
    }

    // Starts with something on screen rather than an empty box: a first frame
    // of nothing reads as a broken image in a chat thread's preview.
    return (index + 1) / GIF_DRAW_FRAMES;
}

export type GifBuildResult =
    | { ok: true; uri: string }
    | { ok: false; reason: "no-frames" | "failed" };

/**
 * Builds the GIF.
 *
 * `captureFrame` is asked for one PNG per frame and may return null, which is
 * treated as the end of what is available rather than as an error -- a card
 * that stops rasterising halfway still makes a shorter animation, and a shorter
 * animation beats no share at all.
 *
 * One palette for the whole animation, quantised from the last frame. The last
 * frame is the one with the most route on it, so its colours cover every
 * earlier frame; quantising the first instead would pick a palette from a
 * nearly empty card and band the line as it grows.
 */
export async function buildRouteGif(input: {
    captureFrame: (progress: number, index: number) => Promise<string | null>;
    onProgress?: (completed: number, total: number) => void;
}): Promise<GifBuildResult> {
    try {
        const frames: { rgba: Uint8Array; width: number; height: number }[] = [];

        for (let index = 0; index < GIF_TOTAL_FRAMES; index++) {
            // The hold at the end is the same picture repeated, so it is
            // rasterised once and pointed at again rather than re-rendered.
            if (index >= GIF_DRAW_FRAMES && frames.length > 0) {
                frames.push(frames[frames.length - 1]!);
                input.onProgress?.(index + 1, GIF_TOTAL_FRAMES);
                continue;
            }

            const base64 = await input.captureFrame(
                gifFrameProgress(index),
                index
            );

            if (!base64) {
                break;
            }

            const png = UPNG.decode(base64ToBytes(base64).buffer as ArrayBuffer);
            const rgba = new Uint8Array(UPNG.toRGBA8(png)[0] as ArrayBuffer);

            frames.push({ rgba, width: png.width, height: png.height });
            input.onProgress?.(index + 1, GIF_TOTAL_FRAMES);
        }

        if (frames.length === 0) {
            return { ok: false, reason: "no-frames" };
        }

        const last = frames[frames.length - 1]!;
        const palette = quantize(last.rgba, 256);

        const encoder = GIFEncoder();

        frames.forEach((frame, index) => {
            const indexed = applyPalette(frame.rgba, palette);

            encoder.writeFrame(indexed, frame.width, frame.height, {
                // The palette goes in once, as the global one; repeating it per
                // frame would add a kilobyte a frame for no visible gain.
                palette: index === 0 ? palette : undefined,
                delay:
                    index >= GIF_DRAW_FRAMES
                        ? GIF_HOLD_DELAY_MS
                        : GIF_FRAME_DELAY_MS,
            });
        });

        encoder.finish();

        const directory = new Directory(Paths.cache, SHARE_DIRECTORY_NAME);
        if (!directory.exists) {
            directory.create({ intermediates: true });
        }

        // A fresh name per share, for the same reason the still card uses one:
        // some share targets cache by URI and would hand out a stale copy.
        const file = new File(directory, `aurax-${Date.now()}.gif`);
        file.create({ overwrite: true });
        file.write(encoder.bytes());

        return { ok: true, uri: file.uri };
    } catch {
        return { ok: false, reason: "failed" };
    }
}
