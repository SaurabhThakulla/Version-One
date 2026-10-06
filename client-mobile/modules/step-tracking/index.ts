import {
    NativeModule,
    requireOptionalNativeModule,
} from "expo-modules-core";

export type NativeStepCapabilities = {
    apiLevel: number;
    activityRecognitionGranted: boolean;
    recordingApiAvailable: boolean;
    stepCounterAvailable: boolean;
    bootState: string;
};

export type RawStepCounterEvent = {
    rawValue: number;
    bootState: string;
    sensorSession: string;
    timestamp: number;
};

type AuraStepTrackingEvents = {
    onRawStepCounter: (event: RawStepCounterEvent) => void;
};

export class AuraStepTrackingNativeModule extends NativeModule<AuraStepTrackingEvents> {
    getCapabilitiesAsync!: () => Promise<NativeStepCapabilities>;
    ensureRecordingSubscriptionAsync!: () => Promise<boolean>;
    /**
     * Holds a foreground service so the process survives being backgrounded.
     *
     * Required on Android for step counting to continue once the app is not in
     * front -- holding the sensor listener open is not enough on its own,
     * because the system may kill a backgrounded process outright.
     */
    setBackgroundTrackingEnabledAsync!: (enabled: boolean) => Promise<boolean>;
    readRecordingStepsAsync!: (
        startTimeMs: number,
        endTimeMs: number
    ) => Promise<number | null>;
}

export default requireOptionalNativeModule<AuraStepTrackingNativeModule>(
    "AuraStepTracking"
);
