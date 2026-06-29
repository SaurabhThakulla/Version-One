import { Platform } from "react-native";
import {
    aggregateRecord,
    getGrantedPermissions,
    getSdkStatus,
    initialize,
    openHealthConnectSettings,
    requestPermission,
    SdkAvailabilityStatus,
    type Permission,
} from "react-native-health-connect";

// Health Connect is Android-only. On iOS the native module is a proxy that only
// throws when a method is invoked, so every export below short-circuits before
// touching it on non-Android platforms.
const STEPS_READ_PERMISSION: Permission = {
    accessType: "read",
    recordType: "Steps",
};

let initializePromise: Promise<boolean> | null = null;

function getHealthConnectErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
        return error.message;
    }

    if (typeof error === "object" && error && "message" in error) {
        return String((error as { message?: unknown }).message);
    }

    return "Health Connect request failed.";
}

function isAndroid(): boolean {
    return Platform.OS === "android";
}

async function ensureInitialized(): Promise<boolean> {
    if (!isAndroid()) {
        return false;
    }

    if (!initializePromise) {
        initializePromise = initialize().catch((error) => {
            // Clear the cached promise so a later call can retry initialization.
            initializePromise = null;
            throw new Error(getHealthConnectErrorMessage(error));
        });
    }

    return initializePromise;
}

/**
 * True only when Health Connect is installed and ready on this device. Lets the
 * UI fall back to live-only step counting when it isn't.
 */
export async function isHealthConnectAvailable(): Promise<boolean> {
    if (!isAndroid()) {
        return false;
    }

    try {
        const status = await getSdkStatus();
        return status === SdkAvailabilityStatus.SDK_AVAILABLE;
    } catch (error) {
        return false;
    }
}

function includesStepsRead(
    permissions: readonly { accessType: string; recordType: string }[]
): boolean {
    return permissions.some(
        (permission) =>
            permission.accessType === "read" && permission.recordType === "Steps"
    );
}

export async function hasStepReadPermission(): Promise<boolean> {
    if (!(await ensureInitialized())) {
        return false;
    }

    try {
        const granted = await getGrantedPermissions();
        return includesStepsRead(granted);
    } catch (error) {
        return false;
    }
}

/** Opens the Health Connect permission sheet and resolves to whether it was granted. */
export async function requestStepReadPermission(): Promise<boolean> {
    if (!(await ensureInitialized())) {
        return false;
    }

    try {
        const granted = await requestPermission([STEPS_READ_PERMISSION]);
        return includesStepsRead(granted);
    } catch (error) {
        throw new Error(getHealthConnectErrorMessage(error));
    }
}

/**
 * Total steps recorded between two instants, summed across all data sources that
 * write to Health Connect (Google Fit, the device's health app, wearables, …).
 * This is what makes steps counted while AURA was closed visible. Returns null
 * when Health Connect can't be read so callers can fall back to a local value.
 */
export async function readStepsBetween(
    start: Date,
    end: Date
): Promise<number | null> {
    if (!(await ensureInitialized())) {
        return null;
    }

    try {
        const result = await aggregateRecord({
            recordType: "Steps",
            timeRangeFilter: {
                operator: "between",
                startTime: start.toISOString(),
                endTime: end.toISOString(),
            },
        });

        return Math.max(0, Math.round(result.COUNT_TOTAL ?? 0));
    } catch (error) {
        return null;
    }
}

/** Sends the user to the Health Connect app so they can install it or grant access. */
export function openHealthConnectApp(): void {
    if (!isAndroid()) {
        return;
    }

    try {
        openHealthConnectSettings();
    } catch (error) {
    }
}
