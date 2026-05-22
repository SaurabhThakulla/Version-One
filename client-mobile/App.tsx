import { NavigationContainer }
  from "@react-navigation/native";
import { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import SplashScreen from "./src/components/SplashScreen";
import AppNavigator
  from "./src/components/AppNavigator";
import { useAuthStore } from "./src/store/authStore";

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const token = useAuthStore((state) => state.token);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const hydrateToken = useAuthStore((state) => state.hydrateToken);

  useEffect(() => {
    hydrateToken();
  }, []);

  useEffect(() => {
    if (isHydrated) {
      const timer = setTimeout(() => {
        setIsReady(true);
      }, 4000);

      return () => clearTimeout(timer);
    }
  }, [isHydrated]);

  if (!isReady) {
    return (
      <View style={{ flex: 1 }}>
        <SplashScreen />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <AppNavigator token={token} />
    </NavigationContainer>
  );
}