import Constants, { ExecutionEnvironment } from "expo-constants";

/**
 * True inside the Expo Go sandbox.
 *
 * Expo Go cannot grant the native camera or Health Connect permissions, so a
 * request there opens a system prompt that never resolves. Screens that ask for
 * one explain that instead of offering a button that cannot work.
 *
 * Uses executionEnvironment rather than the deprecated appOwnership.
 */
export const isExpoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const EXPO_GO_PERMISSION_MESSAGE =
    "Expo Go cannot grant this permission. Use a development or production build.";
