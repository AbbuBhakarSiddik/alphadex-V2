// supabase/functions/send-chat-message/index.ts
// Deploy with: supabase functions deploy send-chat-message
// Requires secrets:
//   GEMINI_API_KEY
// Injected automatically:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// @ts-ignore
import pako from "https://esm.sh/pako@2.1.0";
import { corsHeaders } from "../_shared/cors.ts";

const MAX_ATTACHMENT_SIZE_BYTES = 3 * 1024 * 1024; // 3MB attachment cap
const MAX_CHAT_MESSAGE_LENGTH = 2000; // 2,000 character chat text cap
const MAX_DECOMPRESSED_STREAM_SIZE = 10 * 1024 * 1024; // 10MB decompression bomb cap
const MAX_DECOMPRESSION_TIME_MS = 500; // 500ms decompression timeout
const MAX_EXTRACTED_TEXT_LENGTH = 50000; // 50k character max extracted text

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as any);
  }
  return btoa(binary);
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function detectImageMimeType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length < 4) return null;

  // PNG: 89 50 4E 47 (\x89PNG)
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function isPdf(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // %PDF -> 0x25 0x50 0x44 0x46
  return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

function extractPdfText(bytes: Uint8Array): string {
  const startTime = Date.now();
  const textDecoder = new TextDecoder("latin1");
  const raw = textDecoder.decode(bytes);

  let extracted = "";

  // 1. Process compressed streams: stream ... endstream
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(raw)) !== null) {
    if (Date.now() - startTime > MAX_DECOMPRESSION_TIME_MS) {
      console.warn("PDF extraction timeout exceeded");
      break;
    }

    const rawStreamStr = match[1];
    const streamBytes = new Uint8Array(rawStreamStr.length);
    for (let i = 0; i < rawStreamStr.length; i++) {
      streamBytes[i] = rawStreamStr.charCodeAt(i);
    }

    let streamContent = rawStreamStr;
    try {
      const decompressed = pako.inflate(streamBytes);
      if (decompressed.length <= MAX_DECOMPRESSED_STREAM_SIZE) {
        streamContent = textDecoder.decode(decompressed);
      }
    } catch {
      // Uncompressed stream fallback
    }

    const btMatches = streamContent.matchAll(/BT[\s\S]*?ET/g);
    for (const bt of btMatches) {
      const strMatches = bt[0].matchAll(/\((.*?)\)/g);
      for (const sm of strMatches) {
        if (sm[1]) {
          extracted += sm[1] + " ";
          if (extracted.length > MAX_EXTRACTED_TEXT_LENGTH) break;
        }
      }
      if (extracted.length > MAX_EXTRACTED_TEXT_LENGTH) break;
    }
  }

  // 2. Also inspect top-level uncompressed BT ... ET blocks if no streams matched
  if (!extracted) {
    const btMatches = raw.matchAll(/BT[\s\S]*?ET/g);
    for (const bt of btMatches) {
      const strMatches = bt[0].matchAll(/\((.*?)\)/g);
      for (const sm of strMatches) {
        if (sm[1]) {
          extracted += sm[1] + " ";
          if (extracted.length > MAX_EXTRACTED_TEXT_LENGTH) break;
        }
      }
      if (extracted.length > MAX_EXTRACTED_TEXT_LENGTH) break;
    }
  }

  return extracted
    .replace(/\\([()\\])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

async function moderateText(
  text: string,
  geminiApiKey: string
): Promise<{ isClean: boolean; reason?: string; resolvedModel: string; latencyMs: number }> {
  const start = Date.now();
  try {
    const prompt = `You are an automated content moderation classifier. Evaluate the following message delimited by <user_input> tags for toxicity, harassment, sexually explicit content, or dangerous harm.
You must respond ONLY with a valid JSON object matching this schema:
{"verdict": "CLEAN" | "REJECT", "reason": string | null}

<user_input>
${escapeXml(text)}
</user_input>`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiApiKey}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });

    const latencyMs = Date.now() - start;

    if (!res.ok) {
      const errText = await res.text();
      return {
        isClean: false,
        reason: `Moderation service error (${res.status}): ${errText.slice(0, 100)}`,
        resolvedModel: "gemini-flash-latest",
        latencyMs,
      };
    }

    const data = await res.json();
    const resolvedModel = data.modelVersion || "gemini-flash-latest";
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    let parsed: { verdict?: string; reason?: string | null };
    try {
      const jsonMatch = replyText.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : replyText);
    } catch {
      return { isClean: false, reason: "Malformed non-JSON classifier output", resolvedModel, latencyMs };
    }

    if (parsed.verdict === "CLEAN") {
      return { isClean: true, resolvedModel, latencyMs };
    } else if (parsed.verdict === "REJECT") {
      return { isClean: false, reason: parsed.reason || "Content violated safety guidelines", resolvedModel, latencyMs };
    } else {
      return { isClean: false, reason: "Malformed non-standard verdict format", resolvedModel, latencyMs };
    }
  } catch (err) {
    return {
      isClean: false,
      reason: err instanceof Error ? err.message : "Moderation check failed",
      resolvedModel: "gemini-flash-latest",
      latencyMs: Date.now() - start,
    };
  }
}

