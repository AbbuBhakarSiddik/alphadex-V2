import { supabase } from "../../lib/supabase";
import { invokeEdgeFunction } from "../../lib/functions";
import type {
  UserFile,
  GetUploadUrlResponse,
  ConfirmUploadResponse,
  DeleteFileResponse,
} from "./types";

export const MAX_PER_FILE_BYTES = 100 * 1024 * 1024; // 100 MB per file
export const TOTAL_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB per user

export const ALLOWED_STORAGE_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "application/json",
  "application/zip",
] as const;

export function normalizeStorageMimeType(fileName: string, mimeType?: string | null): string {
  const lowerMime = (mimeType || "").toLowerCase().trim();
  if ((ALLOWED_STORAGE_MIME_TYPES as readonly string[]).includes(lowerMime)) {
    return lowerMime;
  }

  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "txt":
    case "md":
      return "text/plain";
    case "json":
      return "application/json";
    case "zip":
      return "application/zip";
    default:
      return lowerMime || "application/octet-stream";
  }
}

/**
 * Fetches the caller's stored files from the user_files table.
 */
export async function fetchFiles(): Promise<UserFile[]> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new Error("User must be authenticated to fetch files");
  }

  const { data, error } = await supabase
    .from("user_files")
    .select("id, user_id, r2_key, file_name, file_size_bytes, file_type, created_at")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data || []).map((row: any) => ({
    id: row.id,
    user_id: row.user_id,
    r2_key: row.r2_key,
    file_name: row.file_name,
    file_size_bytes: Number(row.file_size_bytes) || 0,
    file_type: row.file_type || "application/octet-stream",
    created_at: row.created_at,
  }));
}

/**
 * Calls the get-upload-url Edge Function to check quota and get an R2 presigned PUT URL.
 */
export async function getUploadUrl(
  fileName: string,
  fileSizeBytes: number,
  fileType: string
): Promise<GetUploadUrlResponse> {
  try {
    return await invokeEdgeFunction<GetUploadUrlResponse>("get-upload-url", {
      fileName,
      fileSizeBytes,
      fileType,
    });
  } catch (err) {
    return {
      success: false,
      reason: err instanceof Error ? err.message : "Failed to generate upload URL",
    };
  }
}

/**
 * Performs a raw HTTP PUT request to Cloudflare R2 using the presigned URL.
 */
export async function uploadToR2(
  uploadUrl: string,
  fileUri: string,
  fileType: string
): Promise<void> {
  const fileResponse = await fetch(fileUri);
  if (!fileResponse.ok) {
    throw new Error("Failed to read local file for upload");
  }
  const blob = await fileResponse.blob();

  const putResponse = await fetch(uploadUrl, {
    method: "PUT",
    body: blob,
    headers: {
      "Content-Type": fileType,
    },
  });

  if (!putResponse.ok) {
    const errorText = await putResponse.text().catch(() => "");
    throw new Error(
      `Storage upload rejected (${putResponse.status}): ${errorText.slice(0, 100)}`
    );
  }
}

/**
 * Calls confirm-upload Edge Function to verify & confirm the file record in user_files.
 */
export async function confirmUpload(
  r2Key: string,
  fileName: string,
  fileSizeBytes: number,
  fileType: string
): Promise<UserFile> {
  const data = await invokeEdgeFunction<ConfirmUploadResponse>("confirm-upload", {
    r2Key,
    fileName,
    fileSizeBytes,
    fileType,
  });

  if (!data?.success && data?.reason) {
    throw new Error(data.reason);
  }

  const file = data?.file;
  if (!file || !file.id) {
    throw new Error("Invalid response from server when confirming upload");
  }

  return {
    id: file.id,
    user_id: file.user_id,
    r2_key: file.r2_key,
    file_name: file.file_name,
    file_size_bytes: Number(file.file_size_bytes) || 0,
    file_type: file.file_type || "application/octet-stream",
    created_at: file.created_at,
  };
}

/**
 * Calls delete-file Edge Function to delete the file from R2 and the database.
 */
export async function deleteFile(fileId: string): Promise<DeleteFileResponse> {
  try {
    return await invokeEdgeFunction<DeleteFileResponse>("delete-file", {
      fileId,
    });
  } catch (err) {
    return {
      success: false,
      reason: err instanceof Error ? err.message : "Failed to delete file",
    };
  }
}
