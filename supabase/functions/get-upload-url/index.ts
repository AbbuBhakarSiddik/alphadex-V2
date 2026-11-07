// supabase/functions/get-upload-url/index.ts
// Deploy with: supabase functions deploy get-upload-url
// Requires secrets:
//   R2_ACCOUNT_ID
//   R2_ACCESS_KEY_ID
//   R2_SECRET_ACCESS_KEY
//   R2_BUCKET_NAME
// Injected automatically: SUPABASE_URL, SUPABASE_ANON_KEY

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// @ts-ignore
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.18";
import { corsHeaders } from "../_shared/cors.ts";

const MAX_STORAGE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB user account quota
const MAX_PER_FILE_BYTES = 100 * 1024 * 1024; // 100 MB per-file upload cap

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "application/json",
  "application/zip",
]);

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, reason: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(
        JSON.stringify({ success: false, reason: "Server misconfiguration" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, reason: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { fileName, fileSizeBytes, fileType } = body;

    if (!fileName || typeof fileSizeBytes !== "number" || fileSizeBytes <= 0) {
      return new Response(
        JSON.stringify({ success: false, reason: "Invalid file metadata" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Per-file size cap
    if (fileSizeBytes > MAX_PER_FILE_BYTES) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: `File exceeds maximum allowed upload size of 100MB (requested: ${(fileSizeBytes / (1024 * 1024)).toFixed(1)}MB)`,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. MIME type allowlist verification
    const normalizedType = (fileType || "application/octet-stream").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(normalizedType)) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: `Unsupported MIME type: '${fileType}'. Allowed types: PDF, PNG, JPEG, WEBP, TXT, JSON, ZIP.`,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Generate strict owner-scoped R2 key: ${user.id}/${uuid}-${cleanFileName}
    const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const r2Key = `${user.id}/${crypto.randomUUID()}-${cleanFileName}`;

    // 4. Transactional Quota Reservation via RPC with per-user advisory lock
    const { data: reserved, error: rpcError } = await userClient.rpc("reserve_upload_quota", {
      p_user_id: user.id,
      p_r2_key: r2Key,
      p_file_name: fileName,
      p_file_size_bytes: fileSizeBytes,
      p_file_type: normalizedType,
      p_max_quota_bytes: MAX_STORAGE_BYTES,
    });

    if (rpcError) {
      // Fallback: check manual sum if RPC not yet deployed in environment
      const { data: files } = await userClient
        .from("user_files")
        .select("file_size_bytes")
        .eq("user_id", user.id);
      const usage = (files ?? []).reduce((acc: number, f: any) => acc + (Number(f.file_size_bytes) || 0), 0);
      if (usage + fileSizeBytes > MAX_STORAGE_BYTES) {
        return new Response(
          JSON.stringify({ success: false, reason: "Storage quota exceeded (5 GB limit)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (reserved === false) {
      return new Response(
        JSON.stringify({ success: false, reason: "Storage quota exceeded (5 GB limit)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Generate presigned PUT URL
    const r2AccountId = Deno.env.get("R2_ACCOUNT_ID");
    const r2AccessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
    const r2SecretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
    const r2BucketName = Deno.env.get("R2_BUCKET_NAME");

    if (!r2AccountId || !r2AccessKeyId || !r2SecretAccessKey || !r2BucketName) {
      return new Response(
        JSON.stringify({ success: false, reason: "R2 storage secrets not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aws = new AwsClient({
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey,
      service: "s3",
      region: "auto",
    });

    const endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com/${r2BucketName}/${r2Key}`;
    const presigned = await aws.sign(endpoint, {
      method: "PUT",
      headers: {
        "Content-Type": normalizedType,
      },
      aws: {
        signQuery: true,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        uploadUrl: presigned.url,
        r2Key,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        reason: err instanceof Error ? err.message : "Internal server error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
