import { NavigationContainer }
  from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { QueryClientProvider } from "@tanstack/react-query";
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
import * as SecureStore from "expo-secure-store";
import SplashScreen from "./src/components/SplashScreen";
import AppNavigator from "./src/components/AppNavigator";
import { useAuthStore } from "./src/store/authStore";
import { resetDaily } from "./src/api/tasks";
import { queryClient, setupQueryFocusListener } from "./src/lib/queryClient";
import { navigationTheme } from "./src/styling/navigationTheme";
import mobileAds from "react-native-google-mobile-ads";

export default function App() {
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
  const [pendingToastMessage, setPendingToastMessage] = useState<string | null>(null);
  const token = useAuthStore((state) => state.token);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const hydrateToken = useAuthStore((state) => state.hydrateToken);

  useEffect(() => {
    setupQueryFocusListener();
    hydrateToken();
  }, []);

  useEffect(function initializeGoogleMobileAds() {
    mobileAds()
      .initialize()
      .catch(function handleAdsInitializationError(error) {
        console.warn("Google Mobile Ads initialization failed:", error);
      });
  }, []);

  useEffect(() => {
    if (isHydrated) {
      const doInit = async () => {
        // perform one-time daily reset for tasks if needed
        try {
          const tokenVal = token;
          const user = useAuthStore.getState().user;
          if (tokenVal && user) {
            const key = `last_tasks_reset_${user.id}`;
            const last = await SecureStore.getItemAsync(key);
            const today = new Date().toISOString().slice(0, 10);
            if (last !== today) {
              const res = await resetDaily(tokenVal);
              await SecureStore.setItemAsync(key, today);
              // store message for popup after app becomes ready
              setPendingToastMessage(res?.message || "Tasks reset for the day");
            }
          }
        } catch (err) {
          // capture error message for popup (do not block startup)
          // eslint-disable-next-line no-console
          console.warn("Daily reset failed:", err);
          setPendingToastMessage(err instanceof Error ? err.message : "Daily reset failed");
        } finally {
          const timer = setTimeout(() => {
            setIsReady(true);
          }, 3000);

          return () => clearTimeout(timer);
        }
      };

      // invoke init
      void doInit();
    }
  }, [isHydrated]);

  useEffect(() => {
    if (isReady && pendingToastMessage) {
      setStatusMsg(pendingToastMessage);
      setPendingToastMessage(null);
    }
  }, [isReady, pendingToastMessage]);

  if (!isReady || !soraLoaded || !dmSansLoaded) {
    return (
      <View style={{ flex: 1 }}>
        <SplashScreen />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <NavigationContainer theme={navigationTheme}>
        <AppNavigator token={token} />
        <TopToast message={statusMsg} onHide={() => setStatusMsg(null)} />
      </NavigationContainer>
    </QueryClientProvider>
  );
}
