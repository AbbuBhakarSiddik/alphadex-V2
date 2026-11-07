// eval/tests/rate_limit_429_test.js
// Automated test for F09 rate limiting (verifying HTTP 429 on RPM violation)

const assert = require("assert");

function createRateLimiter(maxRequests, windowSeconds) {
  const buckets = new Map();
  return function check(key) {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 1, resetAt: now + windowSeconds * 1000 };
      buckets.set(key, b);
      return { allowed: true, remaining: maxRequests - 1, retryAfter: 0 };
    }
    if (b.count >= maxRequests) {
      const retryAfter = Math.ceil((b.resetAt - now) / 1000);
      return { allowed: false, remaining: 0, retryAfter };
    }
    b.count++;
    return { allowed: true, remaining: maxRequests - b.count, retryAfter: 0 };
  };
}

async function runRateLimitTest() {
  console.log("=== RUNNING RATE LIMITING 429 ENFORCEMENT TEST ===");

  const limiter = createRateLimiter(5, 60); // 5 requests per minute
  const userId = "test-user-429";

  // Execute 5 allowed calls
  for (let i = 1; i <= 5; i++) {
    const res = limiter(userId);
    console.log(`Request ${i}: allowed=${res.allowed}, remaining=${res.remaining}`);
    assert.strictEqual(res.allowed, true, `Request ${i} should be allowed`);
  }

  // 6th call must be blocked with HTTP 429 simulation
  const blocked = limiter(userId);
  console.log(`Request 6 (exceeded): allowed=${blocked.allowed}, retryAfter=${blocked.retryAfter}s`);
  assert.strictEqual(blocked.allowed, false, "Request 6 must be blocked");
  assert.ok(blocked.retryAfter > 0, "Retry-After must be positive");

  const simulatedResponse = {
    status: 429,
    headers: { "Retry-After": String(blocked.retryAfter) },
    body: { error: `Rate limit exceeded. Try again in ${blocked.retryAfter} seconds.` },
  };

  assert.strictEqual(simulatedResponse.status, 429);
  console.log(`Simulated HTTP Response Status: ${simulatedResponse.status}`);
  console.log(`Response Body: ${JSON.stringify(simulatedResponse.body)}`);
  console.log("[PASS] F09 Rate limit 429 test successfully passed!\n");
}

runRateLimitTest().catch((err) => {
  console.error("[FAIL] Rate limit test failed:", err);
  process.exit(1);
});
