import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import {
  UploadCloud,
  Trash2,
  HardDrive,
  FileText,
  FileCode,
  Image as ImageIcon,
  FileArchive,
  File,
  AlertCircle,
} from "lucide-react-native";
import { useStorage } from "../src/features/storage/hooks";
import {
  ALLOWED_STORAGE_MIME_TYPES,
  MAX_PER_FILE_BYTES,
  TOTAL_QUOTA_BYTES,
  normalizeStorageMimeType,
} from "../src/features/storage/api";
import { Button } from "../src/components/ui/Button";
import { Chip } from "../src/components/ui/Chip";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { AuroraBackground } from "../src/components/ui/AuroraBackground";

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
  if (
    mimeType.startsWith("image/") ||
    ["png", "jpg", "jpeg", "webp"].includes(ext)
  ) {
    return <ImageIcon size={20} color="#4F46E5" strokeWidth={1.8} />;
  }
  if (mimeType === "application/zip" || ext === "zip") {
    return <FileArchive size={20} color="#059669" strokeWidth={1.8} />;
  }
  if (mimeType === "application/json" || ext === "json") {
    return <FileCode size={20} color="#0284C7" strokeWidth={1.8} />;
  }
  if (mimeType === "application/pdf" || ["pdf", "txt", "md"].includes(ext)) {
    return <FileText size={20} color="#D97706" strokeWidth={1.8} />;
  }
  return <File size={20} color="#64748B" strokeWidth={1.8} />;
}

type FilterType = "all" | "pdf" | "image" | "other";

