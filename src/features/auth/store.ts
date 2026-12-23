import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import type { Profile } from "./types";

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  onboardingRequired: boolean;
  setSession: (session: Session | null) => void;
  setProfile: (profile: Profile | null) => void;
  setLoading: (isLoading: boolean) => void;
  setOnboardingRequired: (onboardingRequired: boolean) => void;
  reset: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  profile: null,
  isLoading: true,
  onboardingRequired: false,
  setSession: (session) => set({ session }),
  setProfile: (profile) => set({ profile }),
  setLoading: (isLoading) => set({ isLoading }),
  setOnboardingRequired: (onboardingRequired) => set({ onboardingRequired }),
  reset: () => set({ session: null, profile: null, onboardingRequired: false }),
}));
