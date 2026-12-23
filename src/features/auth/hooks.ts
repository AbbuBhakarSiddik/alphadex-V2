import { useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "./store";
import { useFeedStore } from "../feed/store";
import {
  fetchProfile,
  resetPassword,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  updateProfile,
} from "./api";
import type { AuthCredentials } from "./types";

/**
 * Call this ONCE at the app root (see app/_layout.tsx). It keeps the auth
 * store in sync with Supabase's actual session state, including token
 * refreshes and sign-outs that happen in the background.
 */
export function useAuthListener() {
  const setSession = useAuthStore((s) => s.setSession);
  const setProfile = useAuthStore((s) => s.setProfile);
  const setLoading = useAuthStore((s) => s.setLoading);
  const setOnboardingRequired = useAuthStore((s) => s.setOnboardingRequired);

  useEffect(() => {
    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!isMounted) return;
        setSession(session);
        if (session?.user) {
          fetchProfile(session.user.id)
            .then((p) => {
              if (isMounted) setProfile(p);
            })
            .catch(() => {
              if (isMounted) setProfile(null);
            })
            .finally(() => {
              if (isMounted) setLoading(false);
            });
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!isMounted) return;
        setSession(session);
        if (session?.user) {
          fetchProfile(session.user.id)
            .then((p) => {
              if (isMounted) setProfile(p);
            })
            .catch(() => {
              // Keep existing profile on transient errors
            });
        } else {
          setProfile(null);
          setOnboardingRequired(false);
          if (event === "SIGNED_OUT") {
            useFeedStore.getState().reset();
          }
        }
      }
    );

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [setSession, setProfile, setLoading, setOnboardingRequired]);
}

/**
 * Convenience hook for screens: pulls current auth state + exposes actions.
 * Screens should use this instead of calling api.ts / store.ts directly.
 */
export function useAuth() {
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const isLoading = useAuthStore((s) => s.isLoading);
  const onboardingRequired = useAuthStore((s) => s.onboardingRequired);
  const setOnboardingRequired = useAuthStore((s) => s.setOnboardingRequired);
  const setProfile = useAuthStore((s) => s.setProfile);

  return {
    session,
    profile,
    isLoading,
    isAuthenticated: !!session,
    isAdmin: profile?.role === "admin",
    onboardingRequired,
    setOnboardingRequired,
    signIn: (creds: AuthCredentials) => signIn(creds),
    signUp: (creds: AuthCredentials) => signUp(creds),
    signInWithGoogle: () => signInWithGoogle(),
    resetPassword: (email: string) => resetPassword(email),
    updateProfile: async (updates: { full_name?: string }) => {
      if (!session?.user?.id) throw new Error("Not authenticated");
      const updated = await updateProfile(session.user.id, updates);
      setProfile(updated);
      return updated;
    },
    signOut: async () => {
      await signOut();
      useFeedStore.getState().reset();
      useAuthStore.getState().reset();
    },
  };
}
