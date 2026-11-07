import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
  Keyboard,
  Pressable,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import {
  SendHorizontal,
  Sparkles,
  RefreshCw,
  AlertCircle,
  RotateCw,
  X,
  Bot,
} from "lucide-react-native";
import { useTutorChat } from "../../src/features/assistant/hooks";
import type { TutorMessage } from "../../src/features/assistant/types";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import Markdown from "react-native-markdown-display";

const SUGGESTED_PROMPTS = [
  "Summarize today's feed 📰",
  "Explain quantum computing ⚛️",
  "Quiz me on computer science 💻",
  "Recommend what to study next 🎯",
];

const markdownStyles = StyleSheet.create({
  body: { color: "#0F172A", fontSize: 14, lineHeight: 22 },
  heading1: { fontSize: 18, fontWeight: "700", color: "#0F172A", marginTop: 8, marginBottom: 4 },
  heading2: { fontSize: 16, fontWeight: "700", color: "#0F172A", marginTop: 8, marginBottom: 4 },
  strong: { fontWeight: "700", color: "#0F172A" },
  bullet_list: { marginVertical: 4 },
  ordered_list: { marginVertical: 4 },
  list_item: { marginBottom: 4 },
  code_inline: { backgroundColor: "#F1F5F9", padding: 3, borderRadius: 4, fontFamily: "Courier New", color: "#4F46E5" },
  code_block: { backgroundColor: "#F8FAFC", padding: 10, borderRadius: 12, fontFamily: "Courier New", borderWidth: 1, borderColor: "#E2E8F0" },
  paragraph: { marginTop: 0, marginBottom: 6 },
});

