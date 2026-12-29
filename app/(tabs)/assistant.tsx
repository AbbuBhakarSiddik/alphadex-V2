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
import { StatusState } from "../../src/components/ui/StatusState";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import { colors } from "../../src/theme/colors";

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
    async (textToSend?: string) => {
      const message = (textToSend ?? inputText).trim();
      if (!message || isSending) return;
      const ok = await send(message);
      if (ok && !textToSend) {
        setInputText("");
      }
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
                ? "bg-ink rounded-br-sm"
                : "w-full bg-card rounded-bl-sm border border-slate-200/70"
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
            className={`text-[11px] text-ink-secondary mt-1 font-medium ${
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
          <View className="px-4 py-2.5 bg-card rounded-2xl rounded-bl-sm border border-slate-200/70 flex-row gap-2 items-center">
            <ActivityIndicator size="small" color={colors.brand.indigo} />
            <Text className="text-xs text-ink-secondary font-medium">
              Thinking (this can take up to 20s)...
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
        <View className="min-h-[60px] border-b border-slate-200/60 px-4 py-2 flex-row items-center justify-between bg-canvas/95">
          <View className="flex-row items-center gap-2.5">
            <View className="w-9 h-9 rounded-xl bg-card border border-slate-200/70 items-center justify-center">
              <Image
                source={require("../../assets/logo.png")}
                style={{ width: 22, height: 22, borderRadius: 5 }}
                resizeMode="cover"
                accessibilityLabel="Alphadex logo"
              />
            </View>
            <View>
              <Text className="text-sm font-extrabold text-ink tracking-tight">
                AI Study Guide
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[11px] text-emerald-700 font-bold tracking-wide">
                  Context-Aware Tutor
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={refresh}
            accessibilityRole="button"
            accessibilityLabel="Refresh conversation"
            className="w-11 h-11 rounded-full bg-card border border-slate-200/70 items-center justify-center"
          >
            <RefreshCw size={15} color={colors.ink.secondary} strokeWidth={1.9} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          {isLoading && messages.length === 0 ? (
            <StatusState
              mode="loading"
              title="Loading conversation..."
              message="Fetching your previous study guide history."
            />
          ) : error && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              <StatusState
                mode="error"
                title="Couldn't load tutor history"
                message={error}
                actionLabel="Retry"
                onAction={refresh}
              />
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
                <View className="w-14 h-14 rounded-2xl bg-card items-center justify-center mb-3 border border-indigo-100">
                  <Sparkles size={24} color={colors.brand.indigo} />
                </View>
                <Text className="text-base font-extrabold text-ink text-center tracking-tight">
                  Ask anything about your studies
                </Text>
                <Text className="text-xs text-ink-secondary text-center mt-1 leading-relaxed">
                  Personalized to your selected topics and recent saved or liked items.
                </Text>
              </BentoCard>

              <View className="w-full max-w-[340px] gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <Pressable
                    key={prompt}
                    onPress={() => handleSend(prompt)}
                    disabled={isSending}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask tutor: ${prompt}`}
                    className="min-h-[48px] bg-card border border-slate-200/70 rounded-2xl px-4 py-3 flex-row items-center justify-between active:bg-slate-50"
                  >
                    <Text className="text-xs font-semibold text-ink flex-1 mr-2">
                      {prompt}
                    </Text>
                    <SendHorizontal size={14} color={colors.brand.indigo} strokeWidth={2} />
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

          {/* Error Banner (only when messages exist; empty state uses StatusState) */}
          {error && messages.length > 0 ? (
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
                  accessibilityRole="button"
                  accessibilityLabel="Retry last message"
                  hitSlop={6}
                  className="min-h-[36px] bg-card border border-rose-200 px-3 py-1.5 rounded-xl flex-row items-center gap-1"
                >
                  <RotateCw size={12} color="#E11D48" />
                  <Text className="text-xs font-bold text-rose-700">
                    Retry
                  </Text>
                </AnimatedPressable>
                <AnimatedPressable
                  onPress={clearError}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss error"
                  className="w-9 h-9 rounded-full items-center justify-center active:bg-rose-100"
                  hitSlop={6}
                >
                  <X size={15} color={colors.ink.secondary} />
                </AnimatedPressable>
              </View>
            </View>
          ) : null}

          {/* Input Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-slate-200/60 bg-card/95 px-4 pt-3 flex-row items-end gap-2.5"
          >
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder="Ask anything or request a summary..."
              placeholderTextColor={colors.ink.secondary}
              accessibilityLabel="Message to AI Study Guide"
              multiline
              maxLength={4000}
              style={{ maxHeight: 100 }}
              editable={!isSending}
              className="flex-1 min-h-[44px] bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-ink border border-slate-200/80 font-medium"
            />

            <Pressable
              onPress={() => handleSend()}
              disabled={!inputText.trim() || isSending}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !inputText.trim() || isSending, busy: isSending }}
              className={`w-11 h-11 rounded-2xl items-center justify-center active:opacity-80 ${
                inputText.trim() && !isSending
                  ? "bg-ink"
                  : "bg-slate-200 opacity-70"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={colors.ink.white} />
              ) : (
                <SendHorizontal
                  size={17}
                  color={inputText.trim() ? colors.ink.white : colors.ink.secondary}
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
