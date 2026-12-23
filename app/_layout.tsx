import "../global.css";
import { useEffect } from "react";
import { View, ActivityIndicator, Image } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthListener, useAuth } from "../src/features/auth/hooks";
import { ErrorBoundary } from "../src/components/ui/ErrorBoundary";

/**
 * Redirects between the (auth) and (tabs) route groups based on session
 * state. Keeps `auth-callback` accessible during OAuth/reset redirects and
 * lets newly registered users finish selecting topics on `/(auth)/interests`.
 */
function useProtectedRoute() {
  const { isAuthenticated, isLoading, onboardingRequired } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !segments || !segments[0]) return;

    const segs = segments as string[];
    const first = segs[0];
    const second = segs[1];
    const inAuthGroup = first === "(auth)";
    const isAuthCallback = first === "auth-callback";
    const isOnboarding = inAuthGroup && second === "interests";

    if (isAuthCallback) return;

    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/landing");
    } else if (isAuthenticated && inAuthGroup) {
      if (onboardingRequired && isOnboarding) return;
      if (onboardingRequired) {
        router.replace("/(auth)/interests");
      } else {
        router.replace("/(tabs)/feed");
      }
    }
  }, [isAuthenticated, isLoading, onboardingRequired, segments, router]);
}

function AppNavigator() {
  useAuthListener();
  useProtectedRoute();
  const { isLoading } = useAuth();

  if (isLoading) {
    return (
      <View className="flex-1 bg-[#F9F9FB] items-center justify-center gap-4">
        <Image
          source={require("../assets/logo.png")}
          style={{ width: 64, height: 64, borderRadius: 16 }}
          resizeMode="cover"
        />
        <ActivityIndicator size="small" color="#4F46E5" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#F9F9FB" },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="manage-interests" />
      <Stack.Screen name="my-storage" />
      <Stack.Screen name="study-schedule" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ErrorBoundary>
        <AppNavigator />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
