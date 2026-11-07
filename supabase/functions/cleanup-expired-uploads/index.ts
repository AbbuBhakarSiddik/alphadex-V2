// supabase/functions/cleanup-expired-uploads/index.ts
// Scheduled maintenance worker: purges abandoned unconfirmed uploads and deletes objects from Cloudflare R2

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// @ts-ignore
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.18";
import { corsHeaders } from "../_shared/cors.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ success: false, reason: "Server misconfiguration" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Protection: Restrict execution strictly to service_role callers (e.g. pg_cron or admin webhook)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || authHeader !== `Bearer ${supabaseServiceKey}`) {
      return new Response(
        JSON.stringify({ success: false, reason: "Unauthorized: maintenance worker restricted to service_role" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Fetch expired pending reservations
    const nowIso = new Date().toISOString();
    const { data: expiredFiles, error: fetchErr } = await serviceClient
      .from("user_files")
      .select("id, r2_key, file_size_bytes")
      .eq("status", "pending")
      .lt("expires_at", nowIso);

    if (fetchErr) {
      return new Response(
        JSON.stringify({ success: false, reason: fetchErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const filesToPurge = expiredFiles ?? [];
    if (filesToPurge.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No expired reservations found", purgedCount: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. Initialize AWS R2 client to delete objects from storage
    const r2AccountId = Deno.env.get("R2_ACCOUNT_ID");
    const r2AccessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
    const r2SecretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
    const r2BucketName = Deno.env.get("R2_BUCKET_NAME");

    let aws: AwsClient | null = null;
    if (r2AccountId && r2AccessKeyId && r2SecretAccessKey && r2BucketName) {
      aws = new AwsClient({
        accessKeyId: r2AccessKeyId,
        secretAccessKey: r2SecretAccessKey,
        service: "s3",
        region: "auto",
      });
    }

    let deletedObjectsCount = 0;
    let releasedBytes = 0;

    for (const file of filesToPurge) {
      if (aws && file.r2_key) {
        const endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com/${r2BucketName}/${file.r2_key}`;
        try {
          await aws.fetch(endpoint, { method: "DELETE" });
          deletedObjectsCount++;
        } catch (delErr) {
          console.warn(`Failed to delete R2 object ${file.r2_key}:`, delErr);
        }
      }
      releasedBytes += Number(file.file_size_bytes) || 0;
    }

    // 3. Delete expired rows from database
    const fileIds = filesToPurge.map((f: any) => f.id);
    const { error: dbDeleteErr } = await serviceClient
      .from("user_files")
      .delete()
      .in("id", fileIds);

    if (dbDeleteErr) {
      return new Response(
        JSON.stringify({ success: false, reason: dbDeleteErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        purgedCount: filesToPurge.length,
        deletedR2Objects: deletedObjectsCount,
        releasedBytes,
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
