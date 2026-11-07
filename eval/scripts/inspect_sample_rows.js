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

async function inspectSampleRows() {
  const tables = ["chat_rooms", "user_files", "study_schedule_items", "profiles", "content_items", "feed_cache", "user_actions", "interests", "followed_channels"];
  for (const t of tables) {
    const { data, error } = await supabase.from(t).select("*").limit(1);
    if (error) {
      console.log(`Table ${t} error:`, error.message);
    } else if (data && data.length > 0) {
      console.log(`Table ${t} columns:`, Object.keys(data[0]));
      console.log(`Table ${t} sample:`, JSON.stringify(data[0]));
    } else {
      console.log(`Table ${t} is empty (0 rows accessible to anon).`);
    }
  }
}

inspectSampleRows().catch(console.error);

