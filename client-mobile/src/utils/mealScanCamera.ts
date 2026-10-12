// The camera is the most expensive thing the meal scan does, and it is only
// useful while the user is framing a shot. Once a photo is in hand -- through
// the note sheet, the 15-25s analysis, an error, the result -- a live preview
// is battery spent on a feed nobody is looking at.

/** How long an untouched viewfinder stays live before it pauses itself. */
export const CAMERA_IDLE_MS = 45000;

export type CameraRunState = {
    isFocused: boolean;
    isAppActive: boolean;
    hasPhoto: boolean;
    isIdle: boolean;
};

export const shouldRunCamera = (state: CameraRunState) =>
    state.isFocused && state.isAppActive && !state.hasPhoto && !state.isIdle;
