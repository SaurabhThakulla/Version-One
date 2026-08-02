import {
  createNavigationContainerRef,
  NavigationContainer,
} from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, View } from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";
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
  refreshAuraEngagementNotifications,
  type AuraReminderAction,
} from "./src/services/notifications/auraReminderNotification";
import { updateHydration } from "./src/api/hydration";
import { queryKeys } from "./src/hooks/queries/queryKeys";
import { useOfflineSync } from "./src/hooks/useOfflineSync";
import { RootStackParamList } from "./src/types/types";
import { syncAuraPushNotifications } from "./src/services/notifications/auraPushNotifications";
import { getLocalDateKey } from "./src/utils/date";
import { syncLoggedDatesMonthCache } from "./src/utils/loggedDatesCache";
import { applyXpRewardToProfileCache } from "./src/utils/xpReward";
import { useToastStore } from "./src/store/toastStore";
import {
  logAnalyticsEvent,
  logAnalyticsScreen,
  setAnalyticsUserId,
  setAnalyticsUserProperties,
} from "./src/services/analytics";
import { StepTrackingService } from "./src/services/health/StepTrackingService";
import "./src/config/accessibilityText";
import RevenueCatBridge from './src/components/RevenueCatBridge';
import SubscriptionAccessBridge from './src/components/SubscriptionAccessBridge';
import { useSubscriptionAccessStore } from './src/store/subscriptionAccessStore';

const navigationRef = createNavigationContainerRef<RootStackParamList>();

type OfflineSyncBridgeProps = {
  onSyncComplete: (syncedCount: number) => void;
  onSyncStart: (pendingCount: number) => void;
};

function OfflineSyncBridge({ onSyncComplete, onSyncStart }: OfflineSyncBridgeProps) {
  useOfflineSync({ onSyncComplete, onSyncStart });
  return null;
}

