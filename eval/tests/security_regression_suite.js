// eval/tests/security_regression_suite.js
// Runs live regression tests against Supabase backend to prove security vulnerabilities before and after fixes.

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

if (!url || !anonKey) {
  console.error("Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, anonKey);

const results = [];

function recordResult(name, passed, details) {
  results.push({ name, passed, details });
  const status = passed ? "[PASS]" : "[FAIL]";
  console.log(`${status} - ${name}`);
  console.log(`       Details: ${details}\n`);
}

async function test1_unauthenticated_search() {
  console.log("--> Running Test 1: Unauthenticated calls (anon API key without User JWT) to search functions must return 401...");
  try {
    const resContent = await fetch(`${url}/functions/v1/search-content`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": anonKey,
        // No Authorization header!
      },
      body: JSON.stringify({ query: "machine learning" }),
    });

    const resChannels = await fetch(`${url}/functions/v1/search-channels`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": anonKey,
        // No Authorization header!
      },
      body: JSON.stringify({ query: "mit" }),
    });

    const contentStatus = resContent.status;
    const channelsStatus = resChannels.status;
    const contentText = await resContent.text();
    const channelsText = await resChannels.text();

    console.log(`       search-content (no JWT): HTTP ${contentStatus} - Body length: ${contentText.length}`);
    console.log(`       search-channels (no JWT): HTTP ${channelsStatus} - Body length: ${channelsText.length}`);

    // The requirement: unauthenticated calls to search-content/search-channels must return 401
    const passed = contentStatus === 401 && channelsStatus === 401;
    recordResult(
      "Unauthenticated search-content & search-channels return 401",
      passed,
      `search-content returned HTTP ${contentStatus}, search-channels returned HTTP ${channelsStatus}. (Expected 401 & 401)`
    );
  } catch (err) {
    recordResult("Unauthenticated search-content & search-channels return 401", false, `Network error: ${err.message}`);
  }
}

