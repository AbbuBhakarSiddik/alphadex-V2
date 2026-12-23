import { Alert, Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

export function isSafeHttpUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

/**
 * Validates that a URL uses http/https and opens it in an in-app browser
 * (with Linking fallback). Shows a friendly alert if invalid or unable to open.
 */
export async function openSafeUrl(url?: string | null): Promise<boolean> {
  if (!isSafeHttpUrl(url)) {
    Alert.alert("Unavailable link", "This item does not have a valid web link.");
    return false;
  }

  try {
    await WebBrowser.openBrowserAsync(url.trim());
    return true;
  } catch {
    try {
      const canOpen = await Linking.canOpenURL(url.trim());
      if (canOpen) {
        await Linking.openURL(url.trim());
        return true;
      }
    } catch {
      // Fall through to alert
    }
    Alert.alert("Couldn't open link", "Please try again in a moment.");
    return false;
  }
}

export function getContentItemUrl(
  source: "youtube" | "news",
  externalId: string
): string | null {
  if (!externalId) return null;
  if (source === "youtube") {
    return /^https?:\/\//i.test(externalId)
      ? externalId
      : `https://www.youtube.com/watch?v=${encodeURIComponent(externalId)}`;
  }
  return isSafeHttpUrl(externalId) ? externalId : null;
}