function AppContent() {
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
  const [startupDateKey, setStartupDateKey] = useState(getLocalDateKey);
  const globalToastMsg = useToastStore((state) => state.message);
  const clearGlobalToast = useToastStore((state) => state.clearToast);
  const token = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const pendingSignupOnboarding = useAuthStore((state) => state.pendingSignupOnboarding);
  const accessPhase = useSubscriptionAccessStore((state) => state.phase);
  const serverAuthorized = useSubscriptionAccessStore(
    (state) => state.phase === "ready" && state.access?.authorized === true
  );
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
    if (!token || !serverAuthorized || !navigationRef.isReady()) {
      pendingReminderAction.current = action;
      return;
    }

    pendingReminderAction.current = null;
    void logAnalyticsEvent("notification_opened", {
      notification_type: "daily_coaching",
      action,
    });

    if (action !== "view-steps") {
      if (action === "add-water") {
        try {
          const response = await updateHydration(token, "increment", getLocalDateKey());
          queryClient.setQueryData(queryKeys.hydration.byDate(response.hydration.entryDate), response);
          syncLoggedDatesMonthCache(
            queryClient,
            queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
            user?.id,
            "hydration",
            response.hydration.entryDate,
            response.hydration.intakeMl > 0
          );
          void queryClient.invalidateQueries({ queryKey: queryKeys.hydration.all });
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
  }, [serverAuthorized, token, user?.id]);

  useEffect(() => {
    void setAnalyticsUserId(user?.id ?? null);
    if (user?.id) {
      void setAnalyticsUserProperties({
        membership_role: user.role ?? "freemium",
        onboarding_pending: pendingSignupOnboarding ? "true" : "false",
      });
    }
  }, [pendingSignupOnboarding, user?.id, user?.role]);

  const handleOfflineSyncStart = useCallback((pendingCount: number) => {
    setStatusMsg(
      pendingCount === 1
        ? "Syncing 1 offline task..."
        : `Syncing ${pendingCount} offline tasks...`
    );
  }, []);

  const handleOfflineSyncComplete = useCallback((syncedCount: number) => {
    setStatusMsg(
      syncedCount === 1
        ? "1 offline task synced."
        : `${syncedCount} offline tasks synced.`
    );
  }, []);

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

  // Re-register only after the user has explicitly opted in from Settings.
  // This sync path never displays the OS permission prompt.
  const ensurePushRegistration = useCallback(async () => {
    if (!token || !serverAuthorized || pushRegisteredRef.current) {
      return;
    }

    const registeredToken = await syncAuraPushNotifications();
    if (registeredToken) {
      pushRegisteredRef.current = true;
    }
  }, [serverAuthorized, token]);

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
    if (!isHydrated || !token || !serverAuthorized) {
      return;
    }

    void refreshAuraEngagementNotifications();
    if (user?.id) {
      void StepTrackingService.refresh(user.id).then(() =>
        queryClient.invalidateQueries({ queryKey: queryKeys.steps.all })
      ).catch(() => undefined);
    }

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setStartupDateKey(getLocalDateKey());
        void ensurePushRegistration();
        void refreshAuraEngagementNotifications();
        if (user?.id) {
          void StepTrackingService.refresh(user.id).then(() =>
            queryClient.invalidateQueries({ queryKey: queryKeys.steps.all })
          ).catch(() => undefined);
        }
      }
    });

    return () => subscription.remove();
  }, [isHydrated, serverAuthorized, token, user?.id, ensurePushRegistration]);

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
    if (!activeWorkoutDraft || !token || !serverAuthorized || activeWorkoutDraft.userId !== user?.id || !navigationRef.isReady()) {
      return;
    }

    setActiveWorkout({
      splitId: activeWorkoutDraft.splitId,
      splitTitle: activeWorkoutDraft.splitTitle,
      sessionId: activeWorkoutDraft.sessionId,
      startedAt: activeWorkoutDraft.startedAt,
    });

    navigationRef.navigate("WorkoutLogScreen", activeWorkoutDraft.routeParams);
  }, [activeWorkoutDraft, serverAuthorized, setActiveWorkout, token, user?.id]);

  const shouldShowActiveWorkoutBubble = Boolean(
    serverAuthorized &&
    token &&
    user?.id &&
    activeWorkoutDraft?.userId === user.id &&
    currentRouteName !== "WorkoutLogScreen" &&
    currentRouteName !== "WorkoutExerciseSelectScreen"
  );

  useEffect(() => {
    if (isReady && token && serverAuthorized && pendingReminderAction.current) {
      void handleAuraReminderAction(pendingReminderAction.current);
    }
  }, [handleAuraReminderAction, isReady, serverAuthorized, token]);

  useEffect(function initializeAdsEffect() {
    void initializeGoogleMobileAds();
  }, []);

  useEffect(() => {
    if (!token || !user?.id || !serverAuthorized) {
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

    const startupSyncKey = `${user.id}:${startupDateKey}`;

    if (startupSyncKeyRef.current === startupSyncKey) {
      return;
    }

    startupSyncKeyRef.current = startupSyncKey;
    let isCancelled = false;

    const runStartupSync = async () => {
      try {
        const response = await getStartupSync(token, startupDateKey);

        if (!response.success) {
          return;
        }

        if (response.profile) {
          queryClient.setQueryData(queryKeys.profile, {
            success: true,
            profile: response.profile,
          });
        }

        applyXpRewardToProfileCache(queryClient, response.xpReward);

        if (response.hydration) {
          queryClient.setQueryData(queryKeys.hydration.byDate(response.hydration.entryDate), {
            success: true,
            message: "Fetched hydration",
            hydration: response.hydration,
          });
          syncLoggedDatesMonthCache(
            queryClient,
            queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
            user?.id,
            "hydration",
            response.hydration.entryDate,
            response.hydration.intakeMl > 0
          );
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
    serverAuthorized,
    soraLoaded,
    startupDateKey,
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
        <RevenueCatBridge />
        <SubscriptionAccessBridge />
        {serverAuthorized ? (
          <OfflineSyncBridge
            onSyncComplete={handleOfflineSyncComplete}
            onSyncStart={handleOfflineSyncStart}
          />
        ) : null}
        <View style={{ flex: 1, backgroundColor: navigationTheme.colors.background }}>
          <NavigationContainer
            ref={navigationRef}
            theme={navigationTheme}
            onReady={() => {
              const routeName = navigationRef.getCurrentRoute()?.name;
              setCurrentRouteName(routeName);
              if (routeName) void logAnalyticsScreen(routeName);
              if (pendingReminderAction.current) {
                void handleAuraReminderAction(pendingReminderAction.current);
              }
            }}
            onStateChange={() => {
              const routeName = navigationRef.getCurrentRoute()?.name;
              setCurrentRouteName(routeName);
              if (routeName) void logAnalyticsScreen(routeName);
            }}
          >
            <AppNavigator
              token={token}
              pendingSignupOnboarding={pendingSignupOnboarding}
              accessPhase={accessPhase}
              serverAuthorized={serverAuthorized}
            />
            {serverAuthorized ? (
              <ActiveWorkoutBubble
                visible={shouldShowActiveWorkoutBubble}
                onPress={handleContinueWorkout}
              />
            ) : null}
            <TopToast
              message={statusMsg ?? globalToastMsg}
              onHide={() => {
                if (statusMsg) {
                  setStatusMsg(null);
                  return;
                }
                clearGlobalToast();
              }}
            />
          </NavigationContainer>
        </View>
    </PersistQueryClientProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppContent />
    </SafeAreaProvider>
  );
}