function formatTime(isoString?: string): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const {
    messages,
    isLoading,
    isSending,
    error,
    send,
    retry,
    clearError,
    refresh,
  } = useTutorChat();

  const [inputText, setInputText] = useState("");

  const handleSend = useCallback(
    (textToSend?: string) => {
      const message = (textToSend ?? inputText).trim();
      if (!message || isSending) return;
      setInputText("");
      send(message);
    },
    [inputText, isSending, send]
  );

  const renderItem = useCallback(({ item }: { item: TutorMessage }) => {
    const isUser = item.role === "user";

    return (
      <View
        className={`mb-4 flex-row ${
          isUser ? "items-end justify-end" : "items-start justify-start"
        } gap-2 px-4`}
      >
        {!isUser && (
          <View className="w-8 h-8 rounded-xl bg-white border border-black/[0.06] items-center justify-center shadow-xs mt-1">
            <Image
              source={require("../../assets/logo.png")}
              style={{ width: 20, height: 20, borderRadius: 5 }}
              resizeMode="cover"
            />
          </View>
        )}

        <View className={isUser ? "max-w-[82%] items-end" : "flex-1 items-start"}>
          {!isUser && (
            <Text className="text-[10px] font-bold text-indigo-600 mb-1 ml-1 uppercase tracking-wider">
              Alphadex AI Tutor
            </Text>
          )}

          <View
            className={`px-4 py-3 rounded-2xl ${
              isUser
                ? "bg-[#0F172A] rounded-br-xs shadow-xs"
                : "w-full bg-white rounded-bl-xs border border-black/[0.04] shadow-xs"
            }`}
          >
            {isUser ? (
              <Text className="text-sm leading-5 text-white font-medium">
                {item.content}
              </Text>
            ) : (
              <Markdown style={markdownStyles}>{item.content}</Markdown>
            )}
          </View>

          <Text
            className={`text-[10px] text-[#94A3B8] mt-1 font-medium ${
              isUser ? "mr-1 text-right" : "ml-1 text-left"
            }`}
          >
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  }, []);

  const renderListFooter = useMemo(() => {
    if (!isSending) return null;

    return (
      <View className="mb-4 flex-row items-start gap-2 px-4 justify-start">
        <View className="w-8 h-8 rounded-xl bg-white border border-black/[0.06] items-center justify-center shadow-xs mt-1">
          <Image
            source={require("../../assets/logo.png")}
            style={{ width: 20, height: 20, borderRadius: 5 }}
            resizeMode="cover"
          />
        </View>
        <View className="flex-1 items-start">
          <Text className="text-[10px] font-bold text-indigo-600 mb-1 ml-1 uppercase tracking-wider">
            Alphadex AI Tutor
          </Text>
          <View className="px-4 py-2.5 bg-white rounded-2xl rounded-bl-xs border border-black/[0.04] flex-row gap-2 items-center shadow-xs">
            <ActivityIndicator size="small" color="#4F46E5" />
            <Text className="text-xs text-[#64748B] font-medium">
              Formulating explanation...
            </Text>
          </View>
        </View>
      </View>
    );
  }, [isSending]);

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const bottomInset = insets.bottom > 0 ? insets.bottom : 8;
  const composerBottomPadding = isKeyboardVisible ? 8 : bottomInset + 54;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Soft Modern Bento Header */}
        <View className="h-14 border-b border-black/[0.04] px-5 flex-row items-center justify-between bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2.5">
            <View className="w-8 h-8 rounded-xl bg-white border border-black/[0.04] items-center justify-center shadow-xs">
              <Image
                source={require("../../assets/logo.png")}
                style={{ width: 20, height: 20, borderRadius: 5 }}
                resizeMode="cover"
              />
            </View>
            <View>
              <View className="flex-row items-center gap-1.5">
                <Text className="text-sm font-extrabold text-[#0F172A] tracking-tight">
                  AI Study Guide
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[10px] text-emerald-600 font-bold tracking-wide">
                  Live Context-Aware Tutor
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={refresh}
            className="w-8 h-8 rounded-full bg-white border border-black/[0.04] items-center justify-center active:bg-slate-50 shadow-xs"
            hitSlop={8}
          >
            <RefreshCw size={13} color="#64748B" strokeWidth={1.8} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          {/* Main Content Area */}
          {isLoading && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#0F172A" />
              <Text className="text-[#64748B] text-xs font-medium mt-3">
                Connecting to tutor engine...
              </Text>
            </View>
          ) : messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              {/* Central Tutor Bento Card */}
              <BentoCard variant="lavender" className="p-6 items-center w-full max-w-[340px] mb-5">
                <View className="w-14 h-14 rounded-2xl bg-white items-center justify-center mb-3 shadow-xs border border-black/[0.04]">
                  <Sparkles size={24} color="#4F46E5" />
                </View>
                <Text className="text-base font-extrabold text-[#0F172A] text-center tracking-tight">
                  Ask anything about your study stream
                </Text>
                <Text className="text-xs text-[#64748B] text-center mt-1 leading-relaxed">
                  Trained on transcripts, quizzes, and your curated interests.
                </Text>
              </BentoCard>

              {/* Quick Prompt Starters */}
              <View className="w-full max-w-[340px] gap-2">
                {SUGGESTED_PROMPTS.map((prompt, i) => (
                  <Pressable
                    key={i}
                    onPress={() => handleSend(prompt)}
                    className="bg-white border border-black/[0.04] rounded-2xl px-4 py-3 flex-row items-center justify-between active:bg-slate-50 shadow-xs"
                  >
                    <Text className="text-xs font-semibold text-[#0F172A]">
                      {prompt}
                    </Text>
                    <SendHorizontal size={13} color="#4F46E5" strokeWidth={2} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View className="flex-1 pt-3">
              <FlashList
                data={messages}
                renderItem={renderItem}
                keyExtractor={(item) => item.id}
                maintainVisibleContentPosition={{
                  startRenderingFromBottom: true,
                  autoscrollToBottomThreshold: 0.1,
                }}
                ListFooterComponent={renderListFooter}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 16 }}
              />
            </View>
          )}

          {/* Error Banner with Retry */}
          {error && (
            <View className="mx-4 mb-2 p-3 bg-rose-50 border border-rose-200 rounded-2xl flex-row items-center justify-between">
              <View className="flex-row items-center gap-2 flex-1 mr-2">
                <AlertCircle size={15} color="#E11D48" strokeWidth={1.8} />
                <Text className="text-xs text-rose-700 flex-1" numberOfLines={2}>
                  {error}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <AnimatedPressable
                  onPress={retry}
                  disabled={isSending}
                  className="bg-white border border-rose-200 px-2.5 py-1 rounded-xl flex-row items-center gap-1"
                >
                  <RotateCw size={11} color="#E11D48" />
                  <Text className="text-[11px] font-bold text-rose-700">
                    Retry
                  </Text>
                </AnimatedPressable>
                <AnimatedPressable
                  onPress={clearError}
                  className="p-1 rounded-md active:bg-rose-100"
                  hitSlop={8}
                >
                  <X size={14} color="#64748B" />
                </AnimatedPressable>
              </View>
            </View>
          )}

          {/* Soft Bento Input Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-black/[0.04] bg-white/95 px-4 pt-3 flex-row items-center gap-2.5 shadow-sm"
          >
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder="Ask anything or request a summary..."
              placeholderTextColor="#94A3B8"
              returnKeyType="send"
              onSubmitEditing={() => handleSend()}
              editable={!isSending}
              className="flex-1 bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-[#0F172A] border border-black/[0.06] font-medium"
            />

            <Pressable
              onPress={() => handleSend()}
              disabled={!inputText.trim() || isSending}
              className={`w-9 h-9 rounded-2xl items-center justify-center active:opacity-75 shadow-xs ${
                inputText.trim() && !isSending
                  ? "bg-[#0F172A]"
                  : "bg-slate-200 opacity-60"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <SendHorizontal
                  size={15}
                  color={inputText.trim() ? "#FFFFFF" : "#94A3B8"}
                  strokeWidth={2}
                />
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AuroraBackground>
  );
}