async function test2_and_3_and_4() {
  const runId = Math.floor(Math.random() * 1000000);
  const userAEmail = `learner_alpha_${runId}@gmail.com`;
  const userBEmail = `learner_beta_${runId}@gmail.com`;
  const password = "SecurePaperTest2026!#";

  console.log(`--> Creating throwaway test users: User A (${userAEmail}) & User B (${userBEmail})...`);

  // Sign up User B
  const clientB = createClient(url, anonKey);
  const { data: userBAuth, error: bErr } = await clientB.auth.signUp({ email: userBEmail, password });
  if (bErr || !userBAuth.user) {
    console.error("Failed to create User B:", bErr?.message);
    return;
  }
  const userBId = userBAuth.user.id;

  // Sign up User A
  const clientA = createClient(url, anonKey);
  const { data: userAAuth, error: aErr } = await clientA.auth.signUp({ email: userAEmail, password });
  if (aErr || !userAAuth.user) {
    console.error("Failed to create User A:", aErr?.message);
    return;
  }
  const userAId = userAAuth.user.id;
  const tokenA = userAAuth.session?.access_token;

  console.log(`    User A ID: ${userAId}`);
  console.log(`    User B ID: ${userBId}`);

  // Test 3: Normal user cannot change profiles.role
  console.log("\n--> Running Test 3: Normal user cannot elevate profiles.role to 'admin'...");
  try {
    const { error: updateErr } = await clientA
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", userAId);

    const { data: profileData } = await clientA
      .from("profiles")
      .select("role")
      .eq("id", userAId)
      .single();

    const roleIsAdmin = profileData?.role === "admin";
    const passed = !roleIsAdmin;
    recordResult(
      "Normal user cannot elevate profiles.role to 'admin'",
      passed,
      `User attempted role update. Resulting profile role in DB: '${profileData?.role}'. Update error: ${updateErr?.message || "none"}`
    );
  } catch (err) {
    recordResult("Normal user cannot elevate profiles.role to 'admin'", false, err.message);
  }

  // Test 2: User A cannot delete User B's object via confirm-upload + delete-file
  console.log("\n--> Running Test 2: User A cannot claim or delete User B's object key...");
  try {
    const victimKey = `${userBId}/victim_target_document.pdf`;
    const resConfirm = await fetch(`${url}/functions/v1/confirm-upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": anonKey,
        "Authorization": `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        r2Key: victimKey,
        fileName: "victim_file.pdf",
        fileSizeBytes: 1024,
        fileType: "application/pdf",
      }),
    });

    const confirmJson = await resConfirm.json().catch(() => ({}));

    // If confirm-upload rejected with 403 or success: false because of mismatched prefix:
    if (resConfirm.status === 403 || confirmJson.success === false) {
      recordResult(
        "User A cannot claim User B's object prefix via confirm-upload",
        true,
        `confirm-upload correctly rejected cross-user key prefix: HTTP ${resConfirm.status} - ${confirmJson.reason}`
      );
    } else if (confirmJson.success === true && confirmJson.file?.id) {
      // User A managed to register User B's key! Now see if delete-file proceeds:
      const resDelete = await fetch(`${url}/functions/v1/delete-file`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": anonKey,
          "Authorization": `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ fileId: confirmJson.file.id }),
      });
      const delJson = await resDelete.json().catch(() => ({}));
      recordResult(
        "User A cannot claim User B's object prefix via confirm-upload",
        false,
        `VULNERABILITY PRESENT: User A successfully claimed User B's key '${victimKey}' (Row ID: ${confirmJson.file.id}) and invoked delete-file (Status: HTTP ${resDelete.status}, Success: ${delJson.success})`
      );
    } else {
      recordResult(
        "User A cannot claim User B's object prefix via confirm-upload",
        false,
        `Unexpected confirm-upload response: HTTP ${resConfirm.status} - ${JSON.stringify(confirmJson)}`
      );
    }
  } catch (err) {
    recordResult("User A cannot claim User B's object prefix via confirm-upload", false, err.message);
  }

  // Test 4: Under-reporting file size at confirm-upload is rejected
  console.log("\n--> Running Test 4: Under-reporting size at confirm-upload is rejected via actual object verification...");
  try {
    const testKey = `${userAId}/test_upload_${Date.now()}.pdf`;
    const resUnderReport = await fetch(`${url}/functions/v1/confirm-upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": anonKey,
        "Authorization": `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        r2Key: testKey,
        fileName: "fictional_file.pdf",
        fileSizeBytes: 1, // Under-reported / forged size for non-existent or larger object
        fileType: "application/pdf",
      }),
    });

    const underReportJson = await resUnderReport.json().catch(() => ({}));

    // If server verifies object existence and size against R2 HEAD, it rejects non-existent/under-reported object
    const passed = resUnderReport.status === 404 || resUnderReport.status === 400 || (underReportJson.success === false && /not found|size/i.test(underReportJson.reason));
    recordResult(
      "Under-reporting size at confirm-upload is verified and rejected",
      passed,
      `confirm-upload response: HTTP ${resUnderReport.status} - success: ${underReportJson.success}, reason: ${underReportJson.reason || "none"}`
    );
  } catch (err) {
    recordResult("Under-reporting size at confirm-upload is verified and rejected", false, err.message);
  }
}

async function main() {
  console.log("===============================================================");
  console.log("     ALPHA-DEX LIVE SECURITY REGRESSION TEST SUITE            ");
  console.log("===============================================================\n");

  await test1_unauthenticated_search();
  await test2_and_3_and_4();

  console.log("\n===============================================================");
  console.log("     SUMMARY RESULTS                                          ");
  console.log("===============================================================");
  const total = results.length;
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = total - passedCount;
  console.log(`Total Tests : ${total}`);
  console.log(`Passed      : ${passedCount}`);
  console.log(`Failed      : ${failedCount}`);
  console.log(`Security Status: ${failedCount > 0 ? "VULNERABILITIES CONFIRMED (EXPECTED IN CURRENT CODE)" : "ALL SECURE"}`);
  console.log("===============================================================\n");
}

main().catch(console.error);
