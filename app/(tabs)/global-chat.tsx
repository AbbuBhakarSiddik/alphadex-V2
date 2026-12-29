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
  X,
} from "lucide-react-native";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { StatusState } from "../../src/components/ui/StatusState";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import { colors } from "../../src/theme/colors";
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
  hasText,
}: {
  attachmentUrl: string;
  attachmentType: "image" | "pdf" | null;
  isMe: boolean;
  hasText: boolean;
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
        accessibilityRole="button"
        accessibilityLabel={loadFailed ? "Retry loading image attachment" : "View image attachment"}
        className={`${hasText ? "mt-2" : ""} rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/60`}
        style={{ width: 224, maxWidth: "100%" }}
      >
        {signedUrl ? (
          <Image
            source={{ uri: signedUrl }}
            style={{ width: 224, height: 128, borderRadius: 16 }}
            resizeMode="cover"
          />
        ) : (
          <View
            style={{ width: 224, height: 128 }}
            className="items-center justify-center bg-slate-100 rounded-2xl"
          >
            {isLoadingUrl ? (
              <ActivityIndicator size="small" color={colors.brand.indigo} />
            ) : (
              <View className="items-center px-3">
                <ImageIcon size={24} color={colors.ink.secondary} strokeWidth={1.6} />
                <Text className="text-xs text-ink-secondary mt-1 text-center font-medium">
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
        accessibilityRole="button"
        accessibilityLabel="Open PDF attachment"
        style={{ width: 228, maxWidth: "100%" }}
        className={`${hasText ? "mt-2" : ""} min-h-[54px] flex-row items-center gap-3 px-3 py-2.5 rounded-2xl border ${
          isMe
            ? "bg-slate-800 border-slate-700"
            : "bg-indigo-50/70 border-indigo-100"
        }`}
      >
        <View
          className={`w-9 h-9 rounded-xl items-center justify-center flex-shrink-0 ${
            isMe ? "bg-slate-700" : "bg-card border border-indigo-100"
          }`}
        >
          <FileText size={17} color={isMe ? colors.ink.white : colors.brand.indigo} strokeWidth={1.9} />
        </View>
        <View className="flex-1 min-w-0">
          <Text
            className={`text-xs font-bold ${
              isMe ? "text-white" : "text-ink"
            }`}
            numberOfLines={1}
          >
            PDF Attachment
          </Text>
          <Text
            className={`text-[11px] mt-0.5 ${
              isMe ? "text-slate-300" : "text-ink-secondary"
            }`}
            numberOfLines={1}
          >
            Tap to view document
          </Text>
        </View>
        <View className="flex-shrink-0">
          <ExternalLink
            size={15}
            color={isMe ? colors.ink.white : colors.brand.indigo}
            strokeWidth={1.9}
          />
        </View>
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
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const baseHeightRef = useRef(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 120);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleContainerLayout = useCallback(
    (e: { nativeEvent: { layout: { height: number } } }) => {
      const h = e.nativeEvent.layout.height;
      setContainerHeight(h);
      if (!isKeyboardVisible && h > 0) {
        baseHeightRef.current = h;
      }
    },
    [isKeyboardVisible]
  );

  // On Android edge-to-edge, the window may NOT shrink when the keyboard opens;
  // subtract any actual container shrink so adjustResize devices never double-pad.
  const androidKeyboardInset = useMemo(() => {
    if (Platform.OS !== "android" || !isKeyboardVisible || keyboardHeight <= 0) {
      return 0;
    }
    const shrunkBy =
      baseHeightRef.current > 0 && containerHeight > 0
        ? Math.max(0, baseHeightRef.current - containerHeight)
        : 0;
    return Math.max(0, keyboardHeight - shrunkBy);
  }, [isKeyboardVisible, keyboardHeight, containerHeight]);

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
            <Text className="text-[11px] font-bold text-ink-secondary mb-1 ml-1">
              {item.sender_name || "Anonymous Learner"}
            </Text>
          ) : null}

          <View
            className={`${
              item.attachment_url && !item.text ? "p-2" : "px-4 py-3"
            } rounded-2xl ${
              isMe
                ? "bg-ink rounded-br-sm"
                : "bg-card rounded-bl-sm border border-slate-200/70"
            }`}
          >
            {item.text ? (
              <Text
                className={`text-sm leading-5 ${
                  isMe ? "text-white font-medium" : "text-ink"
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
                hasText={Boolean(item.text)}
              />
            ) : null}
          </View>

          <Text
            className={`text-[11px] text-ink-secondary mt-1 font-medium ${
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
  const composerBottomPadding = isKeyboardVisible
    ? Platform.OS === "android"
      ? androidKeyboardInset + 8
      : 8
    : bottomInset + 58;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="min-h-[60px] border-b border-slate-200/60 px-4 py-2 flex-row items-center justify-between bg-canvas/95">
          <View className="flex-row items-center gap-2.5">
            <View className="w-9 h-9 rounded-xl bg-card border border-slate-200/70 items-center justify-center">
              <MessageCircle size={17} color={colors.brand.indigo} strokeWidth={2} />
            </View>
            <View>
              <Text className="text-sm font-extrabold text-ink tracking-tight">
                Community Chat
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[11px] text-emerald-700 font-bold tracking-wide">
                  AI Moderation Active
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={() => handleRefresh()}
            accessibilityRole="button"
            accessibilityLabel="Refresh messages"
            className="w-11 h-11 rounded-full bg-card border border-slate-200/70 items-center justify-center"
          >
            <RefreshCw size={15} color={colors.ink.secondary} strokeWidth={1.9} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          onLayout={handleContainerLayout}
          className="flex-1"
        >
          {combinedLoading && messages.length === 0 ? (
            <StatusState
              mode="loading"
              title="Loading community stream..."
              message="Connecting to the global study room."
            />
          ) : combinedError && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              <StatusState
                mode="error"
                title="Couldn't load chat"
                message={combinedError}
                actionLabel="Retry"
                onAction={handleRefresh}
              />
            </View>
          ) : messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              <StatusState
                mode="empty"
                icon={Users}
                title="Start the conversation"
                message="Share questions, notes, images, or readable PDFs (max 3 MB) with fellow learners."
              />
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
                        accessibilityRole="button"
                        accessibilityLabel="Load older messages"
                        className="min-h-[44px] px-5 py-2 rounded-full bg-card border border-slate-200/80 active:bg-slate-50 flex-row items-center justify-center gap-2"
                      >
                        {isLoadingMore ? (
                          <ActivityIndicator size="small" color={colors.brand.indigo} />
                        ) : (
                          <Text className="text-xs font-semibold text-slate-700">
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

          {/* Sending Progress Banner */}
          {isSending ? (
            <View
              className="bg-indigo-50 border-t border-indigo-100 px-4 py-2 flex-row items-center gap-2"
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator size="small" color={colors.brand.indigo} />
              <Text className="text-xs font-semibold text-indigo-800">
                {selectedFile
                  ? "Uploading and checking attachment for safety..."
                  : "Checking message with AI moderation..."}
              </Text>
            </View>
          ) : null}

          {/* Selected Attachment Preview Banner */}
          {selectedFile ? (
            <View className="bg-card border-t border-slate-200/60 px-4 py-2.5 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                {selectedFile.type === "image" ? (
                  <Image
                    source={{ uri: selectedFile.uri }}
                    className="w-9 h-9 rounded-xl bg-slate-100"
                    resizeMode="cover"
                  />
                ) : (
                  <View className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
                    <FileText size={16} color={colors.brand.indigo} strokeWidth={1.9} />
                  </View>
                )}
                <View className="flex-1">
                  <Text className="text-xs font-bold text-ink" numberOfLines={1}>
                    {selectedFile.name}
                  </Text>
                  <Text className="text-[11px] text-ink-secondary">
                    Ready to send (checked before posting)
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setSelectedFile(null)}
                disabled={isSending}
                accessibilityRole="button"
                accessibilityLabel="Remove attachment"
                hitSlop={6}
                className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
              >
                <X size={15} color={colors.ink.secondary} />
              </Pressable>
            </View>
          ) : null}

          {/* Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-slate-200/60 bg-card/95 px-3 pt-3 flex-row items-end gap-2"
          >
            <Pressable
              onPress={handlePickImage}
              disabled={isSending}
              accessibilityRole="button"
              accessibilityLabel="Attach image"
              className="w-11 h-11 rounded-2xl bg-slate-50 items-center justify-center border border-slate-200/80 active:bg-slate-100"
            >
              <ImageIcon size={18} color={colors.ink.secondary} strokeWidth={1.8} />
            </Pressable>

            <Pressable
              onPress={handlePickDocument}
              disabled={isSending}
              accessibilityRole="button"
              accessibilityLabel="Attach PDF"
              className="w-11 h-11 rounded-2xl bg-slate-50 items-center justify-center border border-slate-200/80 active:bg-slate-100"
            >
              <FileText size={18} color={colors.ink.secondary} strokeWidth={1.8} />
            </Pressable>

            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder={
                selectedFile ? "Add an optional caption..." : "Share with peers..."
              }
              placeholderTextColor={colors.ink.secondary}
              accessibilityLabel="Community chat message"
              multiline
              maxLength={2000}
              style={{ maxHeight: 100 }}
              className="flex-1 min-h-[44px] bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-ink border border-slate-200/80 font-medium"
              editable={!isSending}
            />

            <Pressable
              onPress={handleSend}
              disabled={isSending || !roomId || (!inputText.trim() && !selectedFile)}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{
                disabled: isSending || !roomId || (!inputText.trim() && !selectedFile),
                busy: isSending,
              }}
              className={`w-11 h-11 rounded-2xl items-center justify-center active:opacity-80 ${
                roomId && (inputText.trim() || selectedFile) && !isSending
                  ? "bg-ink"
                  : "bg-slate-200 opacity-70"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={colors.ink.white} />
              ) : (
                <SendHorizontal
                  size={17}
                  color={inputText.trim() || selectedFile ? colors.ink.white : colors.ink.secondary}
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
