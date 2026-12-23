import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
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
  ScrollView,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import {
  SendHorizontal,
  Sparkles,
  RefreshCw,
  AlertCircle,
  RotateCw,
  X,
} from "lucide-react-native";
import Markdown from "react-native-markdown-display";
import { useTutorChat } from "../../src/features/assistant/hooks";
import type { TutorMessage } from "../../src/features/assistant/types";
import { useFeedStore } from "../../src/features/feed/store";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";

const SUGGESTED_PROMPTS = [
  "Summarize my saved topics",
  "Explain quantum superposition simply",
  "Quiz me on algorithms",
  "Suggest what I should study next",
];

const MONO_FONT = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

const markdownStyles = StyleSheet.create({
  body: { color: "#0F172A", fontSize: 14, lineHeight: 22 },
  heading1: { fontSize: 17, fontWeight: "700", color: "#0F172A", marginTop: 8, marginBottom: 4 },
  heading2: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginTop: 8, marginBottom: 4 },
  strong: { fontWeight: "700", color: "#0F172A" },
  bullet_list: { marginVertical: 4 },
  ordered_list: { marginVertical: 4 },
  list_item: { marginBottom: 4 },
  code_inline: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    fontFamily: MONO_FONT,
    color: "#4F46E5",
    fontSize: 13,
  },
  code_block: {
    backgroundColor: "#F8FAFC",
    padding: 10,
    borderRadius: 12,
    fontFamily: MONO_FONT,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    fontSize: 12,
  },
  fence: {
    backgroundColor: "#F8FAFC",
    padding: 10,
    borderRadius: 12,
    fontFamily: MONO_FONT,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    fontSize: 12,
  },
  paragraph: { marginTop: 0, marginBottom: 6 },
});

