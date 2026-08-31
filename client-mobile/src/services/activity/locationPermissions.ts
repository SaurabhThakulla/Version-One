import * as Location from "expo-location";
import { Linking, Platform } from "react-native";

/**
 * Location permission and availability, as one answer the UI can switch on.
 *
 * The app only ever asks for location because the user pressed Start on a run
 * or a ride, and only ever holds it for the length of that activity. Every
 * failure mode below therefore has a specific thing the user can do about it,
 * which is why they are distinct states rather than one boolean.
 */
export type LocationReadiness =
    | { status: "ready"; background: boolean }
    /** Never asked. The pre-flight card explains why before the OS dialog. */
    | { status: "undetermined" }
    /** Asked and refused, or revoked in Settings afterwards. */
    | { status: "denied"; canAskAgain: boolean }
    /** Granted, but the device's location services are switched off. */
    | { status: "services_disabled" }
    /** No location hardware, or a simulator without it. */
    | { status: "unavailable" };

export type BackgroundPermissionResult =
    | "granted"
    | "denied"
    | "unsupported";

/**
 * What the app currently has, without prompting for anything.
 *
 * Deliberately silent: this runs when the activity screen opens, and a
 * permission dialog that appears before the user has asked for anything is
 * exactly the behaviour the pre-flight card exists to avoid.
 */
export async function getLocationReadiness(): Promise<LocationReadiness> {
    try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        const foreground = await Location.getForegroundPermissionsAsync();

        if (!foreground.granted) {
            if (foreground.status === Location.PermissionStatus.UNDETERMINED) {
                return { status: "undetermined" };
            }

            return { status: "denied", canAskAgain: foreground.canAskAgain };
        }

        if (!servicesEnabled) {
            return { status: "services_disabled" };
        }

        const background = await Location.getBackgroundPermissionsAsync().catch(
            () => null
        );

        return { status: "ready", background: background?.granted ?? false };
    } catch {
        return { status: "unavailable" };
    }
}

/**
 * Asks for foreground location. Called only from an explicit user action.
 */
export async function requestForegroundLocation(): Promise<LocationReadiness> {
    try {
        const result = await Location.requestForegroundPermissionsAsync();

        if (!result.granted) {
            return { status: "denied", canAskAgain: result.canAskAgain };
        }

        if (!(await Location.hasServicesEnabledAsync())) {
            return { status: "services_disabled" };
        }

        const background = await Location.getBackgroundPermissionsAsync().catch(
            () => null
        );

        return { status: "ready", background: background?.granted ?? false };
    } catch {
        return { status: "unavailable" };
    }
}

/**
 * Asks for background ("Allow all the time") location.
 *
 * Separate from the foreground request on purpose, and asked second: both
 * platforms require the foreground grant first, and Android will silently
 * refuse a background prompt that arrives in the same breath as the initial
 * one. A refusal is not an error -- the activity still records perfectly well
 * while the screen is on, and the caller degrades to that.
 */
export async function requestBackgroundLocation(): Promise<BackgroundPermissionResult> {
    try {
        const foreground = await Location.getForegroundPermissionsAsync();
        if (!foreground.granted) {
            return "denied";
        }

        const result = await Location.requestBackgroundPermissionsAsync();
        return result.granted ? "granted" : "denied";
    } catch {
        // Expo Go on Android cannot grant background location at all. Reported
        // as unsupported rather than denied so the UI says "not available in
        // this build" instead of blaming the user for a choice they never made.
        return "unsupported";
    }
}

/**
 * Android can offer to switch location services back on in place. iOS has no
 * equivalent, so it falls through to opening Settings.
 */
export async function promptToEnableLocationServices(): Promise<boolean> {
    if (Platform.OS === "android") {
        try {
            await Location.enableNetworkProviderAsync();
            return await Location.hasServicesEnabledAsync();
        } catch {
            return false;
        }
    }

    await openAppSettings();
    return false;
}

export async function openAppSettings(): Promise<void> {
    try {
        await Linking.openSettings();
    } catch {
        // Nothing useful to do if the OS refuses to open its own settings.
    }
}

export type CurrentLocation = {
    latitude: number;
    longitude: number;
    /** Radius of the 68% confidence circle, in metres. */
    accuracy: number | null;
};

/**
 * How stale a cached fix may be before it is no longer worth showing.
 *
 * Two minutes is generous, but this fix is only ever used to give the map
 * something to draw while the real one is being acquired.
 */
