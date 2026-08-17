// Web stub for react-native-health-connect (Android-only in the real app).
// healthConnectSteps.ts short-circuits on Platform.OS !== "android", so these
// report "SDK unavailable" and are never reached on web.
const SdkAvailabilityStatus = {
    SDK_UNAVAILABLE: 1,
    SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
    SDK_AVAILABLE: 3,
};

module.exports = {
    __esModule: true,
    SdkAvailabilityStatus,
    initialize() {
        return Promise.resolve(false);
    },
    getSdkStatus() {
        return Promise.resolve(SdkAvailabilityStatus.SDK_UNAVAILABLE);
    },
    getGrantedPermissions() {
        return Promise.resolve([]);
    },
    requestPermission() {
        return Promise.resolve([]);
    },
    aggregateRecord() {
        return Promise.resolve({});
    },
    readRecords() {
        return Promise.resolve({ records: [] });
    },
    openHealthConnectSettings() {},
    openHealthConnectDataManagement() {},
};
