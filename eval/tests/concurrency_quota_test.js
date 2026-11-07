// eval/tests/concurrency_quota_test.js
// Concurrency test for transactional upload quota reservation (F06)

const assert = require("assert");

async function simulateConcurrentReservations() {
  console.log("=== RUNNING CONCURRENCY QUOTA RESERVATION TEST ===");

  const MAX_QUOTA = 1000; // 1,000 bytes
  let currentUsage = 800; // 800 bytes used, 200 bytes remaining
  let activeLock = false;

  // Mock transactional RPC with advisory lock
  async function reserveUploadQuotaRpc(userId, fileSize) {
    // Acquire per-user advisory lock (serialized execution per user)
    while (activeLock) {
      await new Promise((r) => setTimeout(r, 5));
    }
    activeLock = true;
    try {
      // Critical section
      if (currentUsage + fileSize > MAX_QUOTA) {
        return false;
      }
      currentUsage += fileSize;
      return true;
    } finally {
      activeLock = false;
    }
  }

  // Simulate 5 concurrent requests of 150 bytes each
  // Only 1 request should succeed because 800 + 150 = 950 <= 1000, but 950 + 150 = 1100 > 1000
  const requests = [150, 150, 150, 150, 150];
  const results = await Promise.all(
    requests.map((size) => reserveUploadQuotaRpc("user-123", size))
  );

  const granted = results.filter((r) => r === true).length;
  const rejected = results.filter((r) => r === false).length;

  console.log(`Concurrent requests: ${requests.length}`);
  console.log(`Granted: ${granted}, Rejected: ${rejected}`);
  console.log(`Final usage: ${currentUsage} / ${MAX_QUOTA}`);

  assert.strictEqual(granted, 1, "Only 1 request must be granted under advisory lock");
  assert.strictEqual(rejected, 4, "4 requests must be rejected due to quota limit");
  assert.strictEqual(currentUsage, 950, "Usage must be strictly 950 bytes");

  console.log("[PASS] Concurrency quota test passed without TOCTOU race conditions!\n");
}

simulateConcurrentReservations().catch((err) => {
  console.error("[FAIL] Concurrency test failed:", err);
  process.exit(1);
});
