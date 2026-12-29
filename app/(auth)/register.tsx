import React, { useState } from "react";
import {
  View,
  Text,
  Alert,
  Pressable,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, UserPlus, ShieldCheck } from "lucide-react-native";
import { TextField } from "../../src/components/ui/TextField";
import { Button } from "../../src/components/ui/Button";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { useAuth } from "../../src/features/auth/hooks";
import { colors } from "../../src/theme/colors";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getPasswordStrength(pass: string): {
  score: number;
  label: string;
  colorClass: string;
} {
  if (!pass) return { score: 0, label: "", colorClass: "bg-slate-100" };
  if (pass.length < 6)
    return { score: 1, label: "Weak", colorClass: "bg-rose-400" };

  let score = 2;
  const hasNumbers = /\d/.test(pass);
  const hasUpper = /[A-Z]/.test(pass);
  const hasSpecial = /[^A-Za-z0-9]/.test(pass);

  if (hasNumbers || hasUpper) score = 3;
  if (pass.length >= 8 && hasNumbers && (hasUpper || hasSpecial)) score = 4;

  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = [
    "bg-slate-100",
    "bg-rose-400",
    "bg-amber-400",
    "bg-indigo-400",
    "bg-emerald-500",
  ];

  return { score, label: labels[score], colorClass: colors[score] };
}

export default function Register() {
  const { signUp, setOnboardingRequired } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const strength = getPasswordStrength(password);

  async function handleSubmit() {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || !password || !confirmPassword) {
      Alert.alert("Missing fields", "Please fill in all fields.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      Alert.alert("Invalid email", "Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      Alert.alert("Password too short", "Use at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert("Password mismatch", "Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      // Set flag BEFORE signUp so useProtectedRoute allows staying on /interests
      setOnboardingRequired(true);
      const data = await signUp({
        email: trimmedEmail,
        password,
        fullName: trimmedName,
      });

      if (data?.session) {
        router.replace("/(auth)/interests");
      } else {
        setOnboardingRequired(false);
        Alert.alert(
          "Confirm your email",
          `We sent a verification link to ${trimmedEmail}. Confirm your email address, then sign in to pick your topics.`,
          [{ text: "Go to Sign In", onPress: () => router.replace("/(auth)/login") }]
        );
      }
    } catch (err) {
      setOnboardingRequired(false);
      Alert.alert(
        "Couldn't create account",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
            className="flex-1 px-6"
            showsVerticalScrollIndicator={false}
          >
            {/* Top Navigation Bar */}
            <View className="h-14 flex-row items-center justify-between mb-3">
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                className="w-11 h-11 rounded-2xl bg-card border border-slate-200/70 items-center justify-center active:bg-slate-50"
              >
                <ArrowLeft size={18} color={colors.ink.primary} strokeWidth={2} />
              </Pressable>

              <View className="flex-row items-center gap-2 bg-card/90 border border-slate-200/60 px-3 py-1.5 rounded-full">
                <Image
                  source={require("../../assets/logo.png")}
                  style={{ width: 18, height: 18, borderRadius: 5 }}
                  resizeMode="cover"
                />
                <Text className="text-ink font-bold text-xs tracking-tight">
                  Alphadex
                </Text>
              </View>

              <View className="w-11" />
            </View>

            <View className="my-auto py-2">
              <View className="mb-4">
                <View className="flex-row items-center gap-1.5 mb-2">
                  <View className="w-5 h-5 rounded-full bg-emerald-50 items-center justify-center">
                    <UserPlus size={11} color="#059669" />
                  </View>
                  <Text className="text-xs font-semibold text-emerald-700 tracking-wide">
                    Step 1 of 2: Get Started
                  </Text>
                </View>
                <Text className="text-2xl font-extrabold text-ink tracking-tight">
                  Create your learner profile
                </Text>
                <Text className="text-xs text-ink-secondary mt-1">
                  Personalize your daily learning feed and study schedule.
                </Text>
              </View>

              <View className="bg-card rounded-3xl p-6 border border-slate-200/60">
                <TextField
                  label="Full Name"
                  value={fullName}
                  onChangeText={setFullName}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  editable={!isLoading}
                />

                <TextField
                  label="Email Address"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="alex@example.com"
                  editable={!isLoading}
                />

                <TextField
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="At least 6 characters"
                  editable={!isLoading}
                />

                {password.length > 0 && (
                  <View className="mb-4 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                    <View className="flex-row gap-1.5 mb-1.5">
                      {[1, 2, 3, 4].map((i) => (
                        <View
                          key={i}
                          className={`flex-1 h-1 rounded-full ${
                            i <= strength.score ? strength.colorClass : "bg-slate-200/80"
                          }`}
                        />
                      ))}
                    </View>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs text-ink-secondary">
                        Strength:{" "}
                        <Text className="font-bold text-ink">
                          {strength.label}
                        </Text>
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <ShieldCheck size={11} color="#059669" />
                        <Text className="text-[11px] text-emerald-700 font-medium">
                          Encrypted
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                <TextField
                  label="Confirm Password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  placeholder="Re-enter your password"
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                  editable={!isLoading}
                />

                <View className="mt-2">
                  <Button
                    label="Continue to Interests →"
                    onPress={handleSubmit}
                    isLoading={isLoading}
                    variant="primary"
                  />
                </View>
              </View>

              <Pressable
                onPress={() => router.push("/(auth)/login")}
                className="mt-5 min-h-[44px] px-4 items-center justify-center self-center"
                accessibilityRole="button"
              >
                <Text className="text-ink-secondary text-xs font-medium">
                  Already have an account?{" "}
                  <Text className="text-ink font-bold">Sign in →</Text>
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AuroraBackground>
  );
}
