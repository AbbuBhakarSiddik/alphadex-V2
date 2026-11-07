const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");
const path = require("path");

// Read .env.local to get Supabase URL and anon key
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

console.log("Connecting to:", url);

const supabase = createClient(url, anonKey);

async function probe() {
  const tables = [
    "profiles",
    "interests",
    "followed_channels",
    "content_items",
    "user_actions",
    "feed_cache",
    "chat_history",
    "chat_rooms",
    "chat_messages",
    "user_files",
    "study_schedule_items",
    "moderation_log",
    "rate_limits"
  ];

  console.log("\n--- TABLE PROBE ---");
  for (const t of tables) {
    const { data, error, status } = await supabase.from(t).select("*").limit(1);
    if (error) {
      console.log(`Table '${t}': Status ${status} - Error code: ${error.code}, message: ${error.message}`);
    } else {
      console.log(`Table '${t}': Status ${status} - Exists! Row count retrieved: ${data.length}`);
    }
  }

  console.log("\n--- STORAGE BUCKET PROBE ---");
  const { data: buckets, error: bErr } = await supabase.storage.listBuckets();
  if (bErr) {
    console.log("listBuckets error:", bErr.message);
  } else {
    console.log("Buckets found:", buckets.map(b => ({ id: b.id, name: b.name, public: b.public })));
  }

  // Also check specific buckets directly
  for (const b of ["chat-pending", "chat-attachments", "user-files"]) {
    const { data, error } = await supabase.storage.from(b).list();
    if (error) {
      console.log(`Bucket '${b}' access error:`, error.message);
    } else {
      console.log(`Bucket '${b}' accessible, item count: ${data.length}`);
    }
  }
}

probe().catch(console.error);

