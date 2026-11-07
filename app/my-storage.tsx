import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import {
  ArrowLeft,
  UploadCloud,
  Trash2,
  HardDrive,
  FileText,
  FileCode,
  Image as ImageIcon,
  Film,
  FileSpreadsheet,
  File,
  AlertCircle,
} from "lucide-react-native";
import { useStorage } from "../src/features/storage/hooks";
import { Button } from "../src/components/ui/Button";

const TOTAL_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const k = 1024;
  if (bytes < k) return `${bytes} B`;
  if (bytes < k * k) return `${(bytes / k).toFixed(1)} KB`;
  if (bytes < k * k * k) return `${(bytes / (k * k)).toFixed(1)} MB`;
  return `${(bytes / (k * k * k)).toFixed(2)} GB`;
}

function getFileIcon(fileName: string, mimeType: string) {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (mimeType.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
    return <ImageIcon size={20} color="#FF6B35" strokeWidth={1.8} />;
  }
  if (mimeType.startsWith("video/") || ["mp4", "mov", "mkv", "webm"].includes(ext)) {
    return <Film size={20} color="#A78BFA" strokeWidth={1.8} />;
  }
  if (["ts", "tsx", "js", "jsx", "py", "json", "html", "css", "sql"].includes(ext)) {
    return <FileCode size={20} color="#38BDF8" strokeWidth={1.8} />;
  }
  if (["csv", "xlsx", "xls"].includes(ext)) {
    return <FileSpreadsheet size={20} color="#34D399" strokeWidth={1.8} />;
  }
  if (["pdf", "doc", "docx", "txt", "md"].includes(ext)) {
    return <FileText size={20} color="#FBBF24" strokeWidth={1.8} />;
  }
  return <File size={20} color="#94A3B8" strokeWidth={1.8} />;
}

