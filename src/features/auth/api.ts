import { supabase } from "../../lib/supabase";
import type { AuthCredentials, Profile } from "./types";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";

WebBrowser.maybeCompleteAuthSession();

export async function signUp({ email, password, fullName }: AuthCredentials) {
  const trimmedName = fullName?.trim();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: trimmedName
      ? { data: { full_name: trimmedName } }
      : undefined,
  });
  if (error) throw error;
  return data;
}

export async function signIn({ email, password }: AuthCredentials) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function resetPassword(email: string) {
  const redirectTo = Linking.createURL("auth-callback", { scheme: "alphadex" });
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

function normalizeProfile(data: any): Profile {
  return {
    id: data.id,
    full_name: data.full_name ?? data.display_name ?? null,
    avatar_url: data.avatar_url ?? null,
    role: data.role === "admin" ? "admin" : "user",
    created_at: data.created_at,
  };
}

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return normalizeProfile(data);
}

export async function updateProfile(
  userId: string,
  updates: { full_name?: string }
): Promise<Profile> {
  const cleanName = updates.full_name?.trim() ?? null;
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: cleanName })
    .eq("id", userId)
    .select("*")
    .single();
  if (error) throw error;
  return normalizeProfile(data);
}

/**
 * Parses parameters from BOTH the query string (`?...`) and the URL fragment
 * (`#...`), avoiding data loss when both are present.
 */
export function parseUrlParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const hashIdx = url.indexOf("#");
  const queryIdx = url.indexOf("?");

  const extractPairs = (segment: string) => {
    for (const pair of segment.split("&")) {
      if (!pair) continue;
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const rawKey = pair.slice(0, eqIdx);
      const rawVal = pair.slice(eqIdx + 1);
      if (rawKey) {
        params[decodeURIComponent(rawKey)] = decodeURIComponent(
          rawVal.replace(/\+/g, " ")
        );
      }
    }
  };

  if (queryIdx !== -1) {
    const queryEnd = hashIdx !== -1 && hashIdx > queryIdx ? hashIdx : url.length;
    extractPairs(url.slice(queryIdx + 1, queryEnd));
  }
  if (hashIdx !== -1) {
    extractPairs(url.slice(hashIdx + 1));
  }

  return params;
}

export async function completeAuthCallbackUrl(url: string) {
  const params = parseUrlParams(url);
  const { code, access_token, refresh_token, error_description, error } = params;

  if (error || error_description) {
    throw new Error(error_description || error || "Authentication failed.");
  }

  // 1. Standard PKCE Flow: exchange authorization code for session
  if (code) {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.exchangeCodeForSession(code);
    if (sessionError) throw sessionError;
    return sessionData;
  }

  // 2. Fallback: direct token receipt (implicit flow)
  if (access_token && refresh_token) {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.setSession({
        access_token,
        refresh_token,
      });
    if (sessionError) throw sessionError;
    return sessionData;
  }

  return null;
}

export async function signInWithGoogle() {
  // Generate redirect URL using deep link scheme (e.g. alphadex://auth-callback)
  const redirectTo = Linking.createURL("auth-callback", { scheme: "alphadex" });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error) throw error;
  if (!data?.url) throw new Error("Unable to start Google sign-in.");

  // Open WebBrowser session
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (res.type === "success" && res.url) {
    const sessionData = await completeAuthCallbackUrl(res.url);
    if (!sessionData) {
      throw new Error("No authorization code or session tokens found in redirect URL.");
    }
    return sessionData;
  } else if (res.type === "cancel") {
    throw new Error("Sign-in cancelled.");
  } else {
    throw new Error("Failed to complete browser authentication.");
  }
}
