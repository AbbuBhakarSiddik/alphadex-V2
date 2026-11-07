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

async function fetchSchema() {
  const res = await fetch(`${url}/rest/v1/?apikey=${anonKey}`, {
    headers: {
      "Accept": "application/openapi+json, application/json",
      "apikey": anonKey,
    }
  });

  if (!res.ok) {
    console.log("Failed to fetch OpenAPI spec:", res.status, await res.text());
    return;
  }

  const spec = await res.json();
  fs.writeFileSync(path.join(__dirname, "../live_openapi_spec.json"), JSON.stringify(spec, null, 2));

  console.log("OpenAPI spec saved! Definitions found:");
  const defs = spec.definitions || {};
  for (const name of Object.keys(defs)) {
    console.log(`\nTable/View: ${name}`);
    const props = defs[name].properties || {};
    for (const [col, info] of Object.entries(props)) {
      console.log(`  - ${col}: ${info.type} (${info.format || info.description || "default"})`);
    }
  }
}

fetchSchema().catch(console.error);

