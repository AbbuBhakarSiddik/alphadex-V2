// supabase/functions/confirm-upload/index.ts
// Deploy with: supabase functions deploy confirm-upload

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// @ts-ignore
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.18";
import { corsHeaders } from "../_shared/cors.ts";

const MAX_PER_FILE_BYTES = 100 * 1024 * 1024; // 100 MB per-file upload cap

function verifyMagicBytes(bytes: Uint8Array, declaredType: string): boolean {
  if (bytes.length < 4) return false;
  const lower = declaredType.toLowerCase();

  if (lower.includes("pdf") || lower === "application/pdf") {
    // %PDF
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (lower.includes("png") || lower === "image/png") {
    // \x89PNG
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (lower.includes("jpeg") || lower.includes("jpg") || lower === "image/jpeg") {
    // \xFF\xD8\xFF
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (lower.includes("webp") || lower === "image/webp") {
    // RIFF....WEBP
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (lower.includes("zip") || lower === "application/zip") {
    // PK\x03\x04
    return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }
  if (lower.includes("json") || lower.includes("text") || lower === "text/plain" || lower === "application/json") {
    // Text/JSON: all readable UTF-8 or printable ASCII
    for (let i = 0; i < Math.min(bytes.length, 16); i++) {
      const b = bytes[i];
      if (b === 0) return false; // Null byte indicates binary
    }
    return true;
  }

  return false;
}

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
    const { r2Key, fileName, fileSizeBytes, fileType } = body;

    if (!r2Key || !fileName || typeof fileSizeBytes !== "number" || fileSizeBytes <= 0 || fileSizeBytes > MAX_PER_FILE_BYTES) {
      return new Response(
        JSON.stringify({ success: false, reason: "Missing or invalid required fields (file size must be 1B - 100MB)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Strict owner prefix check: User A cannot register User B's key
    if (!r2Key.startsWith(`${user.id}/`)) {
      return new Response(
        JSON.stringify({ success: false, reason: "Forbidden: key prefix does not match user id" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let verifiedSize = fileSizeBytes;

    // 2. Verify object existence, actual size, and 16-byte magic signature in R2
    const accountId = Deno.env.get("R2_ACCOUNT_ID");
    const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
    const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
    const bucketName = Deno.env.get("R2_BUCKET_NAME");

    if (accountId && accessKeyId && secretAccessKey && bucketName) {
      const aws = new AwsClient({
        accessKeyId,
        secretAccessKey,
        service: "s3",
        region: "auto",
      });
      const objectUrl = `https://${accountId}.r2.cloudflarestorage.com/${bucketName}/${r2Key}`;

      // HEAD verification
      const headRes = await aws.fetch(objectUrl, { method: "HEAD" });
      if (!headRes.ok) {
        return new Response(
          JSON.stringify({ success: false, reason: "Object not found in storage" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const actualSize = parseInt(headRes.headers.get("content-length") || "0", 10);
      if (actualSize !== fileSizeBytes) {
        return new Response(
          JSON.stringify({
            success: false,
            reason: `Declared size (${fileSizeBytes}) does not match actual object size (${actualSize})`,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      verifiedSize = actualSize;

      // 16-byte Ranged GET for magic bytes verification
      const rangeRes = await aws.fetch(objectUrl, {
        method: "GET",
        headers: { Range: "bytes=0-15" },
      });

      if (rangeRes.ok) {
        const headerBytes = new Uint8Array(await rangeRes.arrayBuffer());
        if (!verifyMagicBytes(headerBytes, fileType || "")) {
          // Reject and immediately purge invalid or malicious binary
          await aws.fetch(objectUrl, { method: "DELETE" });
          return new Response(
            JSON.stringify({ success: false, reason: "File signature does not match declared type allowlist" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    }

    // 3. Upsert confirmed record in user_files
    const { data, error } = await userClient
      .from("user_files")
      .upsert(
        {
          user_id: user.id,
          r2_key: r2Key,
          file_name: fileName,
          file_size_bytes: verifiedSize,
          file_type: fileType || "application/octet-stream",
          status: "confirmed",
          expires_at: null,
        },
        { onConflict: "r2_key" }
      )
      .select()
      .single();

    if (error) {
      return new Response(
        JSON.stringify({ success: false, reason: error.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, file: data }),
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