export default function MyStorage() {
  const router = useRouter();
  const {
    files,
    totalUsedBytes,
    isLoading,
    isUploading,
    uploadError,
    upload,
    remove,
  } = useStorage();

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const usagePercent = Math.min(
    100,
    Math.max(0, (totalUsedBytes / TOTAL_QUOTA_BYTES) * 100)
  );

  const handlePickAndUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const fileName = asset.name;
      const fileSizeBytes = asset.size ?? 0;
      const fileType = asset.mimeType || "application/octet-stream";

      if (fileSizeBytes <= 0) {
        Alert.alert("Invalid File", "Selected file is empty.");
        return;
      }

      await upload(asset.uri, fileName, fileSizeBytes, fileType);
      Alert.alert("Success", `Uploaded "${fileName}" to Cloudflare R2.`);
    } catch (err: any) {
      const msg = err?.message || "Failed to upload file.";
      Alert.alert("Upload Failed", msg);
    }
  };

  const handleDelete = (fileId: string, fileName: string) => {
    Alert.alert(
      "Delete File",
      `Are you sure you want to permanently delete "${fileName}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeletingId(fileId);
            try {
              await remove(fileId);
            } catch (err: any) {
              Alert.alert("Error", err?.message || "Failed to delete file.");
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-[#F9F9FB]" edges={["top", "bottom"]}>
      {/* Header */}
      <View className="px-5 py-3.5 flex-row items-center justify-between border-b border-black/[0.04] bg-[#F9F9FB]">
        <View className="flex-row items-center">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 bg-white border border-black/[0.04] rounded-2xl items-center justify-center mr-3 active:bg-slate-50 shadow-xs"
          >
            <ArrowLeft size={18} color="#0F172A" strokeWidth={2} />
          </Pressable>
          <View>
            <Text className="text-lg font-extrabold text-[#0F172A] tracking-tight">Cloud Storage</Text>
            <Text className="text-[11px] text-[#64748B] font-medium">Cloudflare R2 • 5.0 GB Quota</Text>
          </View>
        </View>
      </View>

      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Storage Usage Bento Tile */}
        <View className="bg-white border border-black/[0.04] rounded-3xl p-5 mb-5 shadow-xs">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <View className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
                <HardDrive size={16} color="#4F46E5" strokeWidth={2} />
              </View>
              <Text className="text-sm font-bold text-[#0F172A] tracking-tight">Storage Usage</Text>
            </View>
            <Text className="text-xs font-bold text-[#0F172A]">
              {formatBytes(totalUsedBytes)} of 5.0 GB
            </Text>
          </View>

          {/* Progress bar */}
          <View className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden my-3">
            <View
              className="h-full rounded-full"
              style={{
                width: `${Math.max(usagePercent, 2)}%`,
                backgroundColor:
                  usagePercent > 90
                    ? "#EF4444"
                    : usagePercent > 70
                    ? "#F59E0B"
                    : "#4F46E5",
              }}
            />
          </View>

          <View className="flex-row items-center justify-between mt-0.5">
            <Text className="text-[11px] font-semibold text-[#64748B]">
              {usagePercent.toFixed(1)}% utilized
            </Text>
            <Text className="text-[11px] font-semibold text-[#64748B]">
              {formatBytes(Math.max(0, TOTAL_QUOTA_BYTES - totalUsedBytes))} remaining
            </Text>
          </View>
        </View>

        {/* Quota Error Banner if surfaced */}
        {uploadError && (
          <View className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 mb-5 flex-row items-center gap-3">
            <AlertCircle size={20} color="#E11D48" strokeWidth={2} />
            <Text className="text-xs text-rose-700 flex-1 leading-snug font-medium">
              {uploadError}
            </Text>
          </View>
        )}

        {/* Upload Button */}
        <View className="mb-6">
          <Button
            label={isUploading ? "Uploading to R2..." : "Upload File"}
            onPress={handlePickAndUpload}
            isLoading={isUploading}
            variant="primary"
          />
          <Text className="text-[#64748B] text-[11px] text-center mt-2 font-medium">
            Upload PDFs, study notes, datasets, or code files up to 5 GB.
          </Text>
        </View>

        {/* File List Header */}
        <View className="flex-row items-center justify-between mb-3 px-1">
          <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider">
            Your Stored Materials ({files.length})
          </Text>
        </View>

        {/* Loading State */}
        {isLoading ? (
          <View className="py-12 items-center justify-center">
            <ActivityIndicator size="large" color="#0F172A" />
            <Text className="text-xs text-[#64748B] mt-3 font-medium">Loading storage items...</Text>
          </View>
        ) : files.length === 0 ? (
          /* Empty State */
          <View className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 items-center justify-center my-2">
            <View className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mb-3 shadow-xs">
              <UploadCloud size={24} color="#4F46E5" strokeWidth={1.8} />
            </View>
            <Text className="text-sm font-bold text-[#0F172A] mb-1">No files uploaded yet</Text>
            <Text className="text-xs text-[#64748B] text-center leading-relaxed">
              Tap "Upload File" above to upload study materials, cheat sheets, or datasets.
            </Text>
          </View>
        ) : (
          /* List of files */
          <View className="gap-2.5">
            {files.map((file) => {
              const isDeleting = deletingId === file.id;
              const dateStr = file.created_at
                ? new Date(file.created_at).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : "";

              return (
                <View
                  key={file.id}
                  className="bg-white border border-black/[0.04] rounded-2xl p-3.5 flex-row items-center justify-between shadow-xs"
                >
                  <View className="flex-row items-center flex-1 mr-3">
                    <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-3 border border-slate-100">
                      {getFileIcon(file.file_name, file.file_type)}
                    </View>
                    <View className="flex-1">
                      <Text
                        className="text-sm font-bold text-[#0F172A] tracking-tight"
                        numberOfLines={1}
                      >
                        {file.file_name}
                      </Text>
                      <View className="flex-row items-center gap-2 mt-1">
                        <Text className="text-[11px] font-semibold text-[#64748B]">
                          {formatBytes(file.file_size_bytes)}
                        </Text>
                        {dateStr ? (
                          <>
                            <Text className="text-[10px] text-slate-300">•</Text>
                            <Text className="text-[11px] text-[#94A3B8]">
                              {dateStr}
                            </Text>
                          </>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => handleDelete(file.id, file.file_name)}
                    disabled={isDeleting}
                    className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 items-center justify-center active:bg-rose-100"
                    hitSlop={8}
                  >
                    {isDeleting ? (
                      <ActivityIndicator size="small" color="#E11D48" />
                    ) : (
                      <Trash2 size={15} color="#E11D48" strokeWidth={1.8} />
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
