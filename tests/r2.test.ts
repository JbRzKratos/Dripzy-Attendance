import test from "node:test";
import assert from "node:assert/strict";
import { r2PresignGet } from "../supabase/functions/workforce/r2.ts";

test("R2 SigV4 presigned GET URL includes required params and 60s expiry", () => {
  const cfg = {
    accountId: "3fbcbcdfac79b750f3bbb60412215f81",
    accessKeyId: "test-access-key",
    secretAccessKey: "test-secret-key",
    bucket: "dripzy-attendance-test",
  };
  const now = new Date("2026-12-30T07:00:00.000Z");
  const raw = r2PresignGet(
    cfg,
    "DZ1001/2026-12-30/11111111-1111-1111-1111-111111111111.jpg",
    60,
    now,
  );
  const url = new URL(raw);
  assert.equal(
    url.origin,
    "https://3fbcbcdfac79b750f3bbb60412215f81.r2.cloudflarestorage.com",
  );
  assert.equal(
    url.pathname,
    "/dripzy-attendance-test/DZ1001/2026-12-30/11111111-1111-1111-1111-111111111111.jpg",
  );
  assert.equal(url.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.equal(
    url.searchParams.get("X-Amz-Credential"),
    "test-access-key/20261230/auto/s3/aws4_request",
  );
  assert.equal(url.searchParams.get("X-Amz-Date"), "20261230T070000Z");
  assert.equal(url.searchParams.get("X-Amz-Expires"), "60");
  assert.equal(url.searchParams.get("X-Amz-SignedHeaders"), "host");
  assert.match(url.searchParams.get("X-Amz-Signature") ?? "", /^[a-f0-9]{64}$/);
});