export default function MyStorage() {
  const router = useRouter();
  const {
    files,
    totalUsedBytes,
    isLoading,
    isUploading,
    uploadError,
    error,
    upload,
    remove,
    refresh,
  } = useStorage();

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const usagePercent =
    totalUsedBytes <= 0
      ? 0
      : Math.min(100, (totalUsedBytes / TOTAL_QUOTA_BYTES) * 100);

  const filteredFiles = useMemo(() => {
    if (filter === "all") return files;
    return files.filter((f) => {
      const mime = f.file_type.toLowerCase();
      if (filter === "pdf") return mime.includes("pdf");
      if (filter === "image") return mime.startsWith("image/");
      return !mime.includes("pdf") && !mime.startsWith("image/");
    });
  }, [files, filter]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePickAndUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [...ALLOWED_STORAGE_MIME_TYPES],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const fileName = asset.name;
      const fileSizeBytes = asset.size ?? 0;
      const fileType = normalizeStorageMimeType(fileName, asset.mimeType);

      if (fileSizeBytes <= 0) {
        Alert.alert("Invalid File", "The selected file is empty.");
        return;
      }
      if (fileSizeBytes > MAX_PER_FILE_BYTES) {
        Alert.alert(
          "File Too Large",
          "Each uploaded file must be 100 MB or smaller."
        );
        return;
      }
      if (!(ALLOWED_STORAGE_MIME_TYPES as readonly string[]).includes(fileType)) {
        Alert.alert(
          "Unsupported File Type",
          "Allowed formats: PDF, PNG, JPEG, WEBP, TXT, JSON, and ZIP."
        );
        return;
      }

      await upload(asset.uri, fileName, fileSizeBytes, fileType);
      Alert.alert("Uploaded", `"${fileName}" was saved to your cloud vault.`);
    } catch (err: any) {
      Alert.alert("Upload Failed", err?.message || "Failed to upload file.");
    }
  };

  const handleDelete = (fileId: string, fileName: string) => {
    Alert.alert(
      "Delete File",
      `Permanently delete "${fileName}"?`,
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
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScreenHeader
          title="Cloud Storage"
          subtitle="Cloudflare R2 • 5.0 GB Quota"
          onBack={() => router.back()}
        />

        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor="#0F172A"
            />
          }
        >
          {/* Storage Usage Card */}
          <View className="bg-white border border-slate-200/60 rounded-3xl p-5 mb-5">
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-2">
                <View className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
                  <HardDrive size={16} color="#4F46E5" strokeWidth={2} />
                </View>
                <Text className="text-sm font-bold text-[#0F172A] tracking-tight">
                  Storage Usage
                </Text>
              </View>
              <Text className="text-xs font-bold text-[#0F172A]">
                {formatBytes(totalUsedBytes)} of 5.0 GB
              </Text>
            </View>

            <View className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden my-3">
              {usagePercent > 0 ? (
                <View
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(usagePercent, 1.5)}%`,
                    backgroundColor:
                      usagePercent > 90
                        ? "#EF4444"
                        : usagePercent > 70
                        ? "#F59E0B"
                        : "#4F46E5",
                  }}
                />
              ) : null}
            </View>

            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] font-semibold text-[#64748B]">
                {usagePercent.toFixed(1)}% utilized
              </Text>
              <Text className="text-[11px] font-semibold text-[#64748B]">
                {formatBytes(Math.max(0, TOTAL_QUOTA_BYTES - totalUsedBytes))} remaining
              </Text>
            </View>
          </View>

          {/* Error Banners */}
          {error ? (
            <View className="bg-rose-50 border border-rose-200 rounded-2xl p-4 mb-4 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5 flex-1 mr-3">
                <AlertCircle size={18} color="#E11D48" strokeWidth={2} />
                <Text className="text-xs text-rose-700 flex-1 font-medium">
                  {error}
                </Text>
              </View>
              <View className="w-20">
                <Button label="Retry" size="sm" variant="secondary" onPress={refresh} />
              </View>
            </View>
          ) : null}

          {uploadError ? (
            <View className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 mb-5 flex-row items-center gap-3">
              <AlertCircle size={18} color="#E11D48" strokeWidth={2} />
              <Text className="text-xs text-rose-700 flex-1 leading-snug font-medium">
                {uploadError}
              </Text>
            </View>
          ) : null}

          {/* Upload Button */}
          <View className="mb-6">
            <Button
              label={isUploading ? "Uploading..." : "Upload File"}
              onPress={handlePickAndUpload}
              isLoading={isUploading}
              variant="primary"
              icon={<UploadCloud size={17} color="#FFFFFF" strokeWidth={2} />}
            />
            <Text className="text-[#64748B] text-[11px] text-center mt-2 font-medium">
              Supported: PDF, PNG, JPEG, WEBP, TXT, JSON, ZIP (max 100 MB per file).
            </Text>
          </View>

          {/* Header & Filter Chips */}
          <View className="flex-row items-center justify-between mb-2.5 px-0.5">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider">
              Stored Files ({filteredFiles.length})
            </Text>
          </View>

          {files.length > 0 ? (
            <View className="flex-row gap-2 mb-3.5">
              {(["all", "pdf", "image", "other"] as FilterType[]).map((t) => (
                <Chip
                  key={t}
                  compact
                  label={
                    t === "all"
                      ? "All"
                      : t === "pdf"
                      ? "PDFs"
                      : t === "image"
                      ? "Images"
                      : "Other"
                  }
                  isActive={filter === t}
                  onPress={() => setFilter(t)}
                />
              ))}
            </View>
          ) : null}

          {isLoading ? (
            <View className="py-12 items-center justify-center">
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text className="text-xs text-[#64748B] mt-3 font-medium">
                Loading files...
              </Text>
            </View>
          ) : filteredFiles.length === 0 ? (
            <View className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 items-center justify-center my-2">
              <View className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mb-3">
                <UploadCloud size={24} color="#4F46E5" strokeWidth={1.8} />
              </View>
              <Text className="text-sm font-bold text-[#0F172A] mb-1">
                {files.length === 0 ? "No files uploaded yet" : "No files in this category"}
              </Text>
              <Text className="text-xs text-[#64748B] text-center leading-relaxed">
                {files.length === 0
                  ? "Upload study notes, PDFs, images, or JSON datasets to keep them synced."
                  : "Switch filter to see your other uploaded materials."}
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {filteredFiles.map((file) => {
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
                    className="bg-white border border-slate-200/60 rounded-2xl p-3.5 flex-row items-center justify-between"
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
                        <View className="flex-row items-center gap-2 mt-0.5">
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
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${file.file_name}`}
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
    </AuroraBackground>
  );
}
