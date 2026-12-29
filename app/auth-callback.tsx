import { useEffect, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { completeAuthCallbackUrl, getCurrentSession } from "../src/features/auth/api";
import { StatusState } from "../src/components/ui/StatusState";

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
            : "Could not complete sign-in. Please return to the sign-in screen and try again."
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
      <SafeAreaView className="flex-1 bg-canvas items-center justify-center px-6">
        <StatusState
          mode="error"
          title="Sign-in interrupted"
          message={error}
          actionLabel="Back to Sign In"
          onAction={() => router.replace("/(auth)/login")}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <StatusState
        mode="loading"
        title="Completing sign-in..."
        message="Taking you to your learning workspace."
      />
    </SafeAreaView>
  );
}