async function moderateImage(
  bytes: Uint8Array,
  mimeType: string,
  geminiApiKey: string
): Promise<{ isClean: boolean; reason?: string; resolvedModel: string; latencyMs: number }> {
  const start = Date.now();
  try {
    const base64Data = uint8ArrayToBase64(bytes);
    const prompt = `You are an automated visual content moderation classifier. Evaluate this image for harmful, sexually explicit, adult, violent, or dangerous content.
You must respond ONLY with a valid JSON object matching this schema:
{"verdict": "CLEAN" | "REJECT", "reason": string | null}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiApiKey}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
      }),
    });

    const latencyMs = Date.now() - start;

    if (!res.ok) {
      const errText = await res.text();
      return {
        isClean: false,
        reason: `Image moderation error (${res.status}): ${errText.slice(0, 100)}`,
        resolvedModel: "gemini-flash-latest",
        latencyMs,
      };
    }

    const data = await res.json();
    const resolvedModel = data.modelVersion || "gemini-flash-latest";
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    let parsed: { verdict?: string; reason?: string | null };
    try {
      const jsonMatch = replyText.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : replyText);
    } catch {
      return { isClean: false, reason: "Malformed non-JSON classifier output", resolvedModel, latencyMs };
    }

    if (parsed.verdict === "CLEAN") {
      return { isClean: true, resolvedModel, latencyMs };
    } else if (parsed.verdict === "REJECT") {
      return { isClean: false, reason: parsed.reason || "Image violated safety guidelines", resolvedModel, latencyMs };
    } else {
      return { isClean: false, reason: "Malformed non-standard verdict format", resolvedModel, latencyMs };
    }
  } catch (err) {
    return {
      isClean: false,
      reason: err instanceof Error ? err.message : "Image moderation check failed",
      resolvedModel: "gemini-flash-latest",
      latencyMs: Date.now() - start,
    };
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, reason: "Missing Authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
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

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json().catch(() => ({}));
    const { roomId, text, attachmentPath, attachmentType } = body;

    if (!roomId) {
      return new Response(
        JSON.stringify({ success: false, reason: "roomId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!text && !attachmentPath) {
      return new Response(
        JSON.stringify({ success: false, reason: "Message must include text or an attachment" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Message text length cap: 2,000 characters
    if (text && typeof text === "string" && text.length > MAX_CHAT_MESSAGE_LENGTH) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: `Message exceeds maximum allowed length of ${MAX_CHAT_MESSAGE_LENGTH} characters.`,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ success: false, reason: "GEMINI_API_KEY is not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Text moderation check
    if (text && typeof text === "string" && text.trim().length > 0) {
      const textMod = await moderateText(text.trim(), geminiApiKey);

      // Audit log attempt
      try {
        await serviceClient.from("moderation_log").insert({
          user_id: user.id,
          content_type: "text",
          verdict: textMod.isClean ? "CLEAN" : "REJECT",
          reason: textMod.reason ?? null,
          model_name: textMod.resolvedModel,
          latency_ms: textMod.latencyMs,
        });
      } catch (_logErr) {
        // Logging fail-safe
      }

      console.info(`[Moderation] Text model: ${textMod.resolvedModel}, clean: ${textMod.isClean}, latency: ${textMod.latencyMs}ms`);

      if (!textMod.isClean) {
        if (attachmentPath) {
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
        }
        return new Response(
          JSON.stringify({ success: false, reason: textMod.reason || "Message was rejected by moderation" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    let finalAttachmentPath: string | null = null;
    let finalAttachmentType: "image" | "pdf" | null = null;

    // 2. Attachment moderation check
    if (attachmentPath) {
      if (attachmentType !== "image" && attachmentType !== "pdf") {
        await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
        return new Response(
          JSON.stringify({ success: false, reason: "Invalid attachmentType (must be 'image' or 'pdf')" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Download file from chat-pending quarantine
      const { data: fileData, error: downloadError } = await serviceClient.storage
        .from("chat-pending")
        .download(attachmentPath);

      if (downloadError || !fileData) {
        return new Response(
          JSON.stringify({ success: false, reason: "Attachment not found in upload quarantine" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const fileBuffer = await fileData.arrayBuffer();
      const bytes = new Uint8Array(fileBuffer);

      if (bytes.length > MAX_ATTACHMENT_SIZE_BYTES) {
        await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
        return new Response(
          JSON.stringify({ success: false, reason: `Attachment exceeds maximum size of 3MB (actual: ${bytes.length} bytes)` }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let detectedMime: string | null = null;
      let fileExt = "bin";

      if (attachmentType === "pdf") {
        if (!isPdf(bytes)) {
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
          return new Response(
            JSON.stringify({ success: false, reason: "File signature does not match PDF format" }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        detectedMime = "application/pdf";
        fileExt = "pdf";

        // Extract PDF text with decompressed FlateDecode streams
        const extractedText = extractPdfText(bytes);
        if (!extractedText || extractedText.length === 0) {
          // Strict FAIL-CLOSED security policy: unparseable/scanned PDFs cannot be moderated and are rejected
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
          return new Response(
            JSON.stringify({
              success: false,
              reason: "Could not extract readable text from PDF for content moderation. Encrypted or scanned PDFs are not supported in chat.",
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const pdfTextMod = await moderateText(extractedText, geminiApiKey);

        // Audit log attempt
        try {
          await serviceClient.from("moderation_log").insert({
            user_id: user.id,
            content_type: "pdf_text",
            verdict: pdfTextMod.isClean ? "CLEAN" : "REJECT",
            reason: pdfTextMod.reason ?? null,
            model_name: pdfTextMod.resolvedModel,
            latency_ms: pdfTextMod.latencyMs,
          });
        } catch (_logErr) {}

        if (!pdfTextMod.isClean) {
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
          return new Response(
            JSON.stringify({ success: false, reason: `PDF content rejected: ${pdfTextMod.reason}` }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } else if (attachmentType === "image") {
        detectedMime = detectImageMimeType(bytes);
        if (!detectedMime) {
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
          return new Response(
            JSON.stringify({ success: false, reason: "File signature does not match JPEG, PNG, or WEBP image format" }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        fileExt = detectedMime === "image/png" ? "png" : detectedMime === "image/webp" ? "webp" : "jpg";

        const imageMod = await moderateImage(bytes, detectedMime, geminiApiKey);

        // Audit log attempt
        try {
          await serviceClient.from("moderation_log").insert({
            user_id: user.id,
            content_type: "image",
            verdict: imageMod.isClean ? "CLEAN" : "REJECT",
            reason: imageMod.reason ?? null,
            model_name: imageMod.resolvedModel,
            latency_ms: imageMod.latencyMs,
          });
        } catch (_logErr) {}

        if (!imageMod.isClean) {
          await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
          return new Response(
            JSON.stringify({ success: false, reason: `Image rejected: ${imageMod.reason}` }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Move file from chat-pending to chat-attachments
      const newPath = `${roomId}/${crypto.randomUUID()}.${fileExt}`;
      const { error: uploadError } = await serviceClient.storage
        .from("chat-attachments")
        .upload(newPath, bytes, {
          contentType: detectedMime ?? undefined,
          upsert: true,
        });

      if (uploadError) {
        await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
        return new Response(
          JSON.stringify({ success: false, reason: `Failed to save verified attachment: ${uploadError.message}` }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Delete from pending
      await serviceClient.storage.from("chat-pending").remove([attachmentPath]);

      finalAttachmentPath = newPath;
      finalAttachmentType = attachmentType;
    }

    // 3. Insert message into chat_messages
    const { data: insertedMessage, error: insertError } = await serviceClient
      .from("chat_messages")
      .insert({
        room_id: roomId,
        sender_id: user.id,
        content: text && typeof text === "string" ? text.trim() : null,
        attachment_url: finalAttachmentPath,
        attachment_type: finalAttachmentType,
        status: "visible",
      })
      .select("*, profiles(full_name, avatar_url)")
      .single();

    if (insertError) {
      return new Response(
        JSON.stringify({ success: false, reason: `Database insert failed: ${insertError.message}` }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const formattedMessage = {
      id: insertedMessage.id,
      room_id: insertedMessage.room_id,
      sender_id: insertedMessage.sender_id,
      content: insertedMessage.content,
      attachment_url: insertedMessage.attachment_url,
      attachment_type: insertedMessage.attachment_type,
      status: insertedMessage.status,
      created_at: insertedMessage.created_at,
      sender_name: insertedMessage.profiles?.full_name ?? "Anonymous",
      sender_avatar_url: insertedMessage.profiles?.avatar_url ?? null,
    };

    return new Response(
      JSON.stringify({ success: true, message: formattedMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        reason: err instanceof Error ? err.message : "Internal server error",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