const LAST_KNOWN_MAX_AGE_MS = 2 * 60 * 1000;

/**
 * The device's cached fix, or null when there is nothing recent enough.
 *
 * Returns straight away, which is the whole point: a high-accuracy fix takes
 * seconds outdoors and longer indoors, and a map that sits empty until then
 * reads as broken.
 */
export async function getLastKnownLocation(): Promise<CurrentLocation | null> {
    try {
        const foreground = await Location.getForegroundPermissionsAsync();
        if (!foreground.granted) {
            return null;
        }

        const position = await Location.getLastKnownPositionAsync({
            maxAge: LAST_KNOWN_MAX_AGE_MS,
        });

        if (!position) {
            return null;
        }

        return {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy ?? null,
        };
    } catch {
        return null;
    }
}

/**
 * The last fix this app acquired, kept for the life of the process.
 *
 * Module-level rather than screen state on purpose: it has to survive the
 * activity screen unmounting, which is exactly the case it exists for. Opening
 * the hub used to spin the GPS radio up for a fresh high-accuracy fix every
 * single time, which costs seconds and battery to answer a question that was
 * already answered a minute ago.
 */
let cachedLocation: { value: CurrentLocation; atMs: number } | null = null;

/** How long a remembered fix is worth showing before it is worth re-asking. */
const LOCATION_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * A position to draw, without ever spinning up the GPS.
 *
 * Tries the remembered fix, then the OS's own cached one -- both are reads, not
 * acquisitions. Returns null rather than waiting when neither exists; the
 * caller shows "no fix yet" and the user can ask for one.
 */
export async function getDisplayLocation(): Promise<CurrentLocation | null> {
    if (cachedLocation && Date.now() - cachedLocation.atMs < LOCATION_CACHE_TTL_MS) {
        return cachedLocation.value;
    }

    const lastKnown = await getLastKnownLocation();
    if (lastKnown) {
        cachedLocation = { value: lastKnown, atMs: Date.now() };
        return lastKnown;
    }

    // Stale is still better than nothing: the map centres roughly right and
    // the accuracy chip is honest about it.
    return cachedLocation?.value ?? null;
}

/**
 * Forgets the remembered fix, so the next display read asks the OS again.
 * Called when a recording finishes, since the user has almost certainly moved.
 */
export function clearCachedLocation(): void {
    cachedLocation = null;
}

/**
 * A fresh fix at the same accuracy the recorder uses.
 *
 * `BestForNavigation` is what puts the marker on the right side of the street
 * instead of somewhere in the block; anything coarser is a network-derived
 * guess that can be hundreds of metres out. Never prompts -- it resolves to
 * null unless permission has already been granted.
 */
export async function getCurrentLocation(): Promise<CurrentLocation | null> {
    try {
        const foreground = await Location.getForegroundPermissionsAsync();
        if (!foreground.granted) {
            return null;
        }

        if (!(await Location.hasServicesEnabledAsync())) {
            return null;
        }

        const position = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.BestForNavigation,
        });

        const fix: CurrentLocation = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy ?? null,
        };

        cachedLocation = { value: fix, atMs: Date.now() };
        return fix;
    } catch {
        return null;
    }
}

/** Copy for each blocked state, kept next to the states it describes. */
export function getReadinessCopy(readiness: LocationReadiness): {
    title: string;
    body: string;
    actionLabel: string | null;
} {
    switch (readiness.status) {
        case "ready":
            return {
                title: "Location ready",
                body: "Recorded only while an activity is running.",
                actionLabel: null,
            };
        case "undetermined":
            return {
                title: "Location powers your route",
                body: "Needed to measure distance, pace and your route.",
                actionLabel: "Allow location",
            };
        case "denied":
            return {
                title: "Location is turned off for Aurax",
                body: readiness.canAskAgain
                    ? "Runs and rides cannot record without it."
                    : "Turn it on for Aurax in Settings.",
                actionLabel: readiness.canAskAgain ? "Allow location" : "Open settings",
            };
        case "services_disabled":
            return {
                title: "Device location is off",
                body: "Your device's location services are switched off.",
                actionLabel: "Turn on location",
            };
        case "unavailable":
        default:
            return {
                title: "Location unavailable",
                body: "This device has no location hardware.",
                actionLabel: null,
            };
    }
}
