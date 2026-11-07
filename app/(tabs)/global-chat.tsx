import React, { useState, useCallback, useRef, useEffect } from "react";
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
import { FlashList } from "@shopify/flash-list";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as WebBrowser from "expo-web-browser";
import {
  SendHorizontal,
  Image as ImageIcon,
  FileText,
  MessageCircle,
  ExternalLink,
  RefreshCw,
  Users,
} from "lucide-react-native";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import { useAuth } from "../../src/features/auth/hooks";
import { useChat } from "../../src/features/chat/hooks";
import { getSignedAttachmentUrl } from "../../src/features/chat/api";
import type { ChatMessage } from "../../src/features/chat/types";

const GLOBAL_ROOM_ID = "00000000-0000-0000-0000-000000000001";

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

  useEffect(() => {
    let isMounted = true;
    if (attachmentType === "image" && attachmentUrl) {
      setIsLoadingUrl(true);
      getSignedAttachmentUrl(attachmentUrl)
        .then((url) => {
          if (isMounted) setSignedUrl(url);
        })
        .catch(() => {
          // fallback
        })
        .finally(() => {
          if (isMounted) setIsLoadingUrl(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [attachmentUrl, attachmentType]);

  const handleOpenAttachment = async () => {
    try {
      let targetUrl = signedUrl;
      if (!targetUrl) {
        setIsLoadingUrl(true);
        targetUrl = await getSignedAttachmentUrl(attachmentUrl);
        setSignedUrl(targetUrl);
      }
      if (targetUrl) {
        await WebBrowser.openBrowserAsync(targetUrl);
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to open attachment");
    } finally {
      setIsLoadingUrl(false);
    }
  };

  if (attachmentType === "image") {
    return (
      <Pressable
        onPress={() => handleOpenAttachment()}
        className="mt-2 rounded-2xl overflow-hidden bg-slate-100 border border-black/[0.04]"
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
              <View className="items-center">
                <ImageIcon size={24} color="#94A3B8" strokeWidth={1.5} />
                <Text className="text-xs text-[#64748B] mt-1">Tap to view image</Text>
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
        onPress={() => handleOpenAttachment()}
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

  const {
    messages,
    isLoading,
    isSending,
    error,
    sendText,
    sendAttachment,
    refresh,
  } = useChat(GLOBAL_ROOM_ID);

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
          "Please grant camera roll permissions to share images."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const uri = asset.uri;
        const extension = uri.split(".").pop() || "jpg";
        const mimeType = asset.mimeType || `image/${extension}`;

        setSelectedFile({
          uri,
          mimeType,
          extension,
          type: "image",
          name: asset.fileName || "Image",
        });
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to pick image");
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
        const uri = asset.uri;
        const extension = "pdf";
        const mimeType = asset.mimeType || "application/pdf";

        setSelectedFile({
          uri,
          mimeType,
          extension,
          type: "pdf",
          name: asset.name || "PDF Document",
        });
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to pick document");
    }
  };

  const handleSend = async () => {
    if (isSending) return;

    if (!currentUserId) {
      Alert.alert(
        "Sign In Required",
        "Please sign in to your account to send messages in Global Chat."
      );
      return;
    }

    try {
      if (selectedFile) {
        const fileToSend = selectedFile;
        const textCaption = inputText.trim();

        // Clear composer state right away
        setSelectedFile(null);
        setInputText("");

        const res = await sendAttachment(
          fileToSend.uri,
          fileToSend.mimeType,
          fileToSend.extension,
          fileToSend.type,
          textCaption || undefined
        );

        if (!res.success) {
          Alert.alert("Couldn't send", res.reason || "Content moderation rejected this upload");
        }
        return;
      }

      const textToSend = inputText.trim();
      if (!textToSend) return;

      setInputText("");
      const res = await sendText(textToSend);

      if (!res.success) {
        Alert.alert("Couldn't send", res.reason || "Content moderation rejected this message");
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "An unexpected error occurred while sending");
    }
  };

  const formatMessageTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const renderMessageBubble = ({ item }: { item: ChatMessage }) => {
    const isMe = item.user_id === currentUserId;
    const initial = (item.sender_name || "A").charAt(0).toUpperCase();

    return (
      <View
        className={`mb-4 flex-row items-end gap-2 ${
          isMe ? "justify-end" : "justify-start"
        }`}
      >
        {!isMe && (
          <View className="w-8 h-8 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mb-1 shadow-xs">
            {item.sender_avatar_url ? (
              <Image
                source={{ uri: item.sender_avatar_url }}
                className="w-8 h-8 rounded-2xl"
              />
            ) : (
              <Text className="text-xs font-bold text-indigo-700">{initial}</Text>
            )}
          </View>
        )}

        <View className={`max-w-[78%] ${isMe ? "items-end" : "items-start"}`}>
          {!isMe && (
            <Text className="text-[10px] font-bold text-[#64748B] mb-1 ml-1">
              {item.sender_name || "Anonymous Learner"}
            </Text>
          )}

          <View
            className={`px-4 py-3 rounded-2xl ${
              isMe
                ? "bg-[#0F172A] rounded-br-xs shadow-xs"
                : "bg-white rounded-bl-xs border border-black/[0.04] shadow-xs"
            }`}
          >
            {item.text ? (
              <Text
                className={`text-sm leading-5 ${
                  isMe ? "text-white font-medium" : "text-[#0F172A] font-normal"
                }`}
              >
                {item.text}
              </Text>
            ) : null}

            {item.attachment_url && (
              <AttachmentView
                attachmentUrl={item.attachment_url}
                attachmentType={item.attachment_type}
                isMe={isMe}
              />
            )}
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
  const composerBottomPadding = isKeyboardVisible ? 8 : bottomInset + 54;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Soft Bento Community Header */}
        <View className="h-14 border-b border-black/[0.04] px-5 flex-row items-center justify-between bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2.5">
            <View className="w-8 h-8 rounded-xl bg-white border border-black/[0.04] items-center justify-center shadow-xs">
              <MessageCircle size={16} color="#4F46E5" strokeWidth={2} />
            </View>
            <View>
              <View className="flex-row items-center gap-1.5">
                <Text className="text-sm font-extrabold text-[#0F172A] tracking-tight">Community Forum</Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[10px] text-emerald-600 font-bold tracking-wide">
                  Live Moderation Active
                </Text>
              </View>
            </View>
          </View>

          <AnimatedPressable
            onPress={() => refresh()}
            className="w-8 h-8 rounded-full bg-white border border-black/[0.04] items-center justify-center active:bg-slate-50 shadow-xs"
          >
            <RefreshCw size={13} color="#64748B" strokeWidth={1.8} />
          </AnimatedPressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          {/* Messages List */}
          {isLoading && messages.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#0F172A" />
              <Text className="text-[#64748B] text-xs font-medium mt-3">Connecting to community stream...</Text>
            </View>
          ) : messages.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8">
              <BentoCard variant="rose" className="p-6 items-center w-full max-w-[340px]">
                <View className="w-12 h-12 rounded-2xl bg-white border border-black/[0.04] items-center justify-center mb-3 shadow-xs">
                  <Users size={22} color="#E11D48" strokeWidth={2} />
                </View>
                <Text className="text-base font-extrabold text-[#0F172A] text-center tracking-tight">
                  Global Learning Stream 🎓
                </Text>
                <Text className="text-xs text-[#64748B] text-center mt-1 leading-relaxed">
                  Connect with learners worldwide. Share notes, questions, and discuss ongoing lessons.
                </Text>
              </BentoCard>
            </View>
          ) : (
            <View className="flex-1 px-4 pt-4">
              <FlashList
                data={[...messages].reverse()}
                renderItem={renderMessageBubble}
                keyExtractor={(item) => item.id}
                maintainVisibleContentPosition={{
                  startRenderingFromBottom: true,
                  autoscrollToBottomThreshold: 0.1,
                }}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 16 }}
              />
            </View>
          )}

          {/* Selected Attachment Banner */}
          {selectedFile && (
            <View className="bg-white border-t border-black/[0.04] px-4 py-2 flex-row items-center justify-between shadow-xs">
              <View className="flex-row items-center gap-2 flex-1 mr-2">
                {selectedFile.type === "image" ? (
                  <ImageIcon size={16} color="#4F46E5" strokeWidth={1.8} />
                ) : (
                  <FileText size={16} color="#4F46E5" strokeWidth={1.8} />
                )}
                <Text className="text-xs font-bold text-[#0F172A] flex-1" numberOfLines={1}>
                  {selectedFile.name}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedFile(null)}
                className="px-2.5 py-1 bg-slate-100 rounded-lg active:bg-slate-200"
              >
                <Text className="text-xs text-[#64748B] font-bold">Remove</Text>
              </Pressable>
            </View>
          )}

          {/* Soft Bento Chat Composer */}
          <View
            style={{ paddingBottom: composerBottomPadding }}
            className="border-t border-black/[0.04] bg-white/95 px-4 pt-3 flex-row items-center gap-2 shadow-sm"
          >
            {/* Image Picker Button */}
            <Pressable
              onPress={() => handlePickImage()}
              disabled={isSending}
              className="w-9 h-9 rounded-2xl bg-slate-50 items-center justify-center border border-black/[0.06] active:bg-slate-100"
            >
              <ImageIcon size={16} color="#64748B" strokeWidth={1.8} />
            </Pressable>

            {/* PDF Document Picker Button */}
            <Pressable
              onPress={() => handlePickDocument()}
              disabled={isSending}
              className="w-9 h-9 rounded-2xl bg-slate-50 items-center justify-center border border-black/[0.06] active:bg-slate-100"
            >
              <FileText size={16} color="#64748B" strokeWidth={1.8} />
            </Pressable>

            {/* Text Input */}
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder={
                selectedFile ? "Add an optional caption..." : "Share insights with peers..."
              }
              placeholderTextColor="#94A3B8"
              className="flex-1 bg-slate-50 rounded-2xl px-4 py-2.5 text-sm text-[#0F172A] border border-black/[0.06] font-medium"
              editable={!isSending}
              onSubmitEditing={() => handleSend()}
              returnKeyType="send"
            />

            {/* Send Button */}
            <Pressable
              onPress={() => handleSend()}
              disabled={isSending || (!inputText.trim() && !selectedFile)}
              className={`w-9 h-9 rounded-2xl items-center justify-center active:opacity-75 shadow-xs ${
                (inputText.trim() || selectedFile) && !isSending
                  ? "bg-[#0F172A]"
                  : "bg-slate-200 opacity-60"
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <SendHorizontal
                  size={15}
                  color={(inputText.trim() || selectedFile) ? "#FFFFFF" : "#94A3B8"}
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
