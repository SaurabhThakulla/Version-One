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
    readRecordingStepsAsync!: (
        startTimeMs: number,
        endTimeMs: number
    ) => Promise<number | null>;
}

export default requireOptionalNativeModule<AuraStepTrackingNativeModule>(
    "AuraStepTracking"
);
