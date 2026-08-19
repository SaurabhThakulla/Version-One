import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Android draws the app edge to edge, but the bottom inset it reports back has
// turned out to be smaller than the navigation bar actually is: a three-button
// bar is 48dp, and sheets and docked action bars padded by the reported value
// still had their buttons half covered by it. The floor keeps every bottom
// control clear of both bar styles. Gesture navigation (24dp) pays for it with
// a little extra room underneath, which is the cheaper of the two mistakes.
const ANDROID_MIN_BOTTOM_INSET = 48;

/**
 * Bottom safe-area padding for anything docked to the bottom of the screen --
 * action bars, capture controls, bottom sheets.
 */
export function useBottomSafeInset() {
    const insets = useSafeAreaInsets();

    return Platform.OS === "android"
        ? Math.max(insets.bottom, ANDROID_MIN_BOTTOM_INSET)
        : insets.bottom;
}