function formatTime(isoString?: string): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlashListRef<TutorMessage> | null>(null);

  const pendingTutorPrompt = useFeedStore((s) => s.pendingTutorPrompt);
  const setPendingTutorPrompt = useFeedStore((s) => s.setPendingTutorPrompt);

  const {
    messages,
    isLoading,
    isSending,
    error,
    canRetry,
    send,
    retry,
    clearError,
    refresh,
  } = useTutorChat();

  const [inputText, setInputText] = useState("");
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  // Consume deep-linked "Explain" prompt from Feed ContentCard
  useFocusEffect(
    useCallback(() => {
      if (pendingTutorPrompt && !isSending) {
        const prompt = pendingTutorPrompt;
        setPendingTutorPrompt(null);
        send(prompt);
      }
    }, [pendingTutorPrompt, setPendingTutorPrompt, isSending, send])
  );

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

  // Scroll smoothly to bottom when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [messages.length, isSending]);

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
        className={`mb-3.5 flex-row ${
          isUser ? "items-end justify-end" : "items-start justify-start"
        } gap-2 px-4`}
      >
        {!isUser ? (
          <View className="w-8 h-8 rounded-xl bg-white border border-slate-200/70 items-center justify-center mt-1">
            <Image
              source={require("../../assets/logo.png")}
              style={{ width: 20, height: 20, borderRadius: 5 }}
              resizeMode="cover"
            />
          </View>
        ) : null}

        <View className={isUser ? "max-w-[82%] items-end" : "flex-1 items-start"}>
          {!isUser ? (
            <Text className="text-[10px] font-bold text-indigo-600 mb-1 ml-1 uppercase tracking-wider">
              Alphadex Tutor
            </Text>
          ) : null}

          <View
            className={`px-4 py-3 rounded-2xl ${
              isUser
                ? "bg-[#0F172A] rounded-br-sm"
                : "w-full bg-white rounded-bl-sm border border-slate-200/70"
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
        <View className="w-8 h-8 rounded-xl bg-white border border-slate-200/70 items-center justify-center mt-1">
          <Image
            source={require("../../assets/logo.png")}
            style={{ width: 20, height: 20, borderRadius: 5 }}
            resizeMode="cover"
          />
        </View>
        <View className="flex-1 items-start">
          <Text className="text-[10px] font-bold text-indigo-600 mb-1 ml-1 uppercase tracking-wider">
            Alphadex Tutor
          </Text>
          <View className="px-4 py-2.5 bg-white rounded-2xl rounded-bl-sm border border-slate-200/70 flex-row gap-2 items-center">
            <ActivityIndicator size="small" color="#4F46E5" />
            <Text className="text-xs text-[#64748B] font-medium">
              Thinking...
            </Text>
          </View>
        </View>
      </View>
    );
  }, [isSending]);

  const bottomInset = insets.bottom > 0 ? insets.bottom : 8;
  const composerBottomPadding = isKeyboardVisible ? 8 : bottomInset + 58;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="h-14 border-b border-slate-200/60 px-5 flex-row items-center justify-between bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2.5">
            <View className="w-8 h-8 rounded-xl bg-white border border-slate-200/70 items-center justify-center">
              <Image
                source={require("../../assets/logo.png")}
                style={{ width: 20, height: 20, borderRadius: 5 }}
                resizeMode="cover"
              />
            </View>
            <View>
              <Text className="text-sm font-extrabold text-[#0F172A] tracking-tight">
                AI Study Guide
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[10px] text-emerald-600 font-bold tracking-wide">
                  Context-Aware Tutor
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={refresh}
            accessibilityRole="button"
            accessibilityLabel="Refresh conversation"
            className="w-8 h-8 rounded-full bg-white border border-slate-200/70 items-center justify-center active:bg-slate-50"
            hitSlop={8}
          >
            <RefreshCw size={13} color="#64748B" strokeWidth={1.9} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          {isLoading && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text className="text-[#64748B] text-xs font-medium mt-3">
                Loading conversation...
              </Text>
            </View>
          ) : messages.length === 0 ? (
            <ScrollView
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 24,
                paddingVertical: 16,
              }}
              keyboardShouldPersistTaps="handled"
            >
              <BentoCard
                variant="lavender"
                className="p-6 items-center w-full max-w-[340px] mb-5"
              >
                <View className="w-14 h-14 rounded-2xl bg-white items-center justify-center mb-3 border border-indigo-100">
                  <Sparkles size={24} color="#4F46E5" />
                </View>
                <Text className="text-base font-extrabold text-[#0F172A] text-center tracking-tight">
                  Ask anything about your studies
                </Text>
                <Text className="text-xs text-[#64748B] text-center mt-1 leading-relaxed">
                  Personalized to your selected topics and recent saved or liked items.
                </Text>
              </BentoCard>

              <View className="w-full max-w-[340px] gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <Pressable
                    key={prompt}
                    onPress={() => handleSend(prompt)}
                    accessibilityRole="button"
                    className="bg-white border border-slate-200/70 rounded-2xl px-4 py-3 flex-row items-center justify-between active:bg-slate-50"
                  >
                    <Text className="text-xs font-semibold text-[#0F172A] flex-1 mr-2">
                      {prompt}
                    </Text>
                    <SendHorizontal size={13} color="#4F46E5" strokeWidth={2} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : (
            <View className="flex-1 pt-3">
              <FlashList
                ref={listRef}
                data={messages}
                renderItem={renderItem}
                keyExtractor={(item) => item.id}
                ListFooterComponent={renderListFooter}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 16 }}
              />
            </View>
          )}

          {/* Error Banner */}
          {error ? (
            <View className="mx-4 mb-2 p-3 bg-rose-50 border border-rose-200 rounded-2xl flex-row items-center justify-between">
              <View className="flex-row items-center gap-2 flex-1 mr-2">
                <AlertCircle size={15} color="#E11D48" strokeWidth={1.9} />
                <Text className="text-xs text-rose-700 flex-1" numberOfLines={3}>
                  {error}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <AnimatedPressable
                  onPress={canRetry ? retry : refresh}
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
          ) : null}

          {/* Input Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-slate-200/60 bg-white/95 px-4 pt-3 flex-row items-end gap-2.5"
          >
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder="Ask anything or request a summary..."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={4000}
              style={{ maxHeight: 100 }}
              editable={!isSending}
              className="flex-1 bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-[#0F172A] border border-slate-200/80 font-medium"
            />

            <Pressable
              onPress={() => handleSend()}
              disabled={!inputText.trim() || isSending}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              className={`w-10 h-10 rounded-2xl items-center justify-center active:opacity-80 ${
                inputText.trim() && !isSending
                  ? "bg-[#0F172A]"
                  : "bg-slate-200 opacity-60"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <SendHorizontal
                  size={16}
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
