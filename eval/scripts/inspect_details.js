const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");
const path = require("path");

const envContent = fs.readFileSync(path.join(__dirname, "../../.env.local"), "utf8");
let url = "";
let anonKey = "";

for (const line of envContent.split("\n")) {
  const trimmed = line.trim();
  if (trimmed.startsWith("EXPO_PUBLIC_SUPABASE_URL=")) {
    url = trimmed.split("=")[1].trim();
  }
  if (trimmed.startsWith("EXPO_PUBLIC_SUPABASE_ANON_KEY=")) {
    anonKey = trimmed.split("=")[1].trim();
  }
}

const supabase = createClient(url, anonKey);

async function inspectDetails() {
  console.log("=== CHAT_MESSAGES ROW ===");
  const { data: msgData, error: msgErr } = await supabase.from("chat_messages").select("*").limit(1);
  if (msgErr) console.log("Msg error:", msgErr);
  else console.log("Msg row:", JSON.stringify(msgData[0], null, 2));

  console.log("\n=== STORAGE BUCKET CONFIGS ===");
  for (const b of ["chat-pending", "chat-attachments", "user-files"]) {
    const { data: bData, error: bErr } = await supabase.storage.getBucket(b);
    if (bErr) {
      console.log(`getBucket('${b}') error:`, bErr.message);
    } else {
      console.log(`Bucket '${b}':`, JSON.stringify(bData, null, 2));
    }
  }

  // Check public accessibility of chat-attachments by attempting a direct URL fetch
  const testUrl = `${url}/storage/v1/object/public/chat-attachments/non-existent.txt`;
  console.log("\nTesting public URL:", testUrl);
  try {
    const res = await fetch(testUrl);
    console.log("Public URL response status:", res.status);
    const body = await res.text();
    console.log("Public URL response body:", body);
  } catch (err) {
    console.log("Public fetch failed:", err.message);
  }
}

inspectDetails().catch(console.error);

