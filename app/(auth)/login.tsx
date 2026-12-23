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
import { ArrowLeft, Sparkles } from "lucide-react-native";
import { TextField } from "../../src/components/ui/TextField";
import { Button } from "../../src/components/ui/Button";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { useAuth } from "../../src/features/auth/hooks";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const { signIn, signInWithGoogle, resetPassword } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  async function handleGoogleSignIn() {
    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      Alert.alert(
        "Google sign-in failed",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setIsGoogleLoading(false);
    }
  }

  async function handleForgotPassword() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      Alert.alert(
        "Enter your email",
        "Type your account email address above, then tap Forgot? to receive a password reset link."
      );
      return;
    }

    setIsResetting(true);
    try {
      await resetPassword(trimmedEmail);
      Alert.alert(
        "Reset link sent",
        `We sent a password reset link to ${trimmedEmail}. Check your inbox and spam folder.`
      );
    } catch (err) {
      Alert.alert(
        "Couldn't send reset link",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setIsResetting(false);
    }
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      Alert.alert("Missing fields", "Please enter both your email and password.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      Alert.alert("Invalid email", "Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      await signIn({ email: trimmedEmail, password });
    } catch (err) {
      Alert.alert(
        "Couldn't sign in",
        err instanceof Error ? err.message : "Please check your credentials and try again."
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
            <View className="h-14 flex-row items-center justify-between mb-4">
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                className="w-10 h-10 rounded-2xl bg-white border border-slate-200/70 items-center justify-center active:bg-slate-50"
              >
                <ArrowLeft size={18} color="#0F172A" strokeWidth={2} />
              </Pressable>

              <View className="flex-row items-center gap-2 bg-white/90 border border-slate-200/60 px-3 py-1.5 rounded-full">
                <Image
                  source={require("../../assets/logo.png")}
                  style={{ width: 18, height: 18, borderRadius: 5 }}
                  resizeMode="cover"
                />
                <Text className="text-[#0F172A] font-bold text-xs tracking-tight">
                  Alphadex
                </Text>
              </View>

              <View className="w-10" />
            </View>

            {/* Bento Header & Form Card */}
            <View className="my-auto py-4">
              <View className="mb-5">
                <View className="flex-row items-center gap-1.5 mb-2">
                  <View className="w-5 h-5 rounded-full bg-indigo-50 items-center justify-center">
                    <Sparkles size={11} color="#4F46E5" />
                  </View>
                  <Text className="text-xs font-semibold text-indigo-600 tracking-wide">
                    Welcome Back
                  </Text>
                </View>
                <Text className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
                  Sign in to your workspace
                </Text>
                <Text className="text-xs text-[#64748B] mt-1">
                  Pick up right where you left off with your curated feed.
                </Text>
              </View>

              <View className="bg-white rounded-3xl p-6 border border-slate-200/60">
                <TextField
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="student@alphadex.edu"
                  returnKeyType="next"
                />

                <View className="relative">
                  <TextField
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoComplete="password"
                    placeholder="Enter your password"
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                  />
                  <Pressable
                    onPress={handleForgotPassword}
                    disabled={isResetting}
                    className="absolute right-0 top-0"
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Text className="text-xs font-semibold text-[#4F46E5]">
                      {isResetting ? "Sending..." : "Forgot?"}
                    </Text>
                  </Pressable>
                </View>

                <View className="mt-2 gap-3.5">
                  <Button
                    label="Sign In"
                    onPress={handleSubmit}
                    isLoading={isLoading}
                    disabled={isGoogleLoading}
                    variant="primary"
                  />

                  <View className="flex-row items-center justify-center my-0.5">
                    <View className="flex-1 h-[1px] bg-slate-100" />
                    <Text className="text-[#94A3B8] text-xs px-3 font-medium">
                      or continue with
                    </Text>
                    <View className="flex-1 h-[1px] bg-slate-100" />
                  </View>

                  <Button
                    label="Continue with Google"
                    onPress={handleGoogleSignIn}
                    isLoading={isGoogleLoading}
                    disabled={isLoading}
                    variant="secondary"
                  />
                </View>
              </View>

              <Pressable
                onPress={() => router.push("/(auth)/register")}
                className="mt-6 py-2 self-center"
                accessibilityRole="button"
              >
                <Text className="text-[#64748B] text-xs font-medium">
                  New to Alphadex?{" "}
                  <Text className="text-[#0F172A] font-bold">
                    Create an account →
                  </Text>
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AuroraBackground>
  );
}
