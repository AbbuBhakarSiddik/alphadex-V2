import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { createClient, processLock } from "@supabase/supabase-js";
import { env } from "./env";

const CHUNK_SIZE = 1800; // Stay safely under SecureStore's 2048-byte limit per key
const CHUNK_COUNT_SUFFIX = "__chunks";

/**
 * Cross-platform Supabase session storage adapter:
 * - Web: uses AsyncStorage (SecureStore is unavailable on web).
 * - Native (iOS/Android): uses expo-secure-store (encrypted) with automatic
 *   chunking so large JWT/metadata sessions never exceed the 2048-byte limit.
 */
const nativeSecureStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const countRaw = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
      if (countRaw) {
        const count = parseInt(countRaw, 10);
        if (!Number.isFinite(count) || count <= 0) return null;
        const parts: string[] = [];
        for (let i = 0; i < count; i++) {
          const part = await SecureStore.getItemAsync(`${key}__${i}`);
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join("");
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    // Clean up any previous chunks before writing
    await nativeSecureStorage.removeItem(key);

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }

    const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i++) {
      const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await SecureStore.setItemAsync(`${key}__${i}`, slice);
    }
    await SecureStore.setItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, String(totalChunks));
  },

  async removeItem(key: string): Promise<void> {
    try {
      const countRaw = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
      if (countRaw) {
        const count = parseInt(countRaw, 10);
        if (Number.isFinite(count) && count > 0) {
          for (let i = 0; i < count; i++) {
            await SecureStore.deleteItemAsync(`${key}__${i}`);
          }
        }
        await SecureStore.deleteItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
      }
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore deletion errors for missing keys
    }
  },
};

const sessionStorage =
  Platform.OS === "web" ? AsyncStorage : nativeSecureStorage;

export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storage: sessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
    flowType: "pkce",
    lock: processLock,
  },
});
