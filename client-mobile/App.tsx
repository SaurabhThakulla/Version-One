import {
  createNavigationContainerRef,
  NavigationContainer,
} from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import {
  Sora_600SemiBold,
  Sora_700Bold,
  useFonts as useSoraFonts,
} from "@expo-google-fonts/sora";
import {
  useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import TopToast from "./src/components/TopToast";
import SplashScreen from "./src/components/SplashScreen";
import AppNavigator from "./src/components/AppNavigator";
import ActiveWorkoutBubble from "./src/components/ActiveWorkoutBubble";
import { useAuthStore } from "./src/store/authStore";
import { useActiveWorkoutDraftStore } from "./src/store/activeWorkoutDraftStore";
import { useWorkoutStore } from "./src/store/workoutStore";
import { getStartupSync } from "./src/api/startup";
import {
  queryClient,
  queryPersistOptions,
  setupQueryFocusListener,
  setupQueryOnlineListener,
} from "./src/lib/queryClient";
import { initializeGoogleMobileAds } from "./src/lib/googleMobileAds";
import { getNavigationTheme } from "./src/styling/navigationTheme";
import { useThemeStore } from "./src/store/themeStore";
import {
  addAuraReminderActionListener,
  type AuraReminderAction,
} from "./src/services/notifications/auraReminderNotification";
import { updateHydration } from "./src/api/hydration";
import { queryKeys } from "./src/hooks/queries/queryKeys";
import { RootStackParamList } from "./src/types/types";
import { registerAuraPushNotifications } from "./src/services/notifications/auraPushNotifications";
import { getLocalDateKey } from "./src/utils/date";
import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";

// Tracks screen navigation as Sentry transactions; registered on container ready.
const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

Sentry.init({
  // Set EXPO_PUBLIC_SENTRY_DSN in client-mobile/.env (and EAS secrets for builds).
  // When unset, the SDK initializes disabled (no-op) — safe to ship.
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  sendDefaultPii: true,

  // Tracing: 100% in dev, 20% in production.
  tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  // Propagate trace headers to the API so mobile ↔ backend traces link up.
  tracePropagationTargets: [/^https:\/\/version-one-nr4o\.onrender\.com/],
  profilesSampleRate: 1.0,

  // Session Replay: always on error, 10% of normal sessions in production.
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: __DEV__ ? 1.0 : 0.1,

  // Structured logs via Sentry.logger.*
  enableLogs: true,

  integrations: [
    Sentry.mobileReplayIntegration(),
    navigationIntegration,
  ],

  // Slow/frozen frame tracking — not available in Expo Go.
  enableNativeFramesTracking: !isRunningInExpoGo(),

  environment: __DEV__ ? "development" : "production",
});

const navigationRef = createNavigationContainerRef<RootStackParamList>();

function App() {
  const [soraLoaded] = useSoraFonts({
    Sora_600SemiBold,
    Sora_700Bold,
  });
  const [dmSansLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  const [isReady, setIsReady] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const token = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const hydrateAuth = useAuthStore((state) => state.hydrateAuth);
  const activeWorkoutDraft = useActiveWorkoutDraftStore((state) => state.draft);
  const hydrateWorkoutDraft = useActiveWorkoutDraftStore((state) => state.hydrateWorkoutDraft);
  const forceSaveWorkoutDraft = useActiveWorkoutDraftStore((state) => state.forceSaveWorkoutDraft);
  const setActiveWorkout = useWorkoutStore((state) => state.setActiveWorkout);
  const resetActiveWorkout = useWorkoutStore((state) => state.resetActiveWorkout);
  const colorScheme = useThemeStore((state) => state.scheme);
  const isThemeHydrated = useThemeStore((state) => state.isHydrated);
  const hydrateTheme = useThemeStore((state) => state.hydrateTheme);
  const pendingReminderAction = useRef<AuraReminderAction | null>(null);
  const pushRegisteredRef = useRef(false);
  const startupSyncKeyRef = useRef<string | null>(null);
  const [currentRouteName, setCurrentRouteName] = useState<string | undefined>();
  const navigationTheme = useMemo(() => getNavigationTheme(), [colorScheme]);

  const handleAuraReminderAction = useCallback(async (action: AuraReminderAction) => {
    if (!token || !navigationRef.isReady()) {
      pendingReminderAction.current = action;
      return;
    }

    pendingReminderAction.current = null;

    if (action !== "view-steps") {
      if (action === "add-water") {
        try {
          const response = await updateHydration(token, "increment", getLocalDateKey());
          queryClient.setQueryData(queryKeys.hydration, response);
          void queryClient.invalidateQueries({ queryKey: queryKeys.hydration });
          setStatusMsg("Added 200 ml to today's water.");
        } catch (error) {
          console.warn("Unable to add water from the AURA reminder:", error);
          setStatusMsg("Water could not be added. Try again in Hydration.");
        }
      }

      navigationRef.navigate("HydrationScreen");
      return;
    }

    navigationRef.navigate("StepCounterScreen");
  }, [token]);

  useEffect(() => {
    let isMounted = true;

    setupQueryFocusListener();
    setupQueryOnlineListener();

    const runCriticalStartup = async () => {
      try {
        await Promise.all([
          hydrateAuth(),
          hydrateTheme(),
        ]);
        await hydrateWorkoutDraft(useAuthStore.getState().user?.id ?? null);
      } finally {
        if (isMounted) {
          setIsReady(true);
        }
      }
    };

    void runCriticalStartup();

    return () => {
      isMounted = false;
    };
  }, [hydrateAuth, hydrateTheme, hydrateWorkoutDraft]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    void hydrateWorkoutDraft(user?.id ?? null);
  }, [hydrateWorkoutDraft, isHydrated, user?.id]);

  useEffect(() => {
    if (!token) {
      resetActiveWorkout();
    }
  }, [resetActiveWorkout, token]);

  // Register this device for push once per session; the server upsert is
  // idempotent and we stop retrying after the first success.
  const ensurePushRegistration = useCallback(async () => {
    if (!token || pushRegisteredRef.current) {
      return;
    }

    const registeredToken = await registerAuraPushNotifications();
    if (registeredToken) {
      pushRegisteredRef.current = true;
    }
  }, [token]);

  useEffect(() => {
    // A new auth session should re-register this device.
    pushRegisteredRef.current = false;
    if (isHydrated && token) {
      void ensurePushRegistration();
    }
  }, [isHydrated, token, ensurePushRegistration]);

  // Re-attempt registration when the app returns to the foreground so a device
  // that was offline, denied, or only granted notification permission later in
  // OS settings still ends up registered without needing an app restart.
  useEffect(() => {
    if (!isHydrated || !token) {
      return;
    }

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void ensurePushRegistration();
      }
    });

    return () => subscription.remove();
  }, [isHydrated, token, ensurePushRegistration]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        void forceSaveWorkoutDraft();
      }
    });

    return () => subscription.remove();
  }, [forceSaveWorkoutDraft]);

  useEffect(() => {
    return addAuraReminderActionListener((action) => {
      void handleAuraReminderAction(action);
    });
  }, [handleAuraReminderAction]);

  const handleContinueWorkout = useCallback(() => {
    if (!activeWorkoutDraft || !token || activeWorkoutDraft.userId !== user?.id || !navigationRef.isReady()) {
      return;
    }

    setActiveWorkout({
      splitId: activeWorkoutDraft.splitId,
      splitTitle: activeWorkoutDraft.splitTitle,
      sessionId: activeWorkoutDraft.sessionId,
      startedAt: activeWorkoutDraft.startedAt,
    });

    navigationRef.navigate("WorkoutLogScreen", activeWorkoutDraft.routeParams);
  }, [activeWorkoutDraft, setActiveWorkout, token, user?.id]);

  const shouldShowActiveWorkoutBubble = Boolean(
    token &&
    user?.id &&
    activeWorkoutDraft?.userId === user.id &&
    currentRouteName !== "WorkoutLogScreen" &&
    currentRouteName !== "WorkoutExerciseSelectScreen"
  );

  useEffect(() => {
    if (isReady && token && pendingReminderAction.current) {
      void handleAuraReminderAction(pendingReminderAction.current);
    }
  }, [handleAuraReminderAction, isReady, token]);

  useEffect(function initializeAdsEffect() {
    void initializeGoogleMobileAds();
  }, []);

  useEffect(() => {
    if (!token || !user?.id) {
      startupSyncKeyRef.current = null;
      return;
    }

    if (
      !isReady ||
      !isHydrated ||
      !isThemeHydrated ||
      !soraLoaded ||
      !dmSansLoaded
    ) {
      return;
    }

    if (startupSyncKeyRef.current === user.id) {
      return;
    }

    startupSyncKeyRef.current = user.id;
    let isCancelled = false;

    const runStartupSync = async () => {
      try {
        const response = await getStartupSync(token);

        if (!response.success) {
          return;
        }

        if (response.profile) {
          queryClient.setQueryData(queryKeys.profile, {
            success: true,
            profile: response.profile,
          });
        }

        if (response.hydration) {
          queryClient.setQueryData(queryKeys.hydration, {
            success: true,
            message: "Fetched hydration",
            hydration: response.hydration,
          });
        }

        if (response.nutritionSummary) {
          queryClient.setQueryData(
            queryKeys.foodDiary.nutritionSummary(response.nutritionSummary.date),
            response.nutritionSummary
          );
          queryClient.setQueryData(
            queryKeys.foodDiary.nutritionSummary(),
            response.nutritionSummary
          );
        }

        if (response.taskSummary) {
          queryClient.setQueryData(queryKeys.tasks.summary, response.taskSummary);
        }

        if (response.dailyTasksReset) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
          if (!isCancelled) {
            setStatusMsg(response.message || "Tasks reset for the day");
          }
        }
      } catch (error) {
        // The server reset + cache seed didn't happen — clear the guard so a
        // later token/user change (e.g. a token refresh) can retry this session.
        // Skip if this run was superseded, so we don't clobber a newer run's key.
        if (!isCancelled) {
          startupSyncKeyRef.current = null;
        }
        console.warn("Startup sync failed:", error);
      }
    };

    void runStartupSync();

    return () => {
      isCancelled = true;
    };
  }, [
    dmSansLoaded,
    isHydrated,
    isReady,
    isThemeHydrated,
    soraLoaded,
    token,
    user?.id,
  ]);

  if (
    !isReady ||
    !isHydrated ||
    !isThemeHydrated ||
    !soraLoaded ||
    !dmSansLoaded
  ) {
    return (
      <View style={{ flex: 1 }}>
        <SplashScreen />
      </View>
    );
  }

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={queryPersistOptions}
    >
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: navigationTheme.colors.background }}>
          <NavigationContainer
            ref={navigationRef}
            theme={navigationTheme}
            onReady={() => {
              navigationIntegration.registerNavigationContainer(navigationRef);
              setCurrentRouteName(navigationRef.getCurrentRoute()?.name);
              if (pendingReminderAction.current) {
                void handleAuraReminderAction(pendingReminderAction.current);
              }
            }}
            onStateChange={() => {
              setCurrentRouteName(navigationRef.getCurrentRoute()?.name);
            }}
          >
            <AppNavigator token={token} />
            <ActiveWorkoutBubble
              visible={shouldShowActiveWorkoutBubble}
              onPress={handleContinueWorkout}
            />
            <TopToast message={statusMsg} onHide={() => setStatusMsg(null)} />
          </NavigationContainer>
        </View>
      </SafeAreaProvider>
    </PersistQueryClientProvider>
  );
}

// Wrap the root component so React render errors and app start are captured.
export default Sentry.wrap(App);
