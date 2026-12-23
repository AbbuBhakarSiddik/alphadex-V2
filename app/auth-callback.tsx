import { useEffect, useState } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { AlertCircle } from "lucide-react-native";
import { completeAuthCallbackUrl, getCurrentSession } from "../src/features/auth/api";
import { Button } from "../src/components/ui/Button";

export default function AuthCallback() {
  const router = useRouter();
  const incomingUrl = Linking.useURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function handleCallback() {
      try {
        if (incomingUrl) {
          await completeAuthCallbackUrl(incomingUrl);
        }

        const session = await getCurrentSession();
        if (!isMounted) return;

        if (session) {
          router.replace("/(tabs)/feed");
        } else {
          // Give Supabase's auth listener a brief moment on web hash redirects
          setTimeout(async () => {
            if (!isMounted) return;
            const retrySession = await getCurrentSession().catch(() => null);
            if (!isMounted) return;
            if (retrySession) {
              router.replace("/(tabs)/feed");
            } else {
              router.replace("/(auth)/login");
            }
          }, 500);
        }
      } catch (err) {
        if (!isMounted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not complete authentication."
        );
      }
    }

    handleCallback();

    return () => {
      isMounted = false;
    };
  }, [incomingUrl, router]);

  if (error) {
    return (
      <SafeAreaView className="flex-1 bg-[#F9F9FB] items-center justify-center px-6">
        <View className="w-full max-w-[340px] bg-white rounded-3xl p-6 border border-slate-200/70 items-center">
          <View className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 items-center justify-center mb-3">
            <AlertCircle size={22} color="#E11D48" strokeWidth={2} />
          </View>
          <Text className="text-base font-extrabold text-[#0F172A] mb-1.5 text-center">
            Sign-in interrupted
          </Text>
          <Text className="text-xs text-[#64748B] text-center leading-relaxed mb-5">
            {error}
          </Text>
          <Button
            label="Back to Sign In"
            onPress={() => router.replace("/(auth)/login")}
            variant="primary"
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-[#F9F9FB] gap-3">
      <ActivityIndicator size="large" color="#4F46E5" />
      <Text className="text-xs font-medium text-[#64748B]">
        Completing sign-in...
      </Text>
    </SafeAreaView>
  );
}
