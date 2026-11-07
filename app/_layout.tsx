import "../global.css";
import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthListener, useAuth } from "../src/features/auth/hooks";

/**
 * Redirects between the (auth) and (tabs) route groups based on session
 * state. This is the ONE place route-protection logic lives — individual
 * screens don't need to check auth themselves.
 */
function useProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !segments || !segments[0]) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/landing");
    } else if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)/feed");
    }
  }, [isAuthenticated, isLoading, segments, router]);
}

export default function RootLayout() {
  useAuthListener();
  useProtectedRoute();

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#F9F9FB" },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="manage-interests" />
        <Stack.Screen name="my-storage" />
        <Stack.Screen name="study-schedule" />
      </Stack>
    </SafeAreaProvider>
  );
}
