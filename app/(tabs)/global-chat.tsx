import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  Image,
  Pressable,
  Keyboard,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import {
  SendHorizontal,
  Image as ImageIcon,
  FileText,
  MessageCircle,
  ExternalLink,
  RefreshCw,
  Users,
  AlertCircle,
  X,
} from "lucide-react-native";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { Button } from "../../src/components/ui/Button";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import { useAuth } from "../../src/features/auth/hooks";
import { useChat } from "../../src/features/chat/hooks";
import {
  fetchGlobalRoomId,
  getSignedAttachmentUrl,
  MAX_CHAT_ATTACHMENT_BYTES,
} from "../../src/features/chat/api";
import type { ChatMessage } from "../../src/features/chat/types";
import { openSafeUrl } from "../../src/lib/url";

function getSafeExtension(fileName?: string | null, mimeType?: string | null, fallback = "jpg"): string {
  if (fileName && fileName.includes(".")) {
    const ext = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ext && ext.length <= 5) return ext;
  }
  if (mimeType) {
    if (mimeType.includes("png")) return "png";
    if (mimeType.includes("webp")) return "webp";
    if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
    if (mimeType.includes("pdf")) return "pdf";
  }
  return fallback;
}

function AttachmentView({
  attachmentUrl,
  attachmentType,
  isMe,
}: {
  attachmentUrl: string;
  attachmentType: "image" | "pdf" | null;
  isMe: boolean;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(false);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  const loadSignedUrl = useCallback(async () => {
    setIsLoadingUrl(true);
    setLoadFailed(false);
    try {
      const url = await getSignedAttachmentUrl(attachmentUrl);
      setSignedUrl(url);
      return url;
    } catch {
      setLoadFailed(true);
      return null;
    } finally {
      setIsLoadingUrl(false);
    }
  }, [attachmentUrl]);

  useEffect(() => {
    if (attachmentType === "image" && attachmentUrl) {
      loadSignedUrl();
    }
  }, [attachmentUrl, attachmentType, loadSignedUrl]);

  const handleOpenAttachment = async () => {
    const targetUrl = signedUrl ?? (await loadSignedUrl());
    if (targetUrl) {
      await openSafeUrl(targetUrl);
    } else {
      Alert.alert("Unavailable", "Couldn't load this attachment. Tap to retry.");
    }
  };

  if (attachmentType === "image") {
    return (
      <Pressable
        onPress={handleOpenAttachment}
        className="mt-2 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/60"
      >
        {signedUrl ? (
          <Image
            source={{ uri: signedUrl }}
            className="w-56 h-40 rounded-2xl"
            resizeMode="cover"
          />
        ) : (
          <View className="w-56 h-40 items-center justify-center bg-slate-100 rounded-2xl">
            {isLoadingUrl ? (
              <ActivityIndicator size="small" color="#4F46E5" />
            ) : (
              <View className="items-center px-3">
                <ImageIcon size={24} color="#94A3B8" strokeWidth={1.6} />
                <Text className="text-xs text-[#64748B] mt-1 text-center">
                  {loadFailed ? "Tap to retry loading image" : "Tap to view image"}
                </Text>
              </View>
            )}
          </View>
        )}
      </Pressable>
    );
  }

  if (attachmentType === "pdf") {
    return (
      <Pressable
        onPress={handleOpenAttachment}
        className={`mt-2 flex-row items-center gap-3 p-3 rounded-2xl border ${
          isMe
            ? "bg-slate-800 border-slate-700"
            : "bg-indigo-50/70 border-indigo-100"
        }`}
      >
        <FileText size={16} color={isMe ? "#FFFFFF" : "#4F46E5"} strokeWidth={1.8} />
        <View className="flex-1">
          <Text
            className={`text-xs font-semibold ${
              isMe ? "text-white" : "text-[#0F172A]"
            }`}
            numberOfLines={1}
          >
            PDF Attachment
          </Text>
          <Text
            className={`text-[10px] ${
              isMe ? "text-slate-300" : "text-[#64748B]"
            }`}
          >
            Tap to view document
          </Text>
        </View>
        <ExternalLink
          size={14}
          color={isMe ? "#FFFFFF" : "#4F46E5"}
          strokeWidth={1.8}
        />
      </Pressable>
    );
  }

  return null;
}

export default function GlobalChat() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const currentUserId = session?.user?.id;
  const listRef = useRef<FlashListRef<ChatMessage> | null>(null);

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

  const [roomId, setRoomId] = useState<string>("");
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isResolvingRoom, setIsResolvingRoom] = useState<boolean>(true);

  const resolveRoom = useCallback(async () => {
    setIsResolvingRoom(true);
    setRoomError(null);
    try {
      const id = await fetchGlobalRoomId();
      setRoomId(id);
    } catch (err) {
      setRoomError(
        err instanceof Error ? err.message : "Couldn't load the global chat room."
      );
    } finally {
      setIsResolvingRoom(false);
    }
  }, []);

  useEffect(() => {
    resolveRoom();
  }, [resolveRoom]);

  const {
    messages,
    isLoading,
    isLoadingMore,
    hasMore,
    isSending,
    error,
    sendText,
    sendAttachment,
    refresh,
    loadMore,
  } = useChat(roomId);

  const combinedLoading = isResolvingRoom || isLoading;
  const combinedError = roomError ?? error;
  const handleRefresh = useCallback(() => {
    if (!roomId) return resolveRoom();
    return refresh();
  }, [roomId, resolveRoom, refresh]);

  const chronologicalMessages = useMemo(
    () => [...messages].reverse(),
    [messages]
  );

  useEffect(() => {
    if (chronologicalMessages.length > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [chronologicalMessages.length]);

  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    uri: string;
    mimeType: string;
    extension: string;
    type: "image" | "pdf";
    name: string;
  } | null>(null);

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Permission Required",
          "Please grant photo library permissions to share images."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > MAX_CHAT_ATTACHMENT_BYTES) {
          Alert.alert("File too large", "Please choose an image 3 MB or smaller.");
          return;
        }
        const extension = getSafeExtension(asset.fileName, asset.mimeType, "jpg");
        const mimeType =
          asset.mimeType || (extension === "png" ? "image/png" : "image/jpeg");

        setSelectedFile({
          uri: asset.uri,
          mimeType,
          extension,
          type: "image",
          name: asset.fileName || "Image",
        });
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to pick image");
    }
  };

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.size && asset.size > MAX_CHAT_ATTACHMENT_BYTES) {
          Alert.alert("File too large", "Please choose a PDF 3 MB or smaller.");
          return;
        }

        setSelectedFile({
          uri: asset.uri,
          mimeType: asset.mimeType || "application/pdf",
          extension: "pdf",
          type: "pdf",
          name: asset.name || "PDF Document",
        });
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to pick document");
    }
  };

  const handleSend = async () => {
    if (isSending) return;

    if (!currentUserId) {
      Alert.alert(
        "Sign In Required",
        "Please sign in to send messages in Community Chat."
      );
      return;
    }

    if (selectedFile) {
      const res = await sendAttachment(
        selectedFile.uri,
        selectedFile.mimeType,
        selectedFile.extension,
        selectedFile.type,
        inputText.trim() || undefined
      );

      if (res.success) {
        setSelectedFile(null);
        setInputText("");
      } else {
        Alert.alert(
          "Couldn't send attachment",
          res.reason || "Content moderation rejected this upload."
        );
      }
      return;
    }

    const textToSend = inputText.trim();
    if (!textToSend) return;

    const res = await sendText(textToSend);
    if (res.success) {
      setInputText("");
    } else {
      Alert.alert(
        "Couldn't send message",
        res.reason || "Content moderation rejected this message."
      );
    }
  };

  const formatMessageTime = (isoString?: string) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const renderMessageBubble = ({ item }: { item: ChatMessage }) => {
    const isMe = item.user_id === currentUserId;
    const initial = (item.sender_name || "A").charAt(0).toUpperCase();

    return (
      <View
        className={`mb-3.5 flex-row items-end gap-2 ${
          isMe ? "justify-end" : "justify-start"
        }`}
      >
        {!isMe ? (
          <View className="w-8 h-8 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mb-1 overflow-hidden">
            {item.sender_avatar_url ? (
              <Image
                source={{ uri: item.sender_avatar_url }}
                className="w-8 h-8 rounded-2xl"
              />
            ) : (
              <Text className="text-xs font-bold text-indigo-700">{initial}</Text>
            )}
          </View>
        ) : null}

        <View className={`max-w-[78%] ${isMe ? "items-end" : "items-start"}`}>
          {!isMe ? (
            <Text className="text-[10px] font-bold text-[#64748B] mb-1 ml-1">
              {item.sender_name || "Anonymous Learner"}
            </Text>
          ) : null}

          <View
            className={`px-4 py-3 rounded-2xl ${
              isMe
                ? "bg-[#0F172A] rounded-br-sm"
                : "bg-white rounded-bl-sm border border-slate-200/70"
            }`}
          >
            {item.text ? (
              <Text
                className={`text-sm leading-5 ${
                  isMe ? "text-white font-medium" : "text-[#0F172A]"
                }`}
              >
                {item.text}
              </Text>
            ) : null}

            {item.attachment_url ? (
              <AttachmentView
                attachmentUrl={item.attachment_url}
                attachmentType={item.attachment_type}
                isMe={isMe}
              />
            ) : null}
          </View>

          <Text
            className={`text-[10px] text-[#94A3B8] mt-1 font-medium ${
              isMe ? "mr-1 text-right" : "ml-1 text-left"
            }`}
          >
            {formatMessageTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  const bottomInset = insets.bottom > 0 ? insets.bottom : 8;
  const composerBottomPadding = isKeyboardVisible ? 8 : bottomInset + 58;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="h-14 border-b border-slate-200/60 px-5 flex-row items-center justify-between bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2.5">
            <View className="w-8 h-8 rounded-xl bg-white border border-slate-200/70 items-center justify-center">
              <MessageCircle size={16} color="#4F46E5" strokeWidth={2} />
            </View>
            <View>
              <Text className="text-sm font-extrabold text-[#0F172A] tracking-tight">
                Community Chat
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[10px] text-emerald-600 font-bold tracking-wide">
                  AI Moderation Active
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={() => handleRefresh()}
            accessibilityRole="button"
            accessibilityLabel="Refresh messages"
            className="w-8 h-8 rounded-full bg-white border border-slate-200/70 items-center justify-center active:bg-slate-50"
          >
            <RefreshCw size={13} color="#64748B" strokeWidth={1.9} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          {combinedLoading && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text className="text-[#64748B] text-xs font-medium mt-3">
                Loading community stream...
              </Text>
            </View>
          ) : combinedError && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              <View className="w-full max-w-[320px] bg-rose-50 border border-rose-200/80 rounded-3xl p-6 items-center">
                <View className="w-11 h-11 rounded-2xl bg-white border border-rose-100 items-center justify-center mb-3">
                  <AlertCircle size={22} color="#E11D48" strokeWidth={2} />
                </View>
                <Text className="text-[#0F172A] text-sm font-bold mb-1">
                  Couldn't load chat
                </Text>
                <Text className="text-rose-700 text-xs text-center mb-4 leading-relaxed">
                  {combinedError}
                </Text>
                <View className="w-36">
                  <Button label="Retry" size="sm" onPress={handleRefresh} />
                </View>
              </View>
            </View>
          ) : messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8">
              <BentoCard variant="rose" className="p-6 items-center w-full max-w-[340px]">
                <View className="w-12 h-12 rounded-2xl bg-white border border-rose-100 items-center justify-center mb-3">
                  <Users size={22} color="#E11D48" strokeWidth={2} />
                </View>
                <Text className="text-base font-extrabold text-[#0F172A] text-center tracking-tight">
                  Start the conversation
                </Text>
                <Text className="text-xs text-[#64748B] text-center mt-1 leading-relaxed">
                  Share questions, notes, images, or PDFs (max 3 MB) with fellow learners.
                </Text>
              </BentoCard>
            </View>
          ) : (
            <View className="flex-1 px-4 pt-4">
              <FlashList
                ref={listRef}
                data={chronologicalMessages}
                renderItem={renderMessageBubble}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={
                  hasMore ? (
                    <View className="items-center mb-3">
                      <Pressable
                        onPress={loadMore}
                        disabled={isLoadingMore}
                        className="px-4 py-1.5 rounded-full bg-white border border-slate-200/80 active:bg-slate-50 flex-row items-center gap-2"
                      >
                        {isLoadingMore ? (
                          <ActivityIndicator size="small" color="#4F46E5" />
                        ) : (
                          <Text className="text-xs font-semibold text-[#475569]">
                            Load older messages
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  ) : null
                }
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 16 }}
              />
            </View>
          )}

          {/* Selected Attachment Preview Banner */}
          {selectedFile ? (
            <View className="bg-white border-t border-slate-200/60 px-4 py-2.5 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                {selectedFile.type === "image" ? (
                  <Image
                    source={{ uri: selectedFile.uri }}
                    className="w-9 h-9 rounded-xl bg-slate-100"
                    resizeMode="cover"
                  />
                ) : (
                  <View className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
                    <FileText size={16} color="#4F46E5" strokeWidth={1.9} />
                  </View>
                )}
                <View className="flex-1">
                  <Text className="text-xs font-bold text-[#0F172A]" numberOfLines={1}>
                    {selectedFile.name}
                  </Text>
                  <Text className="text-[10px] text-[#64748B]">
                    Ready to send (moderated)
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setSelectedFile(null)}
                disabled={isSending}
                hitSlop={8}
                className="w-7 h-7 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
              >
                <X size={14} color="#64748B" />
              </Pressable>
            </View>
          ) : null}

          {/* Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-slate-200/60 bg-white/95 px-4 pt-3 flex-row items-end gap-2"
          >
            <Pressable
              onPress={handlePickImage}
              disabled={isSending}
              accessibilityRole="button"
              accessibilityLabel="Attach image"
              className="w-10 h-10 rounded-2xl bg-slate-50 items-center justify-center border border-slate-200/80 active:bg-slate-100"
            >
              <ImageIcon size={17} color="#64748B" strokeWidth={1.8} />
            </Pressable>

            <Pressable
              onPress={handlePickDocument}
              disabled={isSending}
              accessibilityRole="button"
              accessibilityLabel="Attach PDF"
              className="w-10 h-10 rounded-2xl bg-slate-50 items-center justify-center border border-slate-200/80 active:bg-slate-100"
            >
              <FileText size={17} color="#64748B" strokeWidth={1.8} />
            </Pressable>

            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder={
                selectedFile ? "Add an optional caption..." : "Share with peers..."
              }
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={2000}
              style={{ maxHeight: 100 }}
              className="flex-1 bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-[#0F172A] border border-slate-200/80 font-medium"
              editable={!isSending}
            />

            <Pressable
              onPress={handleSend}
              disabled={isSending || !roomId || (!inputText.trim() && !selectedFile)}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              className={`w-10 h-10 rounded-2xl items-center justify-center active:opacity-80 ${
                roomId && (inputText.trim() || selectedFile) && !isSending
                  ? "bg-[#0F172A]"
                  : "bg-slate-200 opacity-60"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <SendHorizontal
                  size={16}
                  color={inputText.trim() || selectedFile ? "#FFFFFF" : "#94A3B8"}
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
